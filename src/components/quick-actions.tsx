'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { TrendingDown, TrendingUp, X, Zap } from 'lucide-react'

export function QuickActions({ desktop = false, onSelect }: {
  desktop?: boolean
  onSelect: (type: 'expense' | 'income') => void
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    function onOutside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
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

  return (
    <div ref={container} className={desktop ? 'relative mb-3' : 'relative'}>
      <button
        ref={trigger}
        type="button"
        aria-label="Registro rápido"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(value => !value)}
        className={`flex items-center gap-3 bg-gradient-to-br from-amber-400 to-orange-500 text-zinc-950 shadow-lg shadow-orange-500/25 transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-500 ${desktop ? 'w-full px-3 py-2.5 rounded-xl text-sm font-semibold' : 'justify-center h-13 w-13 rounded-2xl'}`}
      >
        {open ? <X className="h-6 w-6" /> : <Zap className="h-6 w-6" />}
        {desktop && 'Registro rápido'}
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label="Tipo de registro rápido"
          className={`absolute z-[60] w-48 rounded-2xl border border-border bg-card p-2 shadow-xl space-y-1 animate-in fade-in zoom-in-95 duration-150 motion-reduce:animate-none ${desktop ? 'top-full left-0 mt-2' : 'bottom-full right-0 mb-3'}`}
        >
          {([
            { type: 'expense', label: 'Gasto rápido', Icon: TrendingDown, color: 'bg-orange-500/15 text-orange-600 dark:text-orange-400' },
            { type: 'income', label: 'Ingreso rápido', Icon: TrendingUp, color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' },
          ] as const).map(({ type, label, Icon, color }) => (
            <button
              key={type}
              type="button"
              onClick={() => { setOpen(false); onSelect(type) }}
              className="flex w-full items-center gap-3 rounded-xl p-2 text-sm font-medium text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${color}`}>
                <Icon className="h-5 w-5" />
              </span>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
