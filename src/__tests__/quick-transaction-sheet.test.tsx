import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ToastProvider } from '@/components/toast'
import type { QuickCategory } from '@/utils/quick-categories'

const quickAddTransaction = vi.fn()
const rpc = vi.fn()
const from = vi.fn()
const eq = vi.fn()
const getEnvelopeBalance = vi.fn()

vi.mock('@/app/actions/envelope-balance', () => ({
  getEnvelopeBalance: (...args: unknown[]) => getEnvelopeBalance(...args),
}))

vi.mock('@/app/actions/transactions', () => ({
  quickAddTransaction: (...args: unknown[]) => quickAddTransaction(...args),
}))

vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({ rpc, from }),
}))

const { QuickTransactionSheet } = await import('@/components/quick-transaction-sheet')

const BUDGETS = [
  { id: 'budget-actual', name: 'Agosto 2026', start_date: '2026-08-01', end_date: '2026-08-31' },
  { id: 'budget-viejo', name: 'Julio 2026', start_date: '2026-07-01', end_date: '2026-07-31' },
]

const CATEGORIES: QuickCategory[] = [
  { id: 'cat-super', name: 'Supermercado', color: '#f00', icon: '🛒', type: 'expense', parent_id: 'cat-casa' },
  { id: 'cat-gas', name: 'Gasolina', color: '#00f', icon: '⛽', type: 'expense', parent_id: 'cat-casa' },
  { id: 'cat-casa', name: 'Casa', color: '#0f0', icon: null, type: 'expense', parent_id: null },
]

function mockSupabase({
  budgets = BUDGETS,
  categories = CATEGORIES,
  frequent = ['cat-gas'],
  suggestion = null as null | { category_id: string; sample_detail: string },
} = {}) {
  rpc.mockImplementation((name: string) => {
    if (name === 'ensure_user_group') return Promise.resolve({ data: 'group-1' })
    if (name === 'frequent_expense_categories') {
      return Promise.resolve({ data: frequent.map(id => ({ category_id: id, uses: 3 })) })
    }
    if (name === 'suggest_category_for_detail') {
      return Promise.resolve({ data: suggestion ? [{ ...suggestion, matches: 5 }] : [], error: null })
    }
    return Promise.resolve({ data: null })
  })

  from.mockImplementation((table: string) => {
    const result = table === 'budgets' ? budgets : categories
    const builder = {
      select: () => builder,
      eq: (...args: unknown[]) => { eq(...args); return builder },
      order: () => Promise.resolve({ data: result }),
      then: (resolve: (value: { data: typeof result }) => unknown) => Promise.resolve({ data: result }).then(resolve),
    }
    return builder
  })
}

function renderSheet(onClose = vi.fn(), type: 'expense' | 'income' = 'expense') {
  render(
    <ToastProvider>
      <QuickTransactionSheet type={type} onClose={onClose} />
    </ToastProvider>
  )
  return onClose
}

