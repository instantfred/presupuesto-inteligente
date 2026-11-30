import Link from 'next/link'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { BudgetEnvelopeRow, type BudgetEnvelope } from '@/components/budget-envelope-row'
import { BudgetPageHeader } from '@/components/budget-page-header'
import { PaceCard } from '@/components/pace-card'

const query = vi.hoisted(() => ({ from: vi.fn(), select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn() }))
vi.mock('@/utils/supabase/client', () => ({ createClient: () => query }))

const category = { id: 'food', name: 'Alimentación', icon: '🛒' }
const envelope: BudgetEnvelope = { id: 'envelope', category_id: category.id, assigned_amount: 220000, notes: 'Compras de la semana', closed: false }
const callbacks = { onSave: vi.fn(), onToggleClosed: vi.fn(), onDelete: vi.fn() }

beforeEach(() => {
  vi.clearAllMocks()
  callbacks.onSave.mockResolvedValue(true)
  callbacks.onToggleClosed.mockResolvedValue(undefined)
  callbacks.onDelete.mockResolvedValue(undefined)
  query.from.mockReturnValue(query); query.select.mockReturnValue(query); query.eq.mockReturnValue(query); query.order.mockReturnValue(query)
  query.limit.mockResolvedValue({ data: [{ id: 'expense', detail: 'Compra del supermercado', amount: 42000, date: '2026-11-24' }], error: null })
})

function row(canEdit = true, value: BudgetEnvelope | undefined = envelope) {
  return <BudgetEnvelopeRow budgetId="budget" category={category} envelope={value} spent={198000} paceFraction={.8} currency="CRC" decimals={0} canEdit={canEdit} {...callbacks} />
}

describe('Sobres: interacciones conservadas en la nueva presentación', () => {
  it('el lector puede desplegar gastos, pero no encuentra acciones de escritura', async () => {
    render(row(false))
    expect(query.from).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Editar sobre|Asignar sobre|Terminar|Eliminar|Reabrir/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ver gastos de Alimentación' }))
    expect(await screen.findByRole('link', { name: /Compra del supermercado/ })).toHaveAttribute('href', '/dashboard/transactions/expense/edit')
  })
  it('edita monto y notas y conserva el identificador de categoría', async () => {
    render(row())
    fireEvent.click(screen.getByRole('button', { name: 'Editar sobre Alimentación' }))
    expect(screen.getByLabelText('Notas')).toHaveValue('Compras de la semana')
    fireEvent.change(screen.getByLabelText('Monto asignado · CRC'), { target: { value: '240000' } })
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'Compra semanal y feria' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar asignación' }))
    await waitFor(() => expect(callbacks.onSave).toHaveBeenCalledWith('food', '240000', 'Compra semanal y feria'))
    await waitFor(() => expect(screen.queryByLabelText('Notas')).not.toBeInTheDocument())
  })
  it('conserva el formulario y sus valores si el guardado falla', async () => {
    callbacks.onSave.mockResolvedValue(false)
    render(row())
    fireEvent.click(screen.getByRole('button', { name: 'Editar sobre Alimentación' }))
    fireEvent.change(screen.getByLabelText('Monto asignado · CRC'), { target: { value: '250000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar asignación' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar asignación' })).not.toBeDisabled())
    expect(screen.getByLabelText('Monto asignado · CRC')).toHaveValue(250000)
  })
  it('ofrece asignar lo gastado cuando todavía no existe el sobre', () => {
    render(<BudgetEnvelopeRow budgetId="budget" category={category} spent={198000} paceFraction={.8} currency="CRC" decimals={0} canEdit {...callbacks} />)
    fireEvent.click(screen.getByRole('button', { name: 'Asignar lo gastado' }))
    expect(screen.getByLabelText('Monto asignado · CRC')).toHaveValue(198000)
    expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument()
  })
  it('permite terminar y eliminar un sobre existente', async () => {
    render(row())
    fireEvent.click(screen.getByRole('button', { name: 'Editar sobre Alimentación' }))
    fireEvent.click(screen.getByRole('button', { name: 'Terminar' }))
    await waitFor(() => expect(callbacks.onToggleClosed).toHaveBeenCalledWith('envelope', true, true))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Eliminar' })).not.toBeDisabled())
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }))
    await waitFor(() => expect(callbacks.onDelete).toHaveBeenCalledWith('envelope'))
  })
  it('conserva el veredicto de un sobre cerrado y permite reabrirlo', async () => {
    render(row(true, { ...envelope, closed: true }))
    expect(screen.getByText('Cerrado · meta cumplida')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Editar sobre Alimentación' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reabrir' }))
    await waitFor(() => expect(callbacks.onToggleClosed).toHaveBeenCalledWith('envelope', false, true))
  })
  it('mantiene el sobregiro visible y los porcentajes accesibles dentro de sus límites', () => {
    render(row(false, { ...envelope, assigned_amount: 100000 }))
    expect(screen.getByText(/Sobregiro de/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Gasto de Alimentación' })).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', expect.stringContaining('198'))
  })
})

