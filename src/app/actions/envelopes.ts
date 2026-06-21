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

export async function upsertEnvelope(prevState: any, formData: FormData) {
  const budgetId = formData.get('budgetId') as string
  const categoryId = formData.get('categoryId') as string
  const assignedAmount = formData.get('assignedAmount') as string
  const notes = formData.get('notes') as string | null

  if (!budgetId || !categoryId || !assignedAmount) {
    return { error: 'Todos los campos son requeridos.' }
  }

  const amount = parseFloat(assignedAmount)
  if (isNaN(amount) || amount < 0) {
    return { error: 'El monto debe ser un número positivo.' }
  }

  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('budget_envelopes')
      .upsert(
        {
          group_id: groupId,
          budget_id: budgetId,
          category_id: categoryId,
          assigned_amount: amount,
          notes: notes || null,
        },
        { onConflict: 'budget_id,category_id' }
      )

    if (error) {
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath(`/dashboard/budgets/${budgetId}`)
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function setEnvelopeClosed(envelopeId: string, budgetId: string, closed: boolean) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('budget_envelopes')
      .update({ closed, closed_at: closed ? new Date().toISOString() : null })
      .eq('id', envelopeId)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath(`/dashboard/budgets/${budgetId}`)
    revalidatePath('/dashboard')
    return { success: true }
  } catch {
    return { error: 'No se pudo actualizar el sobre.' }
  }
}

export async function closeAllEnvelopes(budgetId: string) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('budget_envelopes')
      .update({ closed: true, closed_at: new Date().toISOString() })
      .eq('budget_id', budgetId)
      .eq('group_id', groupId)
      .eq('closed', false)

    if (error) throw error

    revalidatePath(`/dashboard/budgets/${budgetId}`)
    revalidatePath(`/dashboard/budgets/${budgetId}/report`)
    revalidatePath('/dashboard')
    return { success: true }
  } catch {
    return { error: 'No se pudieron cerrar los sobres.' }
  }
}

export async function deleteEnvelope(envelopeId: string, budgetId: string) {
  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase
      .from('budget_envelopes')
      .delete()
      .eq('id', envelopeId)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath(`/dashboard/budgets/${budgetId}`)
    revalidatePath('/dashboard')
    return { success: true }
  } catch {
    return { error: 'No se pudo eliminar el sobre.' }
  }
}
