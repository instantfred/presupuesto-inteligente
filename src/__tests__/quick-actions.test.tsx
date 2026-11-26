import { act, fireEvent, render, screen } from '@testing-library/react'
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

  it.each([false, true])('permite recorrer las opciones con teclado (escritorio: %s)', desktop => {
    render(<QuickActions desktop={desktop} onSelect={vi.fn()} />)
    const trigger = screen.getByRole('button', { name: 'Registro rápido' })
    trigger.focus()
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const expense = screen.getByRole('button', { name: 'Gasto rápido' })
    const income = screen.getByRole('button', { name: 'Ingreso rápido' })
    expect(expense).toHaveFocus()
    fireEvent.keyDown(expense, { key: 'ArrowDown' })
    expect(income).toHaveFocus()
    fireEvent.keyDown(income, { key: 'ArrowDown' })
    expect(expense).toHaveFocus()
    fireEvent.keyDown(expense, { key: 'End' })
    expect(income).toHaveFocus()
    fireEvent.keyDown(income, { key: 'Home' })
    expect(expense).toHaveFocus()
    fireEvent.keyDown(expense, { key: 'Escape' })
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    fireEvent.keyDown(trigger, { key: 'ArrowUp' })
    expect(screen.getByRole('button', { name: 'Ingreso rápido' })).toHaveFocus()
  })

  it('cierra al mover el foco fuera y lo conserva al pasar entre sus opciones', () => {
    render(<><QuickActions onSelect={vi.fn()} /><button type="button">Otra acción</button></>)
    const trigger = screen.getByRole('button', { name: 'Registro rápido' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const expense = screen.getByRole('button', { name: 'Gasto rápido' })
    fireEvent.keyDown(expense, { key: 'ArrowDown' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    act(() => screen.getByRole('button', { name: 'Otra acción' }).focus())
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

})
