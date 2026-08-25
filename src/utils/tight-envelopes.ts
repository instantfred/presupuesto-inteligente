export type EnvelopeStatus = {
  categoryId: string
  name: string
  icon: string | null
  color: string | null
  assigned: number
  spent: number
  /** Gastado sobre asignado; puede pasar de 1 con sobregiro */
  fraction: number
  closed: boolean
}

/**
 * Los sobres que más apuran, para el resumen del dashboard: primero el que va
 * más gastado. Los cerrados quedan fuera (ya tienen veredicto) y los que van
 * holgados tampoco aportan: si no hay ninguno apretado, la lista vacía es la
 * buena noticia.
 */
export function pickTightEnvelopes(
  envelopes: EnvelopeStatus[],
  { limit = 3, minFraction = 0.6 }: { limit?: number; minFraction?: number } = {}
): EnvelopeStatus[] {
  return envelopes
    .filter(e => !e.closed && e.assigned > 0 && e.fraction >= minFraction)
    .sort((a, b) => b.fraction - a.fraction)
    .slice(0, limit)
}
