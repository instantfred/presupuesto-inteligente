/**
 * Helpers de fecha "calendario" (YYYY-MM-DD, sin hora).
 *
 * Ojo: `new Date().toISOString()` convierte a UTC, así que en Costa Rica
 * (UTC-6) todo lo creado después de las 18:00 locales sale con la fecha del
 * día siguiente. Estos helpers siempre trabajan con el calendario local del
 * dispositivo.
 */

/** Formatea un Date como YYYY-MM-DD usando el calendario local, no UTC. */
export function toDateString(d: Date): string {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** La fecha de hoy (YYYY-MM-DD) según el reloj local del dispositivo. */
export function todayLocal(): string {
  return toDateString(new Date())
}

/**
 * Convierte YYYY-MM-DD a un Date en medianoche local.
 * `new Date('2026-08-20')` se interpreta como medianoche UTC, que en CR es el
 * 19 a las 18:00; esto evita ese corrimiento de un día.
 */
export function parseDateString(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/**
 * Días de calendario entre hoy y `value` (YYYY-MM-DD). Positivo si es futuro,
 * 0 si es hoy, negativo si ya pasó.
 */
export function daysFromToday(value: string): number {
  const today = parseDateString(todayLocal())
  const target = parseDateString(value)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}
