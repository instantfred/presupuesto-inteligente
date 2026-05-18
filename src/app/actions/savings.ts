'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

async function getUserGroupId() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data, error } = await supabase.rpc('ensure_user_group')

  if (error || !data) throw new Error('No se pudo inicializar tu espacio personal.')
  return { groupId: data, supabase }
}

export async function createSavingsGoal(prevState: any, formData: FormData) {
  const name = formData.get('name') as string
  const targetAmount = parseFloat(formData.get('targetAmount') as string)
  const mode = parseInt(formData.get('mode') as string)
  const frequency = formData.get('frequency') as string

  if (!name || !targetAmount || !mode || !frequency) {
    return { error: 'Faltan campos requeridos.' }
  }

  let deadline = null
  let periodicCapacity = null

  if (mode === 1) {
    deadline = formData.get('deadline') as string
    if (!deadline) return { error: 'La fecha límite es requerida para el Modo 1.' }
  } else if (mode === 2) {
    periodicCapacity = parseFloat(formData.get('periodicCapacity') as string)
    if (!periodicCapacity) return { error: 'La capacidad de ahorro es requerida para el Modo 2.' }
  }

  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase.from('savings_goals').insert([
      {
        group_id: groupId,
        name,
        target_amount: targetAmount,
        mode,
        frequency,
        deadline,
        periodic_capacity: periodicCapacity
      }
    ])

    if (error) {
      console.error('Supabase error:', error)
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/dashboard/savings')
    return { success: `Meta "${name}" guardada exitosamente.` }
  } catch (error: any) {
    return { error: error.message }
  }
}
