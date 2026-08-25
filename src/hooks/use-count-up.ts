'use client'

import { useEffect, useRef, useState } from 'react'

const DEFAULT_DURATION = 500

function wantsLessMotion(): boolean {
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Lleva un número desde donde está hasta su nuevo valor en `duration` ms y
 * devuelve el intermedio, para que quien lo use lo formatee como quiera.
 *
 * El valor en curso vive en un ref además del estado: si el número cambia a
 * mitad de camino, la animación siguiente arranca desde lo que se está viendo
 * y no desde el valor viejo, que daría un salto.
 *
 * Con "reducir movimiento" activado salta directo al final.
 */
export function useCountUp(value: number, duration = DEFAULT_DURATION): number {
  const [display, setDisplay] = useState(0)
  const displayRef = useRef(0)

  useEffect(() => {
    if (!Number.isFinite(value) || displayRef.current === value) return

    const show = (v: number) => {
      displayRef.current = v
      setDisplay(v)
    }

    if (duration <= 0 || wantsLessMotion()) {
      const id = requestAnimationFrame(() => show(value))
      return () => cancelAnimationFrame(id)
    }

    const from = displayRef.current
    let raf = 0
    let startedAt: number | null = null

    const step = (now: number) => {
      if (startedAt === null) startedAt = now
      const t = Math.min((now - startedAt) / duration, 1)
      // easeOutCubic: sale rápido y frena, que es como se lee un contador
      show(from + (value - from) * (1 - Math.pow(1 - t, 3)))
      if (t < 1) raf = requestAnimationFrame(step)
    }

    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])

  return display
}
