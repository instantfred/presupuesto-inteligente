import { describe, expect, it } from 'vitest'
import { savingsProgress } from '@/utils/savings-progress'

describe('Hitos de ahorro', () => {
  it('avanza al siguiente hito sólo al alcanzar el anterior', () => {
    expect(savingsProgress(1000, 0)).toMatchObject({ percentage: 0, nextMilestone: 25, toNextMilestone: 250, reached: false })
    expect(savingsProgress(1000, 250)).toMatchObject({ percentage: 25, nextMilestone: 50, toNextMilestone: 250 })
    expect(savingsProgress(1000, 750)).toMatchObject({ nextMilestone: 100, toNextMilestone: 250, remaining: 250 })
  })
  it('no declara completada una meta por redondear y limita la barra si hay aportes extra', () => {
    expect(savingsProgress(100, 99.99)).toMatchObject({ reached: false, remaining: expect.any(Number) })
    expect(savingsProgress(100, 125)).toMatchObject({ saved: 125, percentage: 100, reached: true, remaining: 0, toNextMilestone: 0 })
  })
  it('sugiere montos representables en la moneda y maneja objetivos nulos sin divisiones inválidas', () => {
    expect(savingsProgress(101, 25, 0).toNextMilestone).toBe(1)
    expect(savingsProgress(1, 0.249, 2).toNextMilestone).toBe(0.01)
    expect(savingsProgress(0, 0)).toMatchObject({ percentage: 0, reached: false, remaining: 0 })
  })
})
