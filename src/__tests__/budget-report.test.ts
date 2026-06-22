import { describe, it, expect } from 'vitest'
import { computePeriodStats } from '@/utils/budget-report'

describe('computePeriodStats', () => {
  it('suma ingresos y gastos y calcula el balance', () => {
    const s = computePeriodStats(
      [
        { category_id: 'a', amount: 1000, type: 'income' },
        { category_id: 'a', amount: 300, type: 'expense' },
        { category_id: 'b', amount: 200, type: 'expense' },
      ],
      [],
    )
    expect(s.totalIncome).toBe(1000)
    expect(s.totalExpense).toBe(500)
    expect(s.balance).toBe(500)
  })

  it('cuenta solo sobres con monto asignado como metas', () => {
    const s = computePeriodStats(
      [{ category_id: 'a', amount: 50, type: 'expense' }],
      [
        { category_id: 'a', assigned_amount: 100 },
        { category_id: 'b', assigned_amount: 0 }, // sin meta
      ],
    )
    expect(s.goalCount).toBe(1)
  })

  it('marca meta cumplida cuando el gasto está dentro de lo asignado y acumula ahorro', () => {
    const s = computePeriodStats(
      [{ category_id: 'a', amount: 80, type: 'expense' }],
      [{ category_id: 'a', assigned_amount: 100 }],
    )
    expect(s.metCount).toBe(1)
    expect(s.compliance).toBe(100)
    expect(s.totalSaved).toBe(20)
    expect(s.totalOverspent).toBe(0)
  })

  it('detecta sobregiro y lo acumula', () => {
    const s = computePeriodStats(
      [{ category_id: 'a', amount: 130, type: 'expense' }],
      [{ category_id: 'a', assigned_amount: 100 }],
    )
    expect(s.metCount).toBe(0)
    expect(s.compliance).toBe(0)
    expect(s.totalOverspent).toBe(30)
    expect(s.totalSaved).toBe(0)
  })

  it('calcula el porcentaje de cumplimiento con varias metas', () => {
    const s = computePeriodStats(
      [
        { category_id: 'a', amount: 50, type: 'expense' },
        { category_id: 'b', amount: 50, type: 'expense' },
        { category_id: 'c', amount: 200, type: 'expense' },
      ],
      [
        { category_id: 'a', assigned_amount: 100 },
        { category_id: 'b', assigned_amount: 100 },
        { category_id: 'c', assigned_amount: 100 },
      ],
    )
    expect(s.goalCount).toBe(3)
    expect(s.metCount).toBe(2)
    expect(s.compliance).toBe(67)
  })

  it('maneja montos como strings (columnas decimal de Supabase)', () => {
    const s = computePeriodStats(
      [{ category_id: 'a', amount: '99.99', type: 'expense' }],
      [{ category_id: 'a', assigned_amount: '100.00' }],
    )
    expect(s.metCount).toBe(1)
    expect(s.totalExpense).toBeCloseTo(99.99)
  })

  it('compliance es 0 cuando no hay metas', () => {
    const s = computePeriodStats([], [])
    expect(s.goalCount).toBe(0)
    expect(s.compliance).toBe(0)
  })
})
