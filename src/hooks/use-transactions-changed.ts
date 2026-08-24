'use client'

import { useEffect, useRef } from 'react'

const TRANSACTIONS_CHANGED = 'presupuesto:transactions-changed'

/**
 * Avisa a las pantallas abiertas que los movimientos cambiaron. La captura
 * rápida vive en la navegación, así que no puede tocar el estado de la página
 * que está debajo; este evento le deja pedirle que recargue.
 */
export function notifyTransactionsChanged() {
  window.dispatchEvent(new Event(TRANSACTIONS_CHANGED))
}

export function useTransactionsChanged(onChange: () => void) {
  const handler = useRef(onChange)

  useEffect(() => {
    handler.current = onChange
  }, [onChange])

  useEffect(() => {
    const listener = () => handler.current()
    window.addEventListener(TRANSACTIONS_CHANGED, listener)
    return () => window.removeEventListener(TRANSACTIONS_CHANGED, listener)
  }, [])
}
