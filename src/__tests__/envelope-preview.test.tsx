import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { EnvelopePreview } from '@/components/envelope-preview'

const getBalance = vi.hoisted(() => vi.fn())
vi.mock('@/app/actions/envelope-balance', () => ({ getEnvelopeBalance: getBalance }))
const balance = { name: 'Supermercado', assigned: 100, spent: 70, closed: false, currency: 'CRC', decimals: 2 }

beforeEach(() => { getBalance.mockReset().mockResolvedValue({ balance }) })

describe('Saldo antes de guardar', () => {
  it('actualiza la proyección al cambiar el monto sin volver a consultar', async () => {
    const view = render(<EnvelopePreview budgetId="b1" categoryId="c1" amount="10" />)
    await screen.findByText('Sobre: Supermercado')
    expect(screen.getByText(/Con este gasto quedarían/)).toHaveTextContent('20,00')
    view.rerender(<EnvelopePreview budgetId="b1" categoryId="c1" amount="40" />)
    expect(screen.getByText(/quedaría excedido/)).toHaveTextContent('10,00')
    expect(getBalance).toHaveBeenCalledTimes(1)
  })
  it('no muestra un saldo anterior ni acepta respuestas tardías al cambiar de presupuesto', async () => {
    let resolveOld!: (value: unknown) => void
    getBalance.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve }))
    const view = render(<EnvelopePreview budgetId="b1" categoryId="c1" amount="10" />)
    view.rerender(<EnvelopePreview budgetId="b2" categoryId="c1" amount="10" />)
    await screen.findByText('Sobre: Supermercado')
    await act(async () => { resolveOld({ balance: { ...balance, name: 'Viejo' } }) })
    expect(screen.queryByText('Sobre: Viejo')).not.toBeInTheDocument()
    expect(getBalance).toHaveBeenLastCalledWith('b2', 'c1')
  })
  it('distingue la ausencia de sobre de un error de consulta', async () => {
    getBalance.mockResolvedValueOnce({ balance: null })
    const view = render(<EnvelopePreview budgetId="b1" categoryId="c1" amount="10" />)
    await screen.findByText(/no tiene un monto asignado/)
    getBalance.mockResolvedValueOnce({ error: 'No se pudo consultar el saldo del sobre.' })
    view.rerender(<EnvelopePreview budgetId="b1" categoryId="c2" amount="10" />)
    await screen.findByText(/Podés guardar el gasto igualmente/)
    expect(screen.queryByText(/no tiene un monto asignado/)).not.toBeInTheDocument()
  })
})
