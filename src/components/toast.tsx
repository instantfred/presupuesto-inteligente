'use client'

import { createContext, useCallback, useContext, useState } from 'react'
import { CheckCircle, AlertTriangle, X, PartyPopper } from 'lucide-react'

type ToastType = 'success' | 'error' | 'celebrate' | 'warning'

type Toast = {
  id: number
  message: string
  type: ToastType
}

type ToastContextType = {
  toast: (message: string, type?: ToastType) => void
}

const ToastContext = createContext<ToastContextType>({ toast: () => {} })

export function useToast() {
  return useContext(ToastContext)
}

let nextId = 0

const STYLES: Record<ToastType, string> = {
  success: 'surface-positive',
  celebrate: 'surface-positive',
  error: 'surface-danger',
  warning: 'surface-caution',
}

// Ángulos y distancias fijos: con Math.random() cada render daría un resultado
// distinto y la animación parpadearía.
const SPARKS = [
  { x: -16, y: -18, color: 'var(--brand)' },
  { x: 15, y: -20, color: 'var(--caution)' },
  { x: -20, y: 6, color: 'var(--positive)' },
  { x: 20, y: 8, color: 'var(--brand)' },
  { x: -9, y: 20, color: 'var(--caution)' },
  { x: 10, y: 19, color: 'var(--positive)' },
]

function ToastIcon({ type }: { type: ToastType }) {
  if (type === 'error' || type === 'warning') return <AlertTriangle className="w-4 h-4 shrink-0" />
  if (type === 'success') return <CheckCircle className="w-4 h-4 shrink-0" />

  return (
    <span className="relative flex w-4 h-4 shrink-0 items-center justify-center">
      <span className="absolute inset-0 rounded-full border border-current celebrate-ring" />
      {SPARKS.map((s, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="absolute h-1 w-1 rounded-full celebrate-spark"
          style={{
            backgroundColor: s.color,
            ['--spark-x' as string]: `${s.x}px`,
            ['--spark-y' as string]: `${s.y}px`,
            animationDelay: `${i * 25}ms`,
          }}
        />
      ))}
      <PartyPopper className="w-4 h-4 celebrate-pop" />
    </span>
  )
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const toast = useCallback((message: string, type: ToastType = 'success') => {
    const id = nextId++
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id))
    }, type === 'warning' || type === 'error' ? 8000 : 4000)
  }, [])

  const dismiss = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  return (
    <ToastContext value={{ toast }}>
      {children}
      {/*
        Toast container. El nav inferior es fixed h-16 con z-50, y esto iba en
        bottom-4 con el mismo z: quedaba encima y se comía los taps de la
        navegación mientras durara el toast. Abajo de md se levanta por encima
        del nav (64px más el área segura del home indicator) y desde md, donde
        el nav pasa a ser la barra lateral, vuelve a la esquina.
        pointer-events-none deja que el hueco entre toasts siga siendo tocable;
        cada tarjeta se los devuelve para su botón de cerrar.
      */}
      {toasts.length > 0 && (
        <div className="fixed inset-x-4 bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-50 flex flex-col items-end gap-2 pointer-events-none md:inset-x-auto md:right-4 md:bottom-4 md:max-w-sm">
          {toasts.map(t => (
            <div
              key={t.id}
              role="status"
              aria-live="polite"
              className={`pointer-events-auto w-full flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium animate-fade-in ${STYLES[t.type]}`}
            >
              <ToastIcon type={t.type} />
              <span className="flex-1">{t.message}</span>
              <button aria-label="Cerrar aviso" onClick={() => dismiss(t.id)} className="shrink-0 opacity-50 hover:opacity-100 transition-opacity">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext>
  )
}
