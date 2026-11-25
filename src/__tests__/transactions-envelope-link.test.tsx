import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import TransactionsPage from '@/app/dashboard/transactions/page'

const mocks = vi.hoisted(() => ({
  params: 'budget=archived&category=child&type=expense',
  fetch: vi.fn(),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(mocks.params) }))
vi.mock('@/utils/auth-guard', () => ({ requireAuth: async () => ({ id: 'user' }) }))
vi.mock('@/hooks/use-my-role', () => ({ useMyRole: () => ({ canEdit: false }) }))
vi.mock('@/hooks/use-transactions-changed', () => ({ useTransactionsChanged: vi.fn() }))
vi.mock('@/components/confirm-dialog', () => ({ useConfirm: () => vi.fn() }))
vi.mock('@/components/toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/utils/transactions-query', () => ({ fetchTransactions: mocks.fetch, TRANSACTIONS_PAGE_SIZE: 50 }))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => ({
  rpc: async () => ({ data: 'group1' }),
  from: (table: string) => {
    const data = table === 'family_groups' ? { currency: 'CRC', decimals: 0 }
      : table === 'budgets' ? [
        { id: 'archived', name: 'Período archivado', archived: true, start_date: '2025-01-01', end_date: '2025-01-31' },
        { id: 'current', name: 'Período actual', archived: false, start_date: '2020-01-01', end_date: '2030-12-31' },
      ] : [
        { id: 'parent', name: 'Alimentación', type: 'expense', parent_id: null },
        { id: 'child', name: 'Supermercado', type: 'expense', parent_id: 'parent' },
      ]
    const builder = {
      select: () => builder, eq: () => builder,
      order: async () => ({ data }), single: async () => ({ data }),
      then: (resolve: (value: { data: typeof data }) => unknown) => Promise.resolve({ data }).then(resolve),
    }
    return builder
  },
}) }))

beforeEach(() => {
  cleanup()
  mocks.params = 'budget=archived&category=child&type=expense'
  mocks.fetch.mockReset().mockResolvedValue({ rows: [], count: 0, income: 0, expense: 0 })
})

describe('Enlace de sobres a movimientos', () => {
  it('aplica período archivado, rubro y tipo desde la primera consulta y muestra los filtros', async () => {
    render(<TransactionsPage />)
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled())
    for (const [filters] of mocks.fetch.mock.calls) {
      expect(filters).toMatchObject({ budgetId: 'archived', categoryIds: ['child'], type: 'expense' })
    }
    expect(screen.getByRole('option', { name: 'Período archivado' })).toBeInTheDocument()
    expect(screen.getAllByRole('combobox').map(select => (select as HTMLSelectElement).value))
      .toEqual(['archived', 'expense', 'child'])
  })

  it('actualiza los filtros al navegar a otro enlace sin salir de la vista', async () => {
    const view = render(<TransactionsPage />)
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled())
    mocks.params = 'budget=current&category=child&type=expense'
    view.rerender(<TransactionsPage />)
    await waitFor(() => expect(mocks.fetch).toHaveBeenLastCalledWith(
      expect.objectContaining({ budgetId: 'current', categoryIds: ['child'], type: 'expense' }), { limit: 50 },
    ))
  })
})
