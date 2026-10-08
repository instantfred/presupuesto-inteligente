'use server'

import { revalidatePath } from 'next/cache'
import { requireEditor } from '@/utils/group-context'
import { redirect } from 'next/navigation'
import { readEnvelopeBalance } from '@/utils/envelope-balance-server'
import { expenseFeedback, type TransactionFeedback } from '@/utils/envelope-feedback'

type TransactionInput = {
  amount: string
  categoryId: string
  date: string
  detail: string | null
  budgetId: string
  type: string
}

/** Inserta el movimiento; lo comparten el formulario completo y la captura rápida. */
async function insertTransaction(input: TransactionInput) {
  const context = await requireEditor()
  const { groupId, supabase } = context

  const { error } = await supabase.from('transactions').insert([
    {
      group_id: groupId,
      budget_id: input.budgetId,
      category_id: input.categoryId,
      amount: parseFloat(input.amount),
      date: input.date,
      detail: input.detail || null,
      type: input.type,
    }
  ])

  if (error) throw new Error(`Error de base de datos: ${error.message}`)

  // El registro ya está guardado: fallar al consultar el sobre nunca debe
  // reportar un error de guardado que invite a duplicar el movimiento.
  let feedback: TransactionFeedback = { message: input.type === 'income' ? 'Ingreso registrado' : 'Gasto registrado', type: 'success' }
  if (input.type === 'expense') {
    try {
      const balance = await readEnvelopeBalance(context, input.budgetId, input.categoryId)
      feedback = expenseFeedback(balance, parseFloat(input.amount))
    } catch {
      feedback = { message: 'Gasto registrado. No se pudo verificar el estado del sobre.', type: 'warning' }
    }
  }
  return feedback
}

function readTransactionInput(formData: FormData): TransactionInput | null {
  const input = {
    amount: formData.get('amount') as string,
    categoryId: formData.get('categoryId') as string,
    date: formData.get('date') as string,
    detail: formData.get('detail') as string | null,
    budgetId: formData.get('budgetId') as string,
    type: formData.get('type') as string,
  }

  if (!input.amount || !input.categoryId || !input.date || !input.budgetId || !input.type) {
    return null
  }
  return input
}

export async function createTransaction(prevState: any, formData: FormData) {
  const input = readTransactionInput(formData)
  if (!input) {
    return { error: 'Todos los campos obligatorios deben estar llenos.' }
  }

  const amount = Number(input.amount)
  if (!Number.isFinite(amount) || amount <= 0) return { error: 'El monto debe ser mayor a 0.' }
  if (!['income', 'expense'].includes(input.type)) return { error: 'Tipo de movimiento inválido.' }

  let feedback: TransactionFeedback
  try {
    feedback = await insertTransaction(input)
  } catch (error: any) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard')
  return { success: true, feedback }
}

/**
 * Captura rápida: mismo insert pero sin redirigir, para que la hoja se cierre
 * en su lugar y quien la usó siga donde estaba.
 */
export async function quickAddTransaction(prevState: any, formData: FormData) {
  const input = readTransactionInput(formData)
  if (!input) {
    return { error: 'Falta el monto o la categoría.' }
  }

  const amount = parseFloat(input.amount)
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: 'El monto debe ser mayor a 0.' }
  }

  if (!['income', 'expense'].includes(input.type)) return { error: 'Tipo de movimiento inválido.' }
  let feedback: TransactionFeedback
  try {
    feedback = await insertTransaction(input)
  } catch (error: any) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard')
  return { success: true, feedback }
}

export async function updateTransaction(prevState: any, formData: FormData) {
  const id = formData.get('id') as string
  const amount = formData.get('amount') as string
  const categoryId = formData.get('categoryId') as string
  const date = formData.get('date') as string
  const detail = formData.get('detail') as string
  const budgetId = formData.get('budgetId') as string
  const type = formData.get('type') as string

  if (!id || !amount || !categoryId || !date || !budgetId || !type) {
    return { error: 'Todos los campos obligatorios deben estar llenos.' }
  }

  try {
    const { groupId, supabase } = await requireEditor()

    const { error } = await supabase
      .from('transactions')
      .update({
        budget_id: budgetId,
        category_id: categoryId,
        amount: parseFloat(amount),
        date,
        detail: detail || null,
        type
      })
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) {
      return { error: `Error de base de datos: ${error.message}` }
    }
  } catch (error: any) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard')
  redirect('/dashboard/transactions')
}

export async function deleteTransaction(id: string) {
  try {
    const { groupId, supabase } = await requireEditor()
    
    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath('/dashboard/transactions')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error: any) {
    return { error: error.message || 'No se pudo eliminar el movimiento.' }
  }
}
