import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import DashboardPage from '@/app/dashboard/page'
import { EnvelopesView } from '@/app/dashboard/envelopes/EnvelopesView'

const mocks = vi.hoisted(() => ({ canEdit: true, query: 'budget=nov', push: vi.fn(), save: vi.fn(), remove: vi.fn(), close: vi.fn(), closeAll: vi.fn(), toast: vi.fn(), confirm: vi.fn(), totals: vi.fn() }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(mocks.query), useRouter: () => ({ push: mocks.push }) }))
vi.mock('@/hooks/use-my-role', () => ({ useMyRole: () => ({ canEdit: mocks.canEdit, groupName: 'Presupuesto familiar' }) }))
vi.mock('@/utils/auth-guard', () => ({ requireAuth: async () => ({ id: 'user' }) }))
vi.mock('@/hooks/use-count-up', () => ({ useCountUp: (value: number) => value }))
vi.mock('@/utils/budget-totals', () => ({ fetchBudgetTotals: (...args: unknown[]) => mocks.totals(...args) }))
vi.mock('@/components/toast', () => ({ useToast: () => ({ toast: mocks.toast }) }))
vi.mock('@/components/confirm-dialog', () => ({ useConfirm: () => mocks.confirm }))
vi.mock('@/app/actions/envelopes', () => ({ upsertEnvelope: (...args: unknown[]) => mocks.save(...args), deleteEnvelope: (...args: unknown[]) => mocks.remove(...args), setEnvelopeClosed: (...args: unknown[]) => mocks.close(...args), closeAllEnvelopes: (...args: unknown[]) => mocks.closeAll(...args) }))

const budgets = [
  { id: 'nov', name: 'Noviembre', start_date: '2026-11-01', end_date: '2026-11-30', archived: false },
  { id: 'oct', name: 'Octubre', start_date: '2026-10-01', end_date: '2026-10-31', archived: true },
]
const categories = [
  { id: 'home', name: 'Hogar', parent_id: null, type: 'expense', color: '#166b57', icon: null },
  { id: 'food', name: 'Alimentación', parent_id: 'home', type: 'expense', color: '#166b57', icon: null },
]
vi.mock('@/utils/supabase/client', () => ({ createClient: () => ({
  rpc: async (name: string) => ({ data: name === 'ensure_user_group' ? 'group' : [], error: null }),
  from: (table: string) => {
    const rows = table === 'budgets' ? budgets : table === 'categories' ? categories : table === 'budget_envelopes'
      ? [{ id: 'envelope', category_id: 'food', assigned_amount: 220000, notes: 'Semanal', closed: false }]
      : [{ id: 'transaction', detail: 'Supermercado', category_id: 'food', amount: 42000, date: '2026-11-24', categories: { name: 'Alimentación', color: '#166b57', icon: null } }]
    let archivedFilter = false
    const result = () => ({ data: archivedFilter ? rows.filter(row => !('archived' in row) || !row.archived) : rows, error: null })
    const builder = {
      select: () => builder,
      eq: (field: string) => { if (field === 'archived') archivedFilter = true; return builder },
      order: () => builder,
      range: (from: number, to: number) => Promise.resolve({ data: result().data.slice(from, to + 1), error: null }),
      limit: () => Promise.resolve(result()),
      single: async () => ({ data: { currency: 'CRC', decimals: 0 }, error: null }),
      then: (resolve: (value: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(resolve),
    }
    return builder
  },
}) }))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.canEdit = true; mocks.query = 'budget=nov'
  mocks.confirm.mockResolvedValue(true)
  mocks.save.mockResolvedValue({ success: true })
  mocks.remove.mockResolvedValue({ success: true })
  mocks.closeAll.mockResolvedValue({ success: true })
  mocks.close.mockResolvedValue({ success: true })
  mocks.totals.mockResolvedValue({ data: [
    { category_id: 'salary', type: 'income', amount: 1200000, count: 1, categories: { name: 'Salario', color: '#166b57', icon: null } },
    { category_id: 'food', type: 'expense', amount: 198000, count: 8, categories: { name: 'Alimentación', color: '#166b57', icon: null } },
  ], error: null })
})

