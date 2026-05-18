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

export async function updateSavingsGoal(prevState: any, formData: FormData) {
  const id = formData.get('id') as string
  const name = formData.get('name') as string
  const targetAmount = parseFloat(formData.get('targetAmount') as string)
  const frequency = formData.get('frequency') as string

  if (!id || !name || !targetAmount || !frequency) {
    return { error: 'Faltan campos requeridos.' }
  }

  try {
    const { groupId, supabase } = await getUserGroupId()

    const updates: Record<string, any> = {
      name,
      target_amount: targetAmount,
      frequency,
    }

    const deadline = formData.get('deadline') as string
    const periodicCapacity = formData.get('periodicCapacity') as string
    if (deadline) updates.deadline = deadline
    if (periodicCapacity) updates.periodic_capacity = parseFloat(periodicCapacity)

    const { error } = await supabase
      .from('savings_goals')
      .update(updates)
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) {
      console.error('Supabase error:', error)
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function deleteSavingsGoal(id: string) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('savings_goals')
      .delete()
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error) {
    console.error('Error deleting savings goal:', error)
    return { success: false }
  }
}

export async function completeSavingsGoal(id: string) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('savings_goals')
      .update({ status: 'completed' })
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error) {
    console.error('Error completing savings goal:', error)
    return { success: false }
  }
}

export async function archiveSavingsGoal(id: string) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('savings_goals')
      .update({ status: 'archived' })
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error) {
    console.error('Error archiving savings goal:', error)
    return { success: false }
  }
}

export async function addContribution(prevState: any, formData: FormData) {
  const goalId = formData.get('goalId') as string
  const amount = parseFloat(formData.get('amount') as string)
  const date = formData.get('date') as string
  const note = formData.get('note') as string

  if (!goalId || !amount || amount <= 0) {
    return { error: 'El monto debe ser mayor a 0.' }
  }

  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase.from('savings_contributions').insert([
      {
        group_id: groupId,
        goal_id: goalId,
        amount,
        date: date || new Date().toISOString().split('T')[0],
        note: note || null,
      }
    ])

    if (error) {
      console.error('Supabase error:', error)
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function deleteContribution(id: string) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('savings_contributions')
      .delete()
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error) {
    console.error('Error deleting contribution:', error)
    return { success: false }
  }
}
