'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

async function getUserGroupId() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data, error } = await supabase.rpc('ensure_user_group')

  if (error || !data) throw new Error('No se pudo inicializar tu espacio personal.')
  return { groupId: data, supabase }
}

export async function createTransaction(prevState: any, formData: FormData) {
  const amount = formData.get('amount') as string
  const categoryId = formData.get('categoryId') as string
  const date = formData.get('date') as string
  const detail = formData.get('detail') as string
  const budgetId = formData.get('budgetId') as string
  const type = formData.get('type') as string

  if (!amount || !categoryId || !date || !budgetId || !type) {
    return { error: 'Todos los campos obligatorios deben estar llenos.' }
  }

  try {
    const { groupId, supabase } = await getUserGroupId()

    const { error } = await supabase.from('transactions').insert([
      {
        group_id: groupId,
        budget_id: budgetId,
        category_id: categoryId,
        amount: parseFloat(amount),
        date,
        detail: detail || null,
        type
      }
    ])

    if (error) {
      console.error('Supabase error:', error)
      return { error: `Error de base de datos: ${error.message}` }
    }
  } catch (error: any) {
    return { error: error.message }
  }

  revalidatePath('/dashboard/transactions')
  revalidatePath('/dashboard')
  redirect('/dashboard/transactions')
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
    const { groupId, supabase } = await getUserGroupId()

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
      console.error('Supabase error:', error)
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
    const { groupId, supabase } = await getUserGroupId()
    
    const { error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) throw error

    revalidatePath('/dashboard/transactions')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (error) {
    console.error('Error deleting transaction:', error)
    return { success: false }
  }
}