describe('Resumen con datos de Supabase simulados', () => {
  it('mantiene los cálculos, prioriza sobres y conserva gráficos y navegación', async () => {
    render(<DashboardPage />)
    await screen.findByRole('heading', { name: 'Resumen', level: 1 })
    const balance = screen.getByRole('region', { name: 'Saldo del período' })
    expect(balance).toHaveTextContent(/₡1\s002\s000/)
    expect(balance).toHaveTextContent(/₡1\s200\s000/)
    expect(balance).toHaveTextContent(/₡198\s000/)
    expect(screen.getByRole('heading', { name: 'Saldo del período' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Disponible por día' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver sobres' })).toHaveAttribute('href', '/dashboard/envelopes?budget=nov')
    const envelopes = screen.getByRole('region', { name: 'Sobres para revisar' })
    const envelope = within(envelopes).getByText('Alimentación').closest('details')!
    expect(envelope).not.toHaveAttribute('open')
    fireEvent.click(envelope.querySelector('summary')!)
    expect(envelope).toHaveAttribute('open')
    expect(envelope).toHaveTextContent(/₡198\s000 de ₡220\s000 asignados · 90% usado/)

    const mobileExpenses = screen.getAllByText('Gastos más altos').find(title => title.closest('summary'))!.closest('details')!
    expect(envelopes.compareDocumentPosition(mobileExpenses) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(mobileExpenses).not.toHaveAttribute('open')
    fireEvent.click(mobileExpenses.querySelector('summary')!)
    expect(within(mobileExpenses).getByRole('link', { name: 'Ver todos los gastos' })).toHaveAttribute('href', '/dashboard/transactions?budget=nov&type=expense')
    expect(screen.getByText('8 movimientos · 100% del gasto')).toBeInTheDocument()
    expect(screen.getByText('Distribución completa y tendencia mensual').closest('details')).toBeInTheDocument()
  })
})

describe('Sobres integrados con sus acciones y roles', () => {
  it('el lector consulta datos sin acciones para editar o cerrar sobres', async () => {
    mocks.canEdit = false
    render(<EnvelopesView />)
    await screen.findByRole('heading', { level: 1, name: 'Tus sobres' })
    expect(screen.getByRole('button', { name: 'Ver gastos de Alimentación' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Editar sobre|Cerrar sobres del período/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Reporte' })).toHaveAttribute('href', '/dashboard/budgets/nov/report')
  })
  it('muestra errores del servidor al editar sin descartar los cambios del usuario', async () => {
    mocks.save.mockResolvedValue({ error: 'No se pudo guardar.' })
    render(<EnvelopesView />)
    fireEvent.click(await screen.findByRole('button', { name: 'Editar sobre Alimentación' }))
    fireEvent.change(screen.getByLabelText('Monto asignado · CRC'), { target: { value: '240000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar asignación' }))
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith('No se pudo guardar.', 'error'))
    const form = mocks.save.mock.calls[0][1] as FormData
    expect(form.get('budgetId')).toBe('nov')
    expect(form.get('assignedAmount')).toBe('240000')
    expect(form.get('notes')).toBe('Semanal')
    expect(screen.getByLabelText('Monto asignado · CRC')).toHaveValue(240000)
  })
  it('conserva acceso a períodos archivados y cambia de período por URL', async () => {
    mocks.query = 'budget=oct'
    render(<EnvelopesView />)
    const picker = await screen.findByRole('combobox', { name: 'Período presupuestario' })
    expect(picker).toHaveValue('oct')
    expect(screen.getByText('Período archivado')).toBeInTheDocument()
    fireEvent.change(picker, { target: { value: 'nov' } })
    expect(mocks.push).toHaveBeenCalledWith('/dashboard/envelopes?budget=nov')
  })
  it('confirma el cierre colectivo y conserva el grupo/periodo correcto', async () => {
    render(<EnvelopesView />)
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar sobres del período' }))
    await waitFor(() => expect(mocks.closeAll).toHaveBeenCalledWith('nov'))
    expect(mocks.confirm).toHaveBeenCalledWith(expect.objectContaining({ confirmLabel: 'Cerrar sobres' }))
  })
})
