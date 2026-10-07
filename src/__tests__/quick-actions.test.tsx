import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { QuickActions } from '@/components/quick-actions'

describe('QuickActions', () => {
  it.each([false, true])('ofrece gastos e ingresos (escritorio: %s)', desktop => {
    const onSelect = vi.fn()
    render(<QuickActions desktop={desktop} onSelect={onSelect} />)
    const trigger = screen.getByRole('button', { name: 'Registro rápido' })
    expect(screen.queryByText('Ingreso rápido')).not.toBeInTheDocument()
    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Ingreso rápido' }))
    expect(onSelect).toHaveBeenLastCalledWith('income')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('button', { name: 'Gasto rápido' }))
    expect(onSelect).toHaveBeenLastCalledWith('expense')
  })

  it('cierra con Escape o al tocar fuera', () => {
    const onSelect = vi.fn()
    render(<QuickActions onSelect={onSelect} />)
    const trigger = screen.getByRole('button', { name: 'Registro rápido' })
    fireEvent.click(trigger)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(trigger)
    fireEvent.pointerDown(document.body)
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(onSelect).not.toHaveBeenCalled()
  })
})
