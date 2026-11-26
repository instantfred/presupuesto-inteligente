import { createClient } from '@/utils/supabase/client'
import { parseAmount } from '@/utils/currency'

export const TRANSACTIONS_PAGE_SIZE = 50

export type TransactionFilters = {
  groupId: string
  /** 'all' = todos los presupuestos no archivados */
  budgetId: string
  /** 'all' | 'income' | 'expense' */
  type: string
  /** La categoría elegida junto con sus subcategorías; null = todas */
  categoryIds: string[] | null
  dateFrom: string
  dateTo: string
  search: string
}

export type TransactionRow = {
  id: string
  date: string
  type: string
  amount: number | string
  detail: string | null
  category_id: string
  budget_id: string | null
  budget_name: string | null
}

export type TransactionsPage = {
  rows: TransactionRow[]
  /** Conteo y totales del set filtrado completo, no sólo de esta página. */
  count: number
  income: number
  expense: number
}

function rpcArgs(filters: TransactionFilters) {
  return {
    p_group_id: filters.groupId,
    p_budget_id: filters.budgetId === 'all' ? null : filters.budgetId,
    p_type: filters.type === 'all' ? null : filters.type,
    p_category_ids: filters.categoryIds,
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_search: filters.search.trim() || null,
  }
}

/**
 * Una página de movimientos ya filtrada en Postgres. `limit: null` trae todo
 * lo que coincide (lo usa la exportación a CSV).
 */
export async function fetchTransactions(
  filters: TransactionFilters,
  { limit, offset = 0 }: { limit: number | null; offset?: number }
): Promise<TransactionsPage> {
  if (limit === null) {
    const result: TransactionsPage = { rows: [], count: 0, income: 0, expense: 0 }
    do {
      const page = await fetchTransactions(filters, { limit: 500, offset: result.rows.length })
      if (result.rows.length === 0) Object.assign(result, { count: page.count, income: page.income, expense: page.expense })
      if (!page.rows.length && result.rows.length < result.count) throw new Error('La exportación cambió durante la descarga. Inténtalo de nuevo.')
      result.rows.push(...page.rows)
    } while (result.rows.length < result.count)
    return result
  }
  const supabase = createClient()

  const { data, error } = await supabase.rpc('search_transactions', {
    ...rpcArgs(filters),
    p_limit: limit,
    p_offset: offset,
  })

  if (error) throw error

  const rows = (data || []) as (TransactionRow & {
    total_count: number | string
    total_income: number | string
    total_expense: number | string
  })[]

  // Los totales vienen repetidos en cada fila (funciones de ventana sobre el
  // set completo); sin filas, no hay nada que sumar.
  const first = rows[0]

  return {
    rows: rows.map(row => ({
      id: row.id,
      date: row.date,
      type: row.type,
      amount: row.amount,
      detail: row.detail,
      category_id: row.category_id,
      budget_id: row.budget_id,
      budget_name: row.budget_name,
    })),
    count: first ? Number(first.total_count) : 0,
    income: first ? parseAmount(first.total_income) : 0,
    expense: first ? parseAmount(first.total_expense) : 0,
  }
}
