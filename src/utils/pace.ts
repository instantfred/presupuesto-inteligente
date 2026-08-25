import { parseDateString, todayLocal } from '@/utils/date'

const DAY_MS = 86400000

export type PeriodPace = {
  totalDays: number
  /** Día del período en que vamos, de 1 a totalDays (0 si aún no empieza) */
  elapsedDays: number
  remainingDays: number
  /** 0 a 1 */
  elapsedFraction: number
}

/**
 * En qué punto del período estamos, contando días de calendario locales
 * (ambos extremos incluidos: del 1 al 31 son 31 días, no 30).
 */
export function periodPace(
  startDate: string,
  endDate: string,
  today: string = todayLocal()
): PeriodPace | null {
  const start = parseDateString(startDate).getTime()
  const end = parseDateString(endDate).getTime()
  const now = parseDateString(today).getTime()

  if (isNaN(start) || isNaN(end) || isNaN(now) || end < start) return null

  // Redondeo por si algún día se usa en una zona con horario de verano
  const totalDays = Math.round((end - start) / DAY_MS) + 1
  const elapsedDays = Math.min(Math.max(Math.round((now - start) / DAY_MS) + 1, 0), totalDays)

  return {
    totalDays,
    elapsedDays,
    remainingDays: Math.max(totalDays - elapsedDays, 0),
    elapsedFraction: elapsedDays / totalDays,
  }
}

export type PaceStatus = 'sin-datos' | 'al-dia' | 'ajustado' | 'sobre-ritmo'

/**
 * Proyectar el cierre con muy poco período transcurrido da números absurdos
 * (gastar en el día 1 lo de un día proyecta el presupuesto exacto, y un poco
 * más lo dispara). Debajo de esto no se proyecta ni se juzga por proyección.
 */
export const MIN_FRACTION_TO_PROJECT = 0.15

export type SpendingPace = {
  /** 0 a 1+ (puede pasarse de 1 con sobregiro) */
  spentFraction: number
  status: PaceStatus
  /** Gasto al cierre del período si se mantiene este ritmo */
  projected: number
  /** Puntos porcentuales de diferencia entre lo gastado y lo esperado a hoy */
  aheadPoints: number
}

/**
 * Compara lo gastado con lo que correspondería al día en que va el período.
 *
 * El veredicto sale de la proyección al cierre y no de la diferencia de
 * puntos: ir 9 puntos adelante a mitad de período significa cerrar 20% por
 * encima de lo asignado, y llamarle "ajustado" a eso engaña.
 */
export function spendingPace(
  spent: number,
  assigned: number,
  elapsedFraction: number
): SpendingPace {
  if (assigned <= 0) {
    return { spentFraction: 0, status: 'sin-datos', projected: 0, aheadPoints: 0 }
  }

  const spentFraction = spent / assigned
  const aheadPoints = (spentFraction - elapsedFraction) * 100
  // Sin período transcurrido no hay ritmo que proyectar
  const projected = elapsedFraction > 0 ? spent / elapsedFraction : spent

  let status: PaceStatus
  if (elapsedFraction >= MIN_FRACTION_TO_PROJECT) {
    const ratio = projected / assigned
    status = ratio <= 1 ? 'al-dia' : ratio <= 1.1 ? 'ajustado' : 'sobre-ritmo'
  } else {
    // Al arranque del período sólo se avisa de lo que ya es un hecho
    status = spentFraction > 1 ? 'sobre-ritmo' : spentFraction > 0.5 ? 'ajustado' : 'al-dia'
  }

  return { spentFraction, status, projected, aheadPoints }
}
