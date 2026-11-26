import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import TransactionsPage from '@/app/dashboard/transactions/page'

const mocks = vi.hoisted(() => ({
  params: 'budget=archived&category=child&type=expense',
  fetch: vi.fn(),
  canEdit: false,
  confirm: vi.fn(),
  delete: vi.fn(),
  toast: vi.fn(),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(mocks.params) }))
vi.mock('@/utils/auth-guard', () => ({ requireAuth: async () => ({ id: 'user' }) }))
vi.mock('@/hooks/use-my-role', () => ({ useMyRole: () => ({ canEdit: mocks.canEdit, groupName: 'Familia' }) }))
vi.mock('@/hooks/use-transactions-changed', () => ({ useTransactionsChanged: vi.fn() }))
vi.mock('@/components/confirm-dialog', () => ({ useConfirm: () => mocks.confirm }))
vi.mock('@/components/toast', () => ({ useToast: () => ({ toast: mocks.toast }) }))
vi.mock('@/app/actions/transactions', () => ({ deleteTransaction: mocks.delete }))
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
  mocks.canEdit = false
  mocks.confirm.mockReset().mockResolvedValue(true)
  mocks.delete.mockReset().mockResolvedValue({})
  mocks.toast.mockReset()
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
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


const transaction = {
  id: 'tx1', date: '2026-11-20', type: 'expense', amount: 2500, detail: 'Compra semanal',
  category_id: 'child', budget_id: 'archived', budget_name: 'Período archivado',
}

describe('Presentación de movimientos', () => {
  it('muestra los totales completos, pagina y conserva el acceso de solo lectura', async () => {
    mocks.fetch.mockResolvedValueOnce({ rows: [transaction], count: 2, income: 10000, expense: 5000 })
      .mockResolvedValueOnce({ rows: [{ ...transaction, id: 'tx2', detail: 'Otra compra' }], count: 2, income: 10000, expense: 5000 })
    render(<TransactionsPage />)
    expect(await screen.findByText('Compra semanal')).toBeInTheDocument()
    const totals = screen.getByRole('region', { name: 'Totales de movimientos' })
    expect(within(totals).getByText(/10[.,\s]?000/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Nuevo movimiento' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Acciones de/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Compra semanal' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cargar más/ }))
    expect(await screen.findByText('Otra compra')).toBeInTheDocument()
    expect(mocks.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ budgetId: 'archived' }), { limit: 50, offset: 1 })
  })

  it('combina búsqueda, fechas y categorías hijas y permite limpiar sin cambiar el período', async () => {
    render(<TransactionsPage />)
    await waitFor(() => expect(mocks.fetch).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'parent' } })
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-11-30' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar movimientos' }), { target: { value: 'compra' } })
    await waitFor(() => expect(mocks.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
      categoryIds: ['parent', 'child'], search: 'compra', dateFrom: '2026-11-01', dateTo: '2026-11-30',
    }), { limit: 50 }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0])
    await waitFor(() => expect(mocks.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
      budgetId: 'archived', type: 'all', categoryIds: null, search: '', dateFrom: '', dateTo: '',
    }), { limit: 50 }))
  })

  it('exporta todas las coincidencias con los mismos filtros', async () => {
    mocks.fetch.mockResolvedValue({ rows: [transaction], count: 80, income: 0, expense: 200000 })
    const createURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:export')
    const revokeURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      render(<TransactionsPage />)
      fireEvent.click(await screen.findByRole('button', { name: 'Exportar CSV' }))
      await waitFor(() => expect(mocks.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
        budgetId: 'archived', categoryIds: ['child'], type: 'expense',
      }), { limit: null }))
      await waitFor(() => expect(click).toHaveBeenCalled())
      expect(createURL).toHaveBeenCalledWith(expect.any(Blob))
      expect(revokeURL).toHaveBeenCalledWith('blob:export')
    } finally { createURL.mockRestore(); revokeURL.mockRestore(); click.mockRestore() }
  })

  it('mantiene abierto el menú con el ciclo de efectos de Strict Mode y permite reabrirlo', async () => {
    mocks.canEdit = true
    mocks.fetch.mockResolvedValue({ rows: [transaction], count: 1, income: 0, expense: 2500 })
    // close() en el navegador encola un evento incluso si showModal() lo reabre.
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open')
      queueMicrotask(() => this.dispatchEvent(new Event('close')))
    }
    render(<StrictMode><TransactionsPage /></StrictMode>)
    const trigger = await screen.findByRole('button', { name: 'Acciones de Compra semanal' })
    trigger.focus()
    await act(async () => { fireEvent.click(trigger) })
    expect(screen.getByRole('dialog', { name: 'Compra semanal' })).toHaveAttribute('open')
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar acciones' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    await act(async () => { fireEvent.click(trigger) })
    const dialog = screen.getByRole('dialog', { name: 'Compra semanal' })
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await act(async () => { fireEvent.click(trigger) })
    fireEvent.click(screen.getByRole('dialog', { name: 'Compra semanal' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ofrece edición y elimina sólo después de confirmar, actualizando el historial', async () => {
    mocks.canEdit = true
    mocks.fetch.mockResolvedValue({ rows: [transaction], count: 1, income: 0, expense: 2500 })
    render(<TransactionsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Compra semanal' }))
    const dialog = screen.getByRole('dialog', { name: 'Compra semanal' })
    expect(within(dialog).getByRole('link', { name: /Editar movimiento/ })).toHaveAttribute('href', '/dashboard/transactions/tx1/edit')
    fireEvent.click(within(dialog).getByRole('button', { name: /Eliminar movimiento/ }))
    await waitFor(() => expect(mocks.delete).toHaveBeenCalledWith('tx1'))
    expect(mocks.confirm).toHaveBeenCalledWith(expect.objectContaining({ variant: 'danger' }))
    await waitFor(() => expect(screen.queryByText('Compra semanal')).not.toBeInTheDocument())
    expect(mocks.toast).toHaveBeenCalledWith('Movimiento eliminado')
  })

  it('conserva el movimiento si se cancela la confirmación o falla la eliminación', async () => {
    mocks.canEdit = true
    mocks.confirm.mockResolvedValueOnce(false)
    mocks.delete.mockResolvedValue({ error: 'No se pudo eliminar' })
    mocks.fetch.mockResolvedValue({ rows: [transaction], count: 1, income: 0, expense: 2500 })
    render(<TransactionsPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Acciones de Compra semanal' }))
    fireEvent.click(screen.getByRole('button', { name: /Eliminar movimiento/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(mocks.delete).not.toHaveBeenCalled()
    expect(screen.getByText('Compra semanal')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Acciones de Compra semanal' }))
    fireEvent.click(screen.getByRole('button', { name: /Eliminar movimiento/ }))
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('No se pudo eliminar', 'error'))
    expect(screen.getByText('Compra semanal')).toBeInTheDocument()
  })
})
