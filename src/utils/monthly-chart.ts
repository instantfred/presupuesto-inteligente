import { parseAmount } from '@/utils/currency'

const MONTH_LABELS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

export type MonthlyTotal = {
  /** YYYY-MM */
  month: string
  income: number | string
  expense: number | string
}

export type MonthlyPoint = {
  /** Etiqueta corta para el gráfico, p. ej. "Ago 26" */
  month: string
  ingresos: number
  gastos: number
}

/** Los últimos `count` meses en clave YYYY-MM, del más viejo al más nuevo. */
export function recentMonthKeys(reference: Date, count: number): string[] {
  const keys: string[] = []
  for (let back = count - 1; back >= 0; back--) {
    const date = new Date(reference.getFullYear(), reference.getMonth() - back, 1)
    keys.push(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
  }
  return keys
}

/** Primer día del mes más viejo de la ventana, en formato YYYY-MM-DD. */
export function monthlyRangeStart(reference: Date, count: number): string {
  return `${recentMonthKeys(reference, count)[0]}-01`
}

/**
 * Serie para el gráfico de tendencia: rellena los meses sin movimientos con
 * cero para que la ventana se vea completa. Sin datos devuelve una serie vacía
 * (el dashboard esconde el gráfico).
 */
export function buildMonthlySeries(
  totals: MonthlyTotal[],
  reference: Date,
  count = 6
): MonthlyPoint[] {
  if (totals.length === 0) return []

  const byMonth = new Map(totals.map(total => [total.month, total]))
  // Meses fuera de la ventana (si el servidor devolviera alguno) no se pierden
  const keys = [...new Set([...recentMonthKeys(reference, count), ...byMonth.keys()])].sort()

  return keys.map(key => {
    const total = byMonth.get(key)
    const [year, month] = key.split('-')
    return {
      month: `${MONTH_LABELS[parseInt(month) - 1]} ${year.slice(2)}`,
      ingresos: total ? parseAmount(total.income) : 0,
      gastos: total ? parseAmount(total.expense) : 0,
    }
  })
}
