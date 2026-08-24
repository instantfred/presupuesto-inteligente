'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/utils/group-context'

export async function updateGroupSettings(prevState: any, formData: FormData) {
  const currency = formData.get('currency') as string
  const decimals = parseInt(formData.get('decimals') as string, 10)

  if (!currency || isNaN(decimals)) {
    return { error: 'Valores inválidos.' }
  }

  try {
    const { groupId, supabase } = await requireAdmin()

    const { error } = await supabase
      .from('family_groups')
      .update({
        currency,
        decimals
      })
      .eq('id', groupId)

    if (error) {
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/', 'layout')
    return { success: 'Ajustes actualizados exitosamente.' }
  } catch (error: any) {
    return { error: error.message }
  }
}
