'use server'

import type { ActionResult } from '@/utils/action-result'

import { revalidatePath } from 'next/cache'
import { requireEditor } from '@/utils/group-context'
import { money, uuid, text, InputError } from '@/utils/validation'
import { requireGroupResource } from '@/utils/group-resources'
import { actionError } from '@/utils/action-errors'

export async function upsertEnvelope(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const budgetId = formData.get('budgetId') as string
  const categoryId = formData.get('categoryId') as string
  const assignedAmount = formData.get('assignedAmount') as string
  const notes = formData.get('notes') as string | null

  if (!budgetId || !categoryId || !assignedAmount) {
    return { error: 'Todos los campos son requeridos.' }
  }

  try {
    const amount = money(assignedAmount, true)
    uuid(budgetId, 'Presupuesto')
    uuid(categoryId, 'Categoría')
    const safeNotes = text(notes, 'Notas', 2000, true)
    const context = await requireEditor()
    const { groupId, supabase } = context
    await Promise.all([
      requireGroupResource(context, 'budgets', budgetId),
      requireGroupResource(context, 'categories', categoryId),
    ])

    const { error } = await supabase
      .from('budget_envelopes')
      .upsert(
        {
          group_id: groupId,
          budget_id: budgetId,
          category_id: categoryId,
          assigned_amount: amount,
          notes: safeNotes || null,
        },
        { onConflict: 'budget_id,category_id' }
      )

    if (error) {
      return actionError(error)
    }

    revalidatePath(`/dashboard/budgets/${budgetId}`)
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}

export async function setEnvelopeClosed(envelopeId: string, budgetId: string, closed: boolean): Promise<ActionResult> {
  try {
    uuid(envelopeId)
    uuid(budgetId)
    if (typeof closed !== 'boolean') throw new InputError('Estado inválido.')
    const { groupId, supabase } = await requireEditor()

    const { error } = await supabase
      .from('budget_envelopes')
      .update({ closed, closed_at: closed ? new Date().toISOString() : null })
      .eq('id', envelopeId)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath(`/dashboard/budgets/${budgetId}`)
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}

export async function closeAllEnvelopes(budgetId: string): Promise<ActionResult> {
  try {
    uuid(budgetId)
    const { groupId, supabase } = await requireEditor()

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
  } catch (error) {
    return actionError(error)
  }
}

export async function deleteEnvelope(envelopeId: string, budgetId: string): Promise<ActionResult> {
  try {
    uuid(envelopeId)
    uuid(budgetId)
    const { groupId, supabase } = await requireEditor()

    const { error } = await supabase
      .from('budget_envelopes')
      .delete()
      .eq('id', envelopeId)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath(`/dashboard/budgets/${budgetId}`)
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}
