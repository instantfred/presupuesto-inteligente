'use client'

import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { AlertTriangle } from 'lucide-react'

type ConfirmOptions = {
  title: string
  description?: string
  confirmLabel?: string
  variant?: 'danger' | 'default'
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn | null>(null)

export function useConfirm(): ConfirmFn {
  const fn = useContext(ConfirmContext)
  if (!fn) throw new Error('useConfirm must be used within ConfirmProvider')
  return fn
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [options, setOptions] = useState<ConfirmOptions>({ title: '' })
  const resolveRef = useRef<((value: boolean) => void) | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  const confirm = useCallback((opts: ConfirmOptions): Promise<boolean> => {
    setOptions(opts)
    setOpen(true)
    setTimeout(() => dialogRef.current?.showModal(), 0)
    return new Promise(resolve => {
      resolveRef.current = resolve
    })
  }, [])

  function close(result: boolean) {
    dialogRef.current?.close()
    setOpen(false)
    resolveRef.current?.(result)
    resolveRef.current = null
  }

  const isDanger = options.variant === 'danger'

  return (
    <ConfirmContext value={confirm}>
      {children}
      {open && (
        <dialog
          ref={dialogRef}
          className="fixed inset-0 z-[100] m-auto w-full max-w-sm rounded-2xl border border-border/50 bg-card p-0 shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-sm open:animate-in open:fade-in-0 open:zoom-in-95"
          onCancel={() => close(false)}
        >
          <div className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              {isDanger && (
                <div className="shrink-0 mt-0.5 h-9 w-9 rounded-full bg-destructive/10 flex items-center justify-center">
                  <AlertTriangle className="h-4.5 w-4.5 text-destructive" />
                </div>
              )}
              <div className="space-y-1">
                <h3 className="font-semibold text-sm leading-snug">{options.title}</h3>
                {options.description && (
                  <p className="text-sm text-muted-foreground">{options.description}</p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => close(false)}>
                Cancelar
              </Button>
              <Button
                size="sm"
                className={isDanger ? 'bg-destructive/90 text-white hover:bg-destructive' : ''}
                onClick={() => close(true)}
              >
                {options.confirmLabel || 'Confirmar'}
              </Button>
            </div>
          </div>
        </dialog>
      )}
    </ConfirmContext>
  )
}
