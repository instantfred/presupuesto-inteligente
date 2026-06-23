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

      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: `Presupuesto "${name}" creado exitosamente.` }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function updateBudget(budgetId: string, name: string, frequency: string, startDate: string, endDate: string) {
  if (!budgetId || !name || !frequency || !startDate || !endDate) {
    return { error: 'Todos los campos son requeridos.' }
  }

  if (endDate < startDate) {
    return { error: 'La fecha de fin no puede ser anterior a la de inicio.' }
  }

  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('budgets')
      .update({ name, frequency, start_date: startDate, end_date: endDate })
      .eq('id', budgetId)
      .eq('group_id', groupId)

    if (error) return { error: `Error de base de datos: ${error.message}` }

    revalidatePath('/dashboard/budgets')
    revalidatePath(`/dashboard/budgets/${budgetId}`)
    revalidatePath('/dashboard')
    return { success: true }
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

export async function cloneBudget(sourceBudgetId: string, name: string, startDate: string, endDate: string) {
  if (!name || !startDate || !endDate) {
    return { error: 'Todos los campos son requeridos.' }
  }

  try {
    const { groupId, supabase } = await getUserGroupId()

    // Get the source budget to copy its frequency
    const { data: source } = await supabase
      .from('budgets')
      .select('frequency')
      .eq('id', sourceBudgetId)
      .eq('group_id', groupId)
      .single()

    if (!source) return { error: 'Presupuesto origen no encontrado.' }

    // Create the new budget
    const { data: newBudget, error: createError } = await supabase
      .from('budgets')
      .insert([{
        group_id: groupId,
        name,
        frequency: source.frequency,
        start_date: startDate,
        end_date: endDate,
      }])
      .select('id')
      .single()

    if (createError || !newBudget) return { error: `Error al crear: ${createError?.message}` }

    // Copy envelopes from source
    const { data: envelopes } = await supabase
      .from('budget_envelopes')
      .select('category_id, assigned_amount, notes')
      .eq('budget_id', sourceBudgetId)

    if (envelopes && envelopes.length > 0) {
      const newEnvelopes = envelopes.map(e => ({
        group_id: groupId,
        budget_id: newBudget.id,
        category_id: e.category_id,
        assigned_amount: e.assigned_amount,
        notes: e.notes,
      }))
      await supabase.from('budget_envelopes').insert(newEnvelopes)
    }

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: true, envelopeCount: envelopes?.length || 0 }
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
