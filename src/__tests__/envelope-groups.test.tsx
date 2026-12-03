import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { EnvelopeGroups, type EnvelopeCategoryGroup } from '@/components/envelope-groups'
import { ENVELOPE_GROUPS_KEY } from '@/hooks/use-envelope-groups'

const groups: EnvelopeCategoryGroup[] = [
  { id: 'food', name: 'Alimentación', icon: '🛒', color: '#609b70', envelopeCount: 2, available: 50000, overdrawnCount: 1, content: <input aria-label="Nota del sobre" defaultValue="Semanal" /> },
  { id: 'transport', name: 'Transporte', icon: null, color: '#609b70', envelopeCount: 1, available: 20000, overdrawnCount: 0, content: <span>Gasolina</span> },
]
const show = (items = groups) => <EnvelopeGroups groups={items} currency="CRC" decimals={0} />
const trigger = (name: string) => screen.getByRole('button', { name: new RegExp(name) })

beforeEach(() => { localStorage.clear() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('Acordeones de sobres', () => {
  it('empieza abierto y conserva el resumen, los sobregiros y el contenido al contraer', () => {
    render(show())
    const food = trigger('Alimentación')
    expect(food).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Expandir todo' })).toBeDisabled()
    const note = screen.getByRole('textbox', { name: 'Nota del sobre' })
    fireEvent.change(note, { target: { value: 'Compra de la feria' } })
    fireEvent.click(food)
    expect(food).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById(food.getAttribute('aria-controls')!)).toHaveAttribute('hidden')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(food).getByText('2 sobres')).toBeVisible()
    expect(within(food).getByText(/50.*000 disponibles/)).toBeVisible()
    // Un saldo neto positivo nunca debe ocultar un sobre individual excedido.
    expect(within(food).getByText('1 sobregiro')).toBeVisible()
    expect(trigger('Transporte')).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(food)
    expect(screen.getByRole('textbox')).toBe(note)
    expect(note).toHaveValue('Compra de la feria')
  })

  it('recuerda la apertura, permite varios abiertos y deja abiertas las categorías nuevas', () => {
    const view = render(show())
    fireEvent.click(screen.getByRole('button', { name: 'Contraer todo' }))
    expect(trigger('Alimentación')).toHaveAttribute('aria-expanded', 'false')
    expect(trigger('Transporte')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: 'Contraer todo' })).toBeDisabled()
    fireEvent.click(trigger('Alimentación'))
    view.unmount()
    render(show([...groups, { ...groups[1], id: 'home', name: 'Hogar', content: 'Servicios' }]))
    expect(trigger('Alimentación')).toHaveAttribute('aria-expanded', 'true')
    expect(trigger('Transporte')).toHaveAttribute('aria-expanded', 'false')
    expect(trigger('Hogar')).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Expandir todo' }))
    expect(trigger('Transporte')).toHaveAttribute('aria-expanded', 'true')
    expect(trigger('Alimentación')).toHaveAttribute('aria-expanded', 'true')
  })

  it('tolera datos corruptos, sincroniza pestañas y conserva preferencias de otros grupos', () => {
    localStorage.setItem(ENVELOPE_GROUPS_KEY, '{invalid')
    render(show())
    expect(trigger('Alimentación')).toHaveAttribute('aria-expanded', 'true')
    act(() => {
      localStorage.setItem(ENVELOPE_GROUPS_KEY, JSON.stringify(['food', 'another-group']))
      window.dispatchEvent(new StorageEvent('storage', { key: ENVELOPE_GROUPS_KEY }))
    })
    expect(trigger('Alimentación')).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Expandir todo' }))
    expect(JSON.parse(localStorage.getItem(ENVELOPE_GROUPS_KEY)!)).toEqual(['another-group'])
  })

  it('permite contraer y expandir aunque el navegador impida guardar preferencias', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked') })
    render(show())
    fireEvent.click(screen.getByRole('button', { name: 'Contraer todo' }))
    expect(trigger('Alimentación')).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Expandir todo' }))
    expect(trigger('Alimentación')).toHaveAttribute('aria-expanded', 'true')
  })
})
