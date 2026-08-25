import { describe, it, expect } from 'vitest'
import { periodPace, spendingPace } from '@/utils/pace'

describe('periodPace', () => {
  it('cuenta los dos extremos del período', () => {
    const pace = periodPace('2026-08-01', '2026-08-31', '2026-08-01')
    expect(pace).toMatchObject({ totalDays: 31, elapsedDays: 1, remainingDays: 30 })
  })

  it('a mitad de mes va por la mitad', () => {
    const pace = periodPace('2026-08-01', '2026-08-31', '2026-08-16')!
    expect(pace.elapsedDays).toBe(16)
    expect(pace.elapsedFraction).toBeCloseTo(16 / 31, 5)
  })

  it('el último día está completo, no pasado', () => {
    const pace = periodPace('2026-08-01', '2026-08-31', '2026-08-31')!
    expect(pace.elapsedDays).toBe(31)
    expect(pace.remainingDays).toBe(0)
    expect(pace.elapsedFraction).toBe(1)
  })

  it('no se pasa de 100% con el período terminado', () => {
    const pace = periodPace('2026-08-01', '2026-08-31', '2026-09-20')!
    expect(pace.elapsedFraction).toBe(1)
    expect(pace.elapsedDays).toBe(31)
  })

  it('antes de empezar va en cero', () => {
    const pace = periodPace('2026-09-01', '2026-09-30', '2026-08-20')!
    expect(pace.elapsedDays).toBe(0)
    expect(pace.elapsedFraction).toBe(0)
    expect(pace.remainingDays).toBe(30)
  })

  it('sirve para períodos quincenales', () => {
    const pace = periodPace('2026-08-01', '2026-08-15', '2026-08-08')!
    expect(pace.totalDays).toBe(15)
    expect(pace.elapsedDays).toBe(8)
  })

  it('cruza el cambio de mes', () => {
    const pace = periodPace('2026-08-25', '2026-09-10', '2026-09-01')!
    expect(pace.totalDays).toBe(17)
    expect(pace.elapsedDays).toBe(8)
  })

  it('devuelve null con fechas inválidas o invertidas', () => {
    expect(periodPace('2026-08-31', '2026-08-01', '2026-08-10')).toBeNull()
    expect(periodPace('', '2026-08-01', '2026-08-10')).toBeNull()
  })
})

describe('spendingPace', () => {
  const halfway = 0.5

  it('al día cuando la proyección cierra dentro de lo asignado', () => {
    const pace = spendingPace(50, 100, halfway)
    expect(pace.status).toBe('al-dia')
    expect(pace.spentFraction).toBe(0.5)
    expect(pace.projected).toBe(100)
    expect(pace.aheadPoints).toBeCloseTo(0)
  })

  it('gastar menos que el ritmo también está al día', () => {
    expect(spendingPace(20, 100, halfway).status).toBe('al-dia')
  })

  it('ajustado cuando se pasaría por poco', () => {
    // Proyecta 104 sobre 100 asignados
    expect(spendingPace(52, 100, halfway).status).toBe('ajustado')
  })

  it('sobre el ritmo cuando se pasaría por más del 10%', () => {
    const pace = spendingPace(60, 100, halfway)
    expect(pace.status).toBe('sobre-ritmo')
    expect(pace.projected).toBe(120)
  })

  it('proyecta el cierre según el ritmo actual', () => {
    // Un cuarto del período y ya va 40: cerraría en 160
    expect(spendingPace(40, 100, 0.25).projected).toBe(160)
  })

  it('al arranque del período no alarma por la proyección', () => {
    // 6 de 100 en el día 1 de 30 proyecta 180, pero es demasiado pronto
    const pace = spendingPace(6, 100, 1 / 30)
    expect(pace.projected).toBe(180)
    expect(pace.status).toBe('al-dia')
  })

  it('al arranque sí avisa de lo que ya es un hecho', () => {
    expect(spendingPace(60, 100, 0.05).status).toBe('ajustado')
    expect(spendingPace(120, 100, 0.05).status).toBe('sobre-ritmo')
  })

  it('sin monto asignado no hay ritmo que medir', () => {
    expect(spendingPace(500, 0, halfway)).toMatchObject({ status: 'sin-datos', projected: 0 })
  })

  it('sin período transcurrido no proyecta al infinito', () => {
    const pace = spendingPace(30, 100, 0)
    expect(pace.projected).toBe(30)
    expect(Number.isFinite(pace.projected)).toBe(true)
  })
})
