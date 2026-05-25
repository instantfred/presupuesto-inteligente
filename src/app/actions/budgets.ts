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

export async function createBudget(prevState: any, formData: FormData) {
  const name = formData.get('name') as string
  const frequency = formData.get('frequency') as string
  const startDate = formData.get('startDate') as string
  const endDate = formData.get('endDate') as string

  if (!name || !frequency || !startDate || !endDate) {
    return { error: 'Todos los campos son requeridos.' }
  }

  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase.from('budgets').insert([
      {
        group_id: groupId,
        name,
        frequency,
        start_date: startDate,
        end_date: endDate
      }
    ])

    if (error) {
      console.error('Supabase error:', error)
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: `Presupuesto "${name}" creado exitosamente.` }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function archiveBudget(budgetId: string) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('budgets')
      .update({ archived: true })
      .eq('id', budgetId)
      .eq('group_id', groupId)

    if (error) return { error: error.message }

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function unarchiveBudget(budgetId: string) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('budgets')
      .update({ archived: false })
      .eq('id', budgetId)
      .eq('group_id', groupId)

    if (error) return { error: error.message }

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function deleteBudget(budgetId: string) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('budgets')
      .delete()
      .eq('id', budgetId)
      .eq('group_id', groupId)

    if (error) return { error: error.message }

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error: any) {
    return { error: error.message }
  }
}
