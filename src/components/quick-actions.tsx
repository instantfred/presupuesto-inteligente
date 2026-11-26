'use client'

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronRight, X, Zap } from 'lucide-react'

export function QuickActions({ desktop = false, onSelect }: {
  desktop?: boolean
  onSelect: (type: 'expense' | 'income') => void
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const initialFocus = useRef<'first' | 'last' | null>(null)

  useEffect(() => {
    if (!open) return
    if (initialFocus.current) {
      const options = panel.current?.querySelectorAll<HTMLButtonElement>('button')
      const option = initialFocus.current === 'last' ? options?.item((options?.length ?? 1) - 1) : options?.item(0)
      option?.focus()
      initialFocus.current = null
    }
    function onOutside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function onTriggerKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const position = event.key === 'ArrowUp' ? 'last' : 'first'
    if (open) {
      const options = panel.current?.querySelectorAll<HTMLButtonElement>('button')
      options?.item(position === 'last' ? options.length - 1 : 0)?.focus()
    } else {
      initialFocus.current = position
      setOpen(true)
    }
  }

  function onOptionKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const options = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])
    if (!options.length) return
    event.preventDefault()
    const index = options.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    options[next]?.focus()
  }

  return (
    <div ref={container} className={`quick-actions ${desktop ? 'quick-actions-desktop' : 'quick-actions-mobile'}`}
      onBlur={event => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}>
      <button ref={trigger} type="button" aria-label="Registro rápido" aria-expanded={open} aria-controls={id}
        onClick={() => setOpen(value => !value)} onKeyDown={onTriggerKey}
        className="quick-actions-trigger">
        <span className="quick-actions-trigger-icon">{open ? <X aria-hidden="true" className="h-5 w-5" /> : <Zap aria-hidden="true" className="h-5 w-5" />}</span>
        {desktop && <span>Registro rápido</span>}
      </button>
      {open && (
        <div ref={panel} id={id} role="group" aria-label="Tipo de registro rápido" className="quick-actions-panel" onKeyDown={onOptionKey}>
          <div className="quick-actions-panel-heading"><span>Nuevo movimiento</span><span className="quick-actions-panel-hint"><Zap aria-hidden="true" className="h-3 w-3" />Captura rápida</span></div>
          <div className="quick-actions-options">
            {([
              { type: 'expense', label: 'Gasto rápido', description: 'Registra lo que gastaste', Icon: ArrowUpRight },
              { type: 'income', label: 'Ingreso rápido', description: 'Anota el dinero que recibiste', Icon: ArrowDownLeft },
            ] as const).map(({ type, label, description, Icon }) => (
              <button key={type} type="button" aria-label={label} className="quick-actions-option" data-type={type}
                onClick={() => { setOpen(false); onSelect(type) }}>
                <span className="quick-actions-option-icon"><Icon aria-hidden="true" className="h-5 w-5" /></span>
                <span className="quick-actions-option-copy"><span className="quick-actions-option-label">{label}</span><span className="quick-actions-option-description">{description}</span></span>
                <ChevronRight aria-hidden="true" className="quick-actions-option-arrow h-4 w-4" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