describe('Encabezado de período compartido', () => {
  it('permite cambiar de período, incluyendo el archivado actualmente seleccionado', () => {
    const change = vi.fn()
    const current = { id: 'nov', name: 'Noviembre', start_date: '2026-11-01', end_date: '2026-11-30' }
    const archived = { ...current, id: 'oct', name: 'Octubre', archived: true, start_date: '2026-10-01', end_date: '2026-10-31' }
    render(<BudgetPageHeader title="Tus sobres" groupName="Familia" budget={archived} budgets={[current, archived]} onPeriodChange={change} actions={<Link href="/dashboard/budgets">Períodos</Link>} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tus sobres')
    expect(screen.getByRole('combobox', { name: 'Período presupuestario' })).toHaveValue('oct')
    expect(screen.getByRole('option', { name: 'Octubre · Archivado' })).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'nov' } })
    expect(change).toHaveBeenCalledWith('nov')
    expect(screen.getByText('1 oct 2026 — 31 oct 2026')).toBeInTheDocument()
  })
})

describe('Ritmo compacto', () => {
  it('conserva los detalles de período, gasto y asignación al desplegarlo', () => {
    render(<PaceCard compact startDate="2026-11-01" endDate="2026-11-30" spent={762000} assigned={1160000} currency="CRC" decimals={0} />)
    const details = screen.getByText('Ver ritmo').closest('details')!
    expect(details).not.toHaveAttribute('open')
    fireEvent.click(details.querySelector('summary')!)
    expect(details).toHaveAttribute('open')
    expect(within(details).getByText('Período')).toBeInTheDocument()
    expect(within(details).getByText('Gastado')).toBeInTheDocument()
    expect(within(details).getByText(/La marca indica/)).toBeInTheDocument()
  })
})

describe('Ritmo del Resumen', () => {
  it('muestra el sobregiro completo y limita el relleno al ancho de la regla', () => {
    const { container } = render(<PaceCard editorial startDate="2020-11-01" endDate="2020-11-30" spent={125000} assigned={100000} currency="CRC" decimals={0} />)
    expect(screen.getByText('125%')).toBeInTheDocument()
    expect(screen.getByText('100% del período')).toBeInTheDocument()
    expect(screen.getByText('Exceso de gastos')).toBeInTheDocument()
    const meter = container.querySelector<HTMLElement>('.summary-pace-meter')
    expect(meter?.style.getPropertyValue('--summary-spent')).toBe('100%')
    expect(meter?.style.getPropertyValue('--summary-elapsed')).toBe('100%')
  })

  it('mantiene abierto el período durante su último día', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 30, 12))
    try {
      render(<PaceCard editorial startDate="2026-11-01" endDate="2026-11-30" spent={90000} assigned={100000} currency="CRC" decimals={0} />)
      expect(screen.getByText('Día 30 de 30')).toBeInTheDocument()
      expect(screen.getByText('Vas al día')).toBeInTheDocument()
      expect(screen.queryByText('Período terminado')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('explica el estado sin asignaciones sin mostrar un medidor vacío', () => {
    render(<PaceCard editorial startDate="2020-11-01" endDate="2020-11-30" spent={0} assigned={0} currency="CRC" decimals={0} />)
    expect(screen.getByText(/asigná dinero a tus sobres/i)).toBeInTheDocument()
    expect(screen.queryByText('Gasto en sobres')).not.toBeInTheDocument()
  })
})
