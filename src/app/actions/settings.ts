'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

export async function updateGroupSettings(prevState: any, formData: FormData) {
  const currency = formData.get('currency') as string
  const decimals = parseInt(formData.get('decimals') as string, 10)

  if (!currency || isNaN(decimals)) {
    return { error: 'Valores inválidos.' }
  }

  try {
    const supabase = await createClient()
    const { data: groupId, error: groupError } = await supabase.rpc('ensure_user_group')

    if (groupError || !groupId) throw new Error('No se pudo verificar tu grupo familiar.')

    const { error } = await supabase
      .from('family_groups')
      .update({
        currency,
        decimals
      })
      .eq('id', groupId)

    if (error) {
      console.error('Supabase error:', error)
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/', 'layout')
    return { success: 'Ajustes actualizados exitosamente.' }
  } catch (error: any) {
    return { error: error.message }
  }
}
