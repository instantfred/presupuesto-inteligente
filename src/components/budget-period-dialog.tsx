'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** La capa superior evita recortes por los contenedores de la página. */
export function BudgetPeriodDialog({ labelId, onDismiss, children }: {
  labelId: string; onDismiss: () => void; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const trigger = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return createPortal(<dialog ref={ref} className="budget-period-dialog" aria-labelledby={labelId}
    onCancel={onDismiss}
    onClose={() => { if (!ref.current?.open) onDismiss() }}
    onClick={event => { if (event.target === event.currentTarget) onDismiss() }}>
    <div>{children}</div>
  </dialog>, document.body)
}
