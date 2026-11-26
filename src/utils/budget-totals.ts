import { createClient } from '@/utils/supabase/client'

export type BudgetCategoryTotal = {
  category_id: string
  type: string
  amount: number
  count: number
  categories: { name: string; color: string | null; icon: string | null }
}

export async function fetchBudgetTotals(groupId: string, budgetId: string) {
  const { data, error } = await createClient().rpc('budget_category_totals', { p_group_id: groupId, p_budget_id: budgetId })
  if (error) throw error
  if (!Array.isArray(data)) throw new Error('Respuesta de totales inválida')
  return { data: data as BudgetCategoryTotal[], error: null }
}
