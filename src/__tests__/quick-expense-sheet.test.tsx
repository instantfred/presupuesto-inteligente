import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ToastProvider } from '@/components/toast'

const quickAddTransaction = vi.fn()
const rpc = vi.fn()
const from = vi.fn()

vi.mock('@/app/actions/transactions', () => ({
  quickAddTransaction: (...args: any[]) => quickAddTransaction(...args),
}))

vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({ rpc, from }),
}))

const { QuickExpenseSheet } = await import('@/components/quick-expense-sheet')

const BUDGETS = [
  { id: 'budget-actual', name: 'Agosto 2026', start_date: '2026-08-01', end_date: '2026-08-31' },
  { id: 'budget-viejo', name: 'Julio 2026', start_date: '2026-07-01', end_date: '2026-07-31' },
]

const CATEGORIES = [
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
    const builder: any = {
      select: () => builder,
      eq: () => builder,
      order: () => Promise.resolve({ data: result }),
      then: (resolve: any) => Promise.resolve({ data: result }).then(resolve),
    }
    return builder
  })
}

function renderSheet(onClose = vi.fn()) {
  render(
    <ToastProvider>
      <QuickExpenseSheet onClose={onClose} />
    </ToastProvider>
  )
  return onClose
}

describe('QuickExpenseSheet', () => {
  beforeEach(() => {
    quickAddTransaction.mockReset()
    rpc.mockReset()
    from.mockReset()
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
