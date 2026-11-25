import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react'
import { EnvelopeExpenses } from '@/components/envelope-expenses'

const { query, result } = vi.hoisted(() => ({
  query: { from: vi.fn(), select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn() },
  result: { data: [{ id: 'tx1', detail: 'Compra del súper', date: '2026-11-25', amount: 2500 }], error: null },
}))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => query }))

beforeEach(() => {
  cleanup()
  vi.resetAllMocks()
  query.from.mockReturnValue(query)
  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.order.mockReturnValue(query)
  query.limit.mockResolvedValue(result)
})

function renderEnvelope(budgetId = 'b1') {
  return <EnvelopeExpenses key={budgetId} budgetId={budgetId} categoryId="c1" categoryName="Supermercado"
    currency="CRC" decimals={0} summary={<span>Supermercado</span>} />
}

describe('Gastos del sobre', () => {
  it('consulta solo al expandir, limita a cinco y enlaza a la transacción puntual', async () => {
    render(renderEnvelope())
    expect(query.from).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ver gastos de Supermercado' }))
    const link = await screen.findByRole('link', { name: /Compra del súper/ })
    expect(link).toHaveAttribute('href', '/dashboard/transactions/tx1/edit')
    expect(link).toHaveTextContent('25 nov 2026')
    expect(query.eq.mock.calls).toEqual([['budget_id', 'b1'], ['category_id', 'c1'], ['type', 'expense']])
    expect(query.order.mock.calls).toEqual([
      ['date', { ascending: false }], ['created_at', { ascending: false }], ['id', { ascending: false }],
    ])
    expect(query.limit).toHaveBeenCalledWith(6)
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar gastos de Supermercado' }))
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it.each([5, 6])('con %i gastos muestra cinco y ofrece ver todos solo si hay más', async count => {
    query.limit.mockResolvedValueOnce({ data: Array.from({ length: count }, (_, i) => ({
      ...result.data[0], id: `tx${i}`, detail: `Gasto ${i}`,
    })), error: null })
    render(renderEnvelope())
    fireEvent.click(screen.getByRole('button'))
    await screen.findByText('Últimos 5 gastos de este período')
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(screen.queryByText('Gasto 5')).not.toBeInTheDocument()
    const link = screen.queryByRole('link', { name: 'Ver todos los gastos' })
    if (count === 6) {
      expect(link).toHaveAttribute('href', '/dashboard/transactions?budget=b1&category=c1&type=expense')
    } else {
      expect(link).not.toBeInTheDocument()
    }
  })

  it('explica cuando no hay gastos', async () => {
    query.limit.mockResolvedValueOnce({ data: [], error: null })
    render(renderEnvelope())
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText(/No hay gastos registrados/)).toBeInTheDocument()
  })

  it('permite reintentar si falla la consulta', async () => {
    query.limit.mockResolvedValueOnce({ data: null, error: { message: 'offline' } })
    render(renderEnvelope())
    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('link', { name: /Compra del súper/ })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('descarta respuestas tardías al cambiar de período', async () => {
    let finish!: (value: typeof result) => void
    query.limit.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const view = render(renderEnvelope())
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(query.limit).toHaveBeenCalledOnce())
    view.rerender(renderEnvelope('b2'))
    finish(result)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(screen.getByRole('button'))
    await screen.findByRole('link')
    expect(query.eq).toHaveBeenCalledWith('budget_id', 'b2')
  })
})
