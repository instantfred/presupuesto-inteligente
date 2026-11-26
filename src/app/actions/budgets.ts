'use server'

import type { ActionResult } from '@/utils/action-result'

import { revalidatePath } from 'next/cache'
import { requireEditor } from '@/utils/group-context'
import { budgetInput, uuid, InputError } from '@/utils/validation'
import { actionError } from '@/utils/action-errors'

export async function createBudget(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const name = formData.get('name') as string
  const frequency = formData.get('frequency') as string
  const startDate = formData.get('startDate') as string
  const endDate = formData.get('endDate') as string

  if (!name || !frequency || !startDate || !endDate) {
    return { error: 'Todos los campos son requeridos.' }
  }

  try {
    const input = budgetInput(name, frequency, startDate, endDate)
    const { groupId, supabase } = await requireEditor()
    const { error } = await supabase.from('budgets').insert({ group_id: groupId, ...input })

    if (error) {

      return actionError(error)
    }

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: `Presupuesto "${name}" creado exitosamente.` }
  } catch (error) {
    return actionError(error)
  }
}

export async function updateBudget(budgetId: string, name: string, frequency: string, startDate: string, endDate: string): Promise<ActionResult> {
  if (!budgetId || !name || !frequency || !startDate || !endDate) {
    return { error: 'Todos los campos son requeridos.' }
  }

  if (endDate < startDate) {
    return { error: 'La fecha de fin no puede ser anterior a la de inicio.' }
  }

  try {
    uuid(budgetId)
    const input = budgetInput(name, frequency, startDate, endDate)
    const { groupId, supabase } = await requireEditor()
    const { data: affected, error } = await supabase
      .from('budgets')
      .update(input)
      .eq('id', budgetId)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) return actionError(error)

    revalidatePath('/dashboard/budgets')
    revalidatePath(`/dashboard/budgets/${budgetId}`)
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}

export async function archiveBudget(budgetId: string): Promise<ActionResult> {
  try {
    uuid(budgetId)
    const { groupId, supabase } = await requireEditor()

    const { data: affected, error } = await supabase
      .from('budgets')
      .update({ archived: true })
      .eq('id', budgetId)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) return actionError(error)

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}

export async function unarchiveBudget(budgetId: string): Promise<ActionResult> {
  try {
    uuid(budgetId)
    const { groupId, supabase } = await requireEditor()

    const { data: affected, error } = await supabase
      .from('budgets')
      .update({ archived: false })
      .eq('id', budgetId)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) return actionError(error)

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}

export async function cloneBudget(sourceBudgetId: string, name: string, startDate: string, endDate: string): Promise<ActionResult> {
  if (!name || !startDate || !endDate) {
    return { error: 'Todos los campos son requeridos.' }
  }

  try {
    const { groupId, supabase } = await requireEditor()

    uuid(sourceBudgetId)
    const input = budgetInput(name, 'monthly', startDate, endDate)
    const { data, error } = await supabase.rpc('clone_budget', {
      p_group_id: groupId, p_source_id: sourceBudgetId,
      p_name: input.name, p_start_date: input.start_date, p_end_date: input.end_date,
    })
    if (error) throw error

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: true, envelopeCount: Number(data ?? 0) }
  } catch (error) {
    return actionError(error)
  }
}

export async function deleteBudget(budgetId: string): Promise<ActionResult> {
  try {
    uuid(budgetId)
    const { groupId, supabase } = await requireEditor()

    const { data: affected, error } = await supabase
      .from('budgets')
      .delete()
      .eq('id', budgetId)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) return actionError(error)

    revalidatePath('/dashboard/budgets')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}