describe('QuickTransactionSheet', () => {
  it('guarda ingresos con sus categorías, presupuesto actual y fecha local', async () => {
    quickAddTransaction.mockResolvedValue({ success: true })
    mockSupabase({ categories: [
      { id: 'cat-sueldo', name: 'Sueldo', color: '#0f0', icon: '💵', type: 'income', parent_id: null },
    ] })
    const onClose = renderSheet(vi.fn(), 'income')

    expect(await screen.findByText('Ingreso rápido')).toBeInTheDocument()
    await screen.findByText('Sueldo')
    expect(eq).toHaveBeenCalledWith('type', 'income')
    expect(rpc).not.toHaveBeenCalledWith('frequent_expense_categories', expect.anything())
    fireEvent.change(screen.getByLabelText('Monto'), { target: { value: '25000' } })
    fireEvent.change(screen.getByLabelText('Detalle (opcional)'), { target: { value: 'Venta de hoy' } })
    fireEvent.click(screen.getByText('Guardar ingreso'))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(Object.fromEntries((quickAddTransaction.mock.calls[0][1] as FormData).entries())).toEqual({
      amount: '25000', categoryId: 'cat-sueldo', budgetId: 'budget-actual',
      date: '2026-08-20', type: 'income', detail: 'Venta de hoy',
    })
    expect(screen.getByText('Ingreso registrado')).toBeInTheDocument()
  })

  it('consulta sugerencias del historial de ingresos', async () => {
    mockSupabase({ categories: [
      { id: 'cat-ventas', name: 'Ventas', color: null, icon: null, type: 'income', parent_id: null },
    ], suggestion: { category_id: 'cat-ventas', sample_detail: 'Venta diaria' } })
    renderSheet(vi.fn(), 'income')
    await screen.findByText('Ventas')
    fireEvent.change(screen.getByLabelText('Detalle (opcional)'), { target: { value: 'Venta diaria' } })
    expect(await screen.findByText(/Como «Venta diaria»/)).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('suggest_category_for_detail', {
      p_group_id: 'group-1', p_detail: 'Venta diaria', p_type: 'income',
    })
  })

  it('sin categorías de ingreso ofrece crearlas', async () => {
    mockSupabase({ categories: [] })
    renderSheet(vi.fn(), 'income')
    expect(await screen.findByText('No hay categorías de ingreso todavía.')).toBeInTheDocument()
    expect(screen.getByText('Crear categorías')).toBeInTheDocument()
    expect(screen.queryByLabelText('Monto')).not.toBeInTheDocument()
  })

  beforeEach(() => {
    quickAddTransaction.mockReset()
    rpc.mockReset()
    from.mockReset()
    eq.mockReset()
    getEnvelopeBalance.mockReset().mockResolvedValue({ balance: null })
    // 20 de agosto de 2026, 20:30 en Costa Rica (ya es día 21 en UTC).
    // shouldAdvanceTime deja correr las promesas con el reloj congelado.
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date('2026-08-21T02:30:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('muestra las categorías con la más usada primero y ya seleccionada', async () => {
    mockSupabase()
    renderSheet()

    await waitFor(() => expect(screen.getByText('Gasolina')).toBeInTheDocument())

    const chips = screen.getAllByRole('button').filter(b =>
      ['Gasolina', 'Supermercado', 'Casa'].some(name => b.textContent?.includes(name))
    )
    expect(chips[0].textContent).toContain('Gasolina')
    // La primera queda seleccionada, así que guardar es un toque más
    expect(chips[0].className).toContain('bg-foreground')
  })

  it('guarda con el presupuesto del período y la fecha local de hoy', async () => {
    quickAddTransaction.mockResolvedValue({ success: true })
    mockSupabase()
    const onClose = renderSheet()

    await waitFor(() => expect(screen.getByText('Gasolina')).toBeInTheDocument())

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '12500' } })
    fireEvent.change(screen.getByPlaceholderText('Detalle (opcional)'), { target: { value: 'Súper del sábado' } })
    fireEvent.click(screen.getByText('Supermercado'))
    fireEvent.click(screen.getByText('Guardar gasto'))

    await waitFor(() => expect(quickAddTransaction).toHaveBeenCalled())

    const formData = quickAddTransaction.mock.calls[0][1] as FormData
    expect(Object.fromEntries(formData.entries())).toEqual({
      amount: '12500',
      categoryId: 'cat-super',
      budgetId: 'budget-actual',
      date: '2026-08-20',
      type: 'expense',
      detail: 'Súper del sábado',
    })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('no guarda con monto vacío o cero', async () => {
    mockSupabase()
    renderSheet()
    await waitFor(() => expect(screen.getByText('Gasolina')).toBeInTheDocument())

    fireEvent.click(screen.getByText('Guardar gasto'))
    expect(await screen.findByText('El monto debe ser mayor a 0.')).toBeInTheDocument()

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '0' } })
    fireEvent.click(screen.getByText('Guardar gasto'))
    expect(await screen.findByText('El monto debe ser mayor a 0.')).toBeInTheDocument()
    expect(quickAddTransaction).not.toHaveBeenCalled()
  })

  it('muestra la proyección y el aviso del sobre tras guardar un gasto', async () => {
    getEnvelopeBalance.mockResolvedValue({ balance: {
      name: 'Gasolina', assigned: 100, spent: 70, closed: false, currency: 'CRC', decimals: 0,
    } })
    quickAddTransaction.mockResolvedValue({ success: true, feedback: {
      message: 'Gasto registrado. Gasolina: consumiste el 80%; quedan ₡20.', type: 'warning',
    } })
    mockSupabase()
    const onClose = renderSheet()
    await screen.findByText('Sobre: Gasolina')
    fireEvent.change(screen.getByLabelText('Monto'), { target: { value: '10' } })
    expect(screen.getByText(/Con este gasto quedarían/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('Guardar gasto'))
    expect(await screen.findByText(/consumiste el 80%/)).toBeInTheDocument()
    expect(onClose).toHaveBeenCalled()
  })

  it('muestra el error del servidor y deja la hoja abierta', async () => {
    quickAddTransaction.mockResolvedValue({ error: 'Tu rol es de solo lectura.' })
    mockSupabase()
    const onClose = renderSheet()
    await waitFor(() => expect(screen.getByText('Gasolina')).toBeInTheDocument())

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '500' } })
    fireEvent.click(screen.getByText('Guardar gasto'))

    expect(await screen.findByText('Tu rol es de solo lectura.')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('sin presupuestos ofrece crear uno en vez del formulario', async () => {
    mockSupabase({ budgets: [] })
    renderSheet()

    expect(await screen.findByText('Crear presupuesto')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('0.00')).not.toBeInTheDocument()
  })

  it('el detalle elige la categoría según el historial', async () => {
    quickAddTransaction.mockResolvedValue({ success: true })
    mockSupabase({ suggestion: { category_id: 'cat-super', sample_detail: 'Auto Mercado' } })
    renderSheet()

    await waitFor(() => expect(screen.getByText('Gasolina')).toBeInTheDocument())

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '9000' } })
    fireEvent.change(screen.getByPlaceholderText('Detalle (opcional)'), { target: { value: 'auto mercado' } })

    // Explica de dónde viene la sugerencia
    expect(await screen.findByText(/Auto Mercado/)).toBeInTheDocument()

    fireEvent.click(screen.getByText('Guardar gasto'))
    await waitFor(() => expect(quickAddTransaction).toHaveBeenCalled())

    const formData = quickAddTransaction.mock.calls[0][1] as FormData
    // Gasolina era la preseleccionada; el detalle la cambió a Supermercado
    expect(formData.get('categoryId')).toBe('cat-super')
  })

  it('la categoría elegida a mano le gana a la sugerencia', async () => {
    quickAddTransaction.mockResolvedValue({ success: true })
    mockSupabase({ suggestion: { category_id: 'cat-super', sample_detail: 'Auto Mercado' } })
    renderSheet()

    await waitFor(() => expect(screen.getByText('Gasolina')).toBeInTheDocument())

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '9000' } })
    fireEvent.click(screen.getByText('Casa'))
    fireEvent.change(screen.getByPlaceholderText('Detalle (opcional)'), { target: { value: 'auto mercado' } })

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('suggest_category_for_detail', expect.anything()))

    fireEvent.click(screen.getByText('Guardar gasto'))
    await waitFor(() => expect(quickAddTransaction).toHaveBeenCalled())

    const formData = quickAddTransaction.mock.calls[0][1] as FormData
    expect(formData.get('categoryId')).toBe('cat-casa')
  })

  it('sin coincidencias no toca la categoría ni muestra aviso', async () => {
    quickAddTransaction.mockResolvedValue({ success: true })
    mockSupabase({ suggestion: null })
    renderSheet()

    await waitFor(() => expect(screen.getByText('Gasolina')).toBeInTheDocument())

    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '9000' } })
    fireEvent.change(screen.getByPlaceholderText('Detalle (opcional)'), { target: { value: 'algo nuevo' } })

    await waitFor(() => expect(rpc).toHaveBeenCalledWith('suggest_category_for_detail', expect.anything()))

    fireEvent.click(screen.getByText('Guardar gasto'))
    await waitFor(() => expect(quickAddTransaction).toHaveBeenCalled())
    expect((quickAddTransaction.mock.calls[0][1] as FormData).get('categoryId')).toBe('cat-gas')
  })
})
