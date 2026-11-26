'use server'

import type { ActionResult } from '@/utils/action-result'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireEditor } from '@/utils/group-context'
import { requireGroupResource } from '@/utils/group-resources'
import { readEnvelopeBalance } from '@/utils/envelope-balance-server'
import { expenseFeedback, type TransactionFeedback } from '@/utils/envelope-feedback'
import { transactionInput, uuid, InputError } from '@/utils/validation'
import { actionError } from '@/utils/action-errors'

async function insertTransaction(form: FormData) {
  const input = transactionInput(form)
  const context = await requireEditor()
  await Promise.all([
    requireGroupResource(context, 'budgets', input.budget_id),
    requireGroupResource(context, 'categories', input.category_id),
  ])
  const { error } = await context.supabase.from('transactions').insert({ group_id: context.groupId, ...input })
  if (error) throw error

  // El gasto ya existe: una consulta de saldo fallida no debe invitar a duplicarlo.
  let feedback: TransactionFeedback = { message: input.type === 'income' ? 'Ingreso registrado' : 'Gasto registrado', type: 'success' }
  if (input.type === 'expense') {
    try {
      feedback = expenseFeedback(await readEnvelopeBalance(context, input.budget_id, input.category_id), input.amount)
    } catch {
      feedback = { message: 'Gasto registrado. No se pudo verificar el estado del sobre.', type: 'warning' }
    }
  }
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard')
  return { success: true as const, feedback }
}

export async function createTransaction(_prevState: unknown, form: FormData): Promise<ActionResult> {
  try { return await insertTransaction(form) } catch (error) { return actionError(error) }
}

export async function quickAddTransaction(_prevState: unknown, form: FormData): Promise<ActionResult> {
  try { return await insertTransaction(form) } catch (error) { return actionError(error) }
}

export async function updateTransaction(_prevState: unknown, form: FormData): Promise<ActionResult> {
  try {
    const id = uuid(form.get('id'))
    const input = transactionInput(form)
    const context = await requireEditor()
    await Promise.all([
      requireGroupResource(context, 'budgets', input.budget_id),
      requireGroupResource(context, 'categories', input.category_id),
    ])
    const { data, error } = await context.supabase.from('transactions').update(input)
      .eq('id', id).eq('group_id', context.groupId).select('id').maybeSingle()
    if (error) throw error
    if (!data) throw new InputError('Movimiento no encontrado.')
  } catch (error) { return actionError(error) }
  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard')
  redirect('/dashboard/transactions')
}

export async function deleteTransaction(value: string): Promise<ActionResult> {
  try {
    const id = uuid(value)
    const { groupId, supabase } = await requireEditor()
    const { data, error } = await supabase.from('transactions').delete().eq('id', id).eq('group_id', groupId).select('id').maybeSingle()
    if (error) throw error
    if (!data) throw new InputError('Movimiento no encontrado.')
    revalidatePath('/dashboard/transactions')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) { return actionError(error) }
}
