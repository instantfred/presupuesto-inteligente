import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { envelopeBonsaiState, bonsaiGrowth } from '@/utils/envelope-bonsai'
import { BudgetEnvelopeRow } from '@/components/budget-envelope-row'
import { EnvelopeBonsai } from '@/components/envelope-bonsai'
import { BonsaiSettings } from '@/app/dashboard/settings/BonsaiSettings'
import { BONSAI_PREFERENCES_KEY } from '@/hooks/use-bonsai-preferences'

const base = { assigned: 100, spent: 40, closed: false, paceFraction: .6 }
const callbacks = { onSave: vi.fn(), onDelete: vi.fn(), onToggleClosed: vi.fn() }
function row(spent = 40, closed = false) {
  return <BudgetEnvelopeRow budgetId="budget" category={{ id: 'food', name: 'Supermercado', icon: null }}
    envelope={{ id: 'env', category_id: 'food', assigned_amount: 100, notes: null, closed }}
    spent={spent} paceFraction={.6} currency="CRC" decimals={0} canEdit={false} {...callbacks} />
}

beforeEach(() => { localStorage.clear() })
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('Estado del bonsái y significado financiero', () => {
  it('crece con el período y no con el gasto', () => {
    expect(bonsaiGrowth(.1, false)).toBeLessThan(bonsaiGrowth(.8, false))
    expect(envelopeBonsaiState({ ...base, paceFraction: .05 })).toBe('sprout')
    expect(envelopeBonsaiState(base)).toBe('healthy')
    expect(envelopeBonsaiState({ ...base, spent: 85 })).toBe('attention')
    expect(envelopeBonsaiState({ ...base, spent: 85, paceFraction: .95 })).toBe('healthy')
    expect(envelopeBonsaiState({ ...base, paceFraction: null })).toBe('healthy')
  })
  it('distingue el 100% utilizado del sobregiro y respeta el cierre', () => {
    expect(envelopeBonsaiState({ ...base, spent: 100 })).toBe('healthy')
    expect(envelopeBonsaiState({ ...base, spent: 100, closed: true })).toBe('blooming')
    expect(envelopeBonsaiState({ ...base, spent: 100.001, closed: true })).toBe('blooming')
    expect(envelopeBonsaiState({ ...base, spent: 100.01, closed: true })).toBe('overdrawn')
    expect(envelopeBonsaiState({ ...base, assigned: 0, spent: 0, closed: true })).toBe('sprout')
    expect(envelopeBonsaiState({ ...base, assigned: 0, spent: 1 })).toBe('overdrawn')
  })
  it('muestra recuperación al cubrir un sobregiro, sin inventar historial al montar', () => {
    const view = render(row(110))
    expect(view.container.querySelector('.envelope-bonsai')).toHaveAttribute('data-state', 'overdrawn')
    view.rerender(row(90))
    expect(screen.getByText('Sobregiro cubierto')).toBeInTheDocument()
    expect(view.container.querySelector('.envelope-bonsai')).toHaveAttribute('data-state', 'recovering')
    view.rerender(row(90, true))
    expect(view.container.querySelector('.envelope-bonsai')).toHaveAttribute('data-state', 'blooming')
    view.unmount()
    render(row(90))
    expect(screen.queryByText('Sobregiro cubierto')).not.toBeInTheDocument()
    expect(screen.getByText('Gasto adelantado')).toBeInTheDocument()
  })
})

describe('Preferencias personales de bonsáis', () => {
  it('un lector puede ocultar ilustraciones y pausar movimiento sin perder montos ni estados', () => {
    const view = render(<><BonsaiSettings />{row(110)}</>)
    fireEvent.change(screen.getByRole('combobox', { name: /Movimiento de los bonsáis/ }), { target: { value: 'off' } })
    expect(view.container.querySelector('.envelope-bonsai')).toHaveAttribute('data-motion', 'off')
    fireEvent.click(screen.getByRole('checkbox', { name: /Ilustraciones de sobres/ }))
    expect(view.container.querySelector('.envelope-bonsai')).not.toBeInTheDocument()
    expect(screen.getByText('Sobregiro')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
    expect(screen.queryByRole('button', { name: /Editar sobre/ })).not.toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(BONSAI_PREFERENCES_KEY)!)).toEqual({ illustrations: false, motion: 'off' })
    view.unmount()
    render(<BonsaiSettings />)
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(screen.getByRole('combobox')).toHaveValue('off')
  })
  it('tolera preferencias corruptas y sincroniza cambios de otra pestaña', () => {
    localStorage.setItem(BONSAI_PREFERENCES_KEY, '{invalid')
    const view = render(<><BonsaiSettings />{row()}</>)
    expect(screen.getByRole('checkbox')).toBeChecked()
    act(() => {
      localStorage.setItem(BONSAI_PREFERENCES_KEY, JSON.stringify({ illustrations: false, motion: 'off' }))
      window.dispatchEvent(new StorageEvent('storage', { key: BONSAI_PREFERENCES_KEY }))
    })
    expect(view.container.querySelector('.envelope-bonsai')).not.toBeInTheDocument()
    expect(screen.getByRole('combobox')).toHaveValue('off')
  })
  it('sigue funcionando durante la sesión si el navegador impide guardar', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked') })
    render(<BonsaiSettings />)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })
})

describe('Movimiento del bonsái', () => {
  it('se pausa fuera de pantalla y al ocultar la pestaña, y desconecta el observador', () => {
    let callback!: IntersectionObserverCallback
    const disconnect = vi.fn()
    vi.stubGlobal('IntersectionObserver', class {
      constructor(cb: IntersectionObserverCallback) { callback = cb }
      observe() {}
      disconnect = disconnect
    })
    let hidden = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    const view = render(<EnvelopeBonsai state="healthy" growth={.8} motion />)
    const svg = view.container.querySelector('svg')!
    const intersect = (visible: boolean) => act(() => callback([{ isIntersecting: visible } as IntersectionObserverEntry], {} as IntersectionObserver))
    intersect(true)
    expect(svg).toHaveAttribute('data-playing', 'true')
    hidden = true
    fireEvent(document, new Event('visibilitychange'))
    expect(svg).toHaveAttribute('data-playing', 'false')
    hidden = false
    fireEvent(document, new Event('visibilitychange'))
    expect(svg).toHaveAttribute('data-playing', 'true')
    intersect(false)
    expect(svg).toHaveAttribute('data-playing', 'false')
    view.rerender(<EnvelopeBonsai state="healthy" growth={.8} motion={false} />)
    expect(disconnect).toHaveBeenCalledOnce()
    expect(svg).toHaveAttribute('data-playing', 'false')
    expect(svg).toHaveAttribute('data-motion', 'off')
  })
})
