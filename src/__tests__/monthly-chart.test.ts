import { describe, it, expect } from 'vitest'
import {
  recentMonthKeys,
  monthlyRangeStart,
  buildMonthlySeries,
} from '@/utils/monthly-chart'

// 20 de agosto de 2026, hora local
const REFERENCE = new Date(2026, 7, 20)

describe('recentMonthKeys', () => {
  it('devuelve la ventana del más viejo al más nuevo', () => {
    expect(recentMonthKeys(REFERENCE, 6)).toEqual([
      '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08',
    ])
  })

  it('cruza el cambio de año', () => {
    expect(recentMonthKeys(new Date(2026, 1, 5), 4)).toEqual([
      '2025-11', '2025-12', '2026-01', '2026-02',
    ])
  })
})

describe('monthlyRangeStart', () => {
  it('es el primer día del mes más viejo', () => {
    expect(monthlyRangeStart(REFERENCE, 6)).toBe('2026-03-01')
    expect(monthlyRangeStart(new Date(2026, 0, 31), 3)).toBe('2025-11-01')
  })
})

describe('buildMonthlySeries', () => {
  it('rellena con cero los meses sin movimientos', () => {
    const series = buildMonthlySeries(
      [{ month: '2026-08', income: '900000', expense: '250000' }],
      REFERENCE,
      3
    )
    expect(series).toEqual([
      { month: 'Jun 26', ingresos: 0, gastos: 0 },
      { month: 'Jul 26', ingresos: 0, gastos: 0 },
      { month: 'Ago 26', ingresos: 900000, gastos: 250000 },
    ])
  })

  it('convierte los numeric que Supabase manda como texto', () => {
    const series = buildMonthlySeries(
      [{ month: '2026-08', income: '1500.55', expense: '0' }],
      REFERENCE,
      1
    )
    expect(series[0]).toEqual({ month: 'Ago 26', ingresos: 1500.55, gastos: 0 })
  })

  it('sin datos devuelve serie vacía para esconder el gráfico', () => {
    expect(buildMonthlySeries([], REFERENCE, 6)).toEqual([])
  })

  it('no pierde meses anteriores a la ventana y los ordena', () => {
    const series = buildMonthlySeries(
      [
        { month: '2026-08', income: 10, expense: 0 },
        { month: '2025-12', income: 5, expense: 1 },
      ],
      REFERENCE,
      2
    )
    expect(series.map(p => p.month)).toEqual(['Dic 25', 'Jul 26', 'Ago 26'])
  })
})
