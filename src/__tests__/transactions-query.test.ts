import { describe, it, expect, vi, beforeEach } from 'vitest'

const rpc = vi.fn()

vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({ rpc }),
}))

const { fetchTransactions, TRANSACTIONS_PAGE_SIZE } = await import('@/utils/transactions-query')

const baseFilters = {
  groupId: 'group-1',
  budgetId: 'all',
  type: 'all',
  categoryIds: null,
  dateFrom: '',
  dateTo: '',
  search: '',
}

function rpcReturns(rows: unknown[]) {
  rpc.mockResolvedValue({ data: rows, error: null })
}

function argsOf(call = 0) {
  return rpc.mock.calls[call][1]
}

describe('fetchTransactions', () => {
  beforeEach(() => rpc.mockReset())

  it('traduce "all" y los filtros vacíos a null', async () => {
    rpcReturns([])
    await fetchTransactions(baseFilters, { limit: TRANSACTIONS_PAGE_SIZE })

    expect(rpc).toHaveBeenCalledWith('search_transactions', expect.anything())
    expect(argsOf()).toMatchObject({
      p_group_id: 'group-1',
      p_budget_id: null,
      p_type: null,
      p_category_ids: null,
      p_date_from: null,
      p_date_to: null,
      p_search: null,
      p_limit: TRANSACTIONS_PAGE_SIZE,
      p_offset: 0,
    })
  })

  it('manda los filtros concretos tal cual', async () => {
    rpcReturns([])
    await fetchTransactions({
      ...baseFilters,
      budgetId: 'budget-9',
      type: 'expense',
      categoryIds: ['cat-1', 'cat-2'],
      dateFrom: '2026-08-01',
      dateTo: '2026-08-31',
      search: '  super  ',
    }, { limit: 10, offset: 20 })

    expect(argsOf()).toMatchObject({
      p_budget_id: 'budget-9',
      p_type: 'expense',
      p_category_ids: ['cat-1', 'cat-2'],
      p_date_from: '2026-08-01',
      p_date_to: '2026-08-31',
      p_search: 'super',
      p_limit: 10,
      p_offset: 20,
    })
  })

  it('acepta limit null para traer todo (exportación)', async () => {
    rpcReturns([])
    await fetchTransactions(baseFilters, { limit: null })
    expect(argsOf().p_limit).toBe(500)
  })

  it('saca los totales del set completo y los quita de las filas', async () => {
    rpcReturns([
      {
        id: 't1', date: '2026-08-20', type: 'expense', amount: '1500.00',
        detail: 'Súper', category_id: 'cat-1', budget_id: 'b1', budget_name: 'Agosto',
        total_count: 137, total_income: '900000.00', total_expense: '250000.50',
      },
      {
        id: 't2', date: '2026-08-19', type: 'income', amount: '900000.00',
        detail: null, category_id: 'cat-2', budget_id: 'b1', budget_name: 'Agosto',
        total_count: 137, total_income: '900000.00', total_expense: '250000.50',
      },
    ])

    const page = await fetchTransactions(baseFilters, { limit: 2 })

    expect(page.count).toBe(137)
    expect(page.income).toBe(900000)
    expect(page.expense).toBe(250000.5)
    expect(page.rows).toHaveLength(2)
    expect(page.rows[0]).not.toHaveProperty('total_count')
    expect(page.rows[0]).not.toHaveProperty('total_income')
    expect(page.rows[0]).toMatchObject({ id: 't1', budget_name: 'Agosto' })
  })

  it('devuelve totales en cero cuando no hay resultados', async () => {
    rpcReturns([])
    const page = await fetchTransactions(baseFilters, { limit: 50 })
    expect(page).toEqual({ rows: [], count: 0, income: 0, expense: 0 })
  })

  it('propaga el error del RPC', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(fetchTransactions(baseFilters, { limit: 50 })).rejects.toMatchObject({ message: 'boom' })
  })
})
