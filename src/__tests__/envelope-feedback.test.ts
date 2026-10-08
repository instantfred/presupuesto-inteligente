import { describe, it, expect } from 'vitest'
import { expenseFeedback, type EnvelopeBalance } from '@/utils/envelope-feedback'

const base: EnvelopeBalance = { name: 'Supermercado', assigned: 100, spent: 0, closed: false, currency: 'CRC', decimals: 2 }
const feedback = (before: number, amount: number) => expenseFeedback({ ...base, spent: before + amount }, amount)

describe('Avisos de sobres', () => {
  it('avisa al cruzar exactamente 80% y 95%', () => {
    expect(feedback(70, 10)).toMatchObject({ type: 'warning', message: expect.stringContaining('80%') })
    expect(feedback(90, 5)).toMatchObject({ type: 'warning', message: expect.stringContaining('95%') })
  })
  it('no repite alertas dentro de la misma franja', () => {
    expect(feedback(80, 5).type).toBe('success')
    expect(feedback(95, 2).type).toBe('success')
    expect(feedback(101, 10).type).toBe('success')
  })
  it('prioriza el exceso y sólo lo avisa cuando se cruza el límite', () => {
    expect(feedback(70, 40)).toMatchObject({ type: 'error', message: expect.stringContaining('excediste') })
    expect(feedback(100, 0.01).type).toBe('error')
    expect(feedback(99.99, 0.01).type).toBe('success')
  })
  it('al saltar varias franjas da un único aviso con el consumo actual', () => {
    expect(feedback(50, 48)).toMatchObject({ type: 'warning', message: expect.stringContaining('98%') })
  })
  it('ignora sobres cerrados, sin asignación y categorías sin sobre', () => {
    expect(expenseFeedback(null, 20).type).toBe('success')
    expect(expenseFeedback({ ...base, spent: 90, closed: true }, 20).type).toBe('success')
    expect(expenseFeedback({ ...base, assigned: 0, spent: 20 }, 20).type).toBe('success')
  })
  it('redondea a centavos antes de comparar umbrales', () => {
    expect(feedback(79.9, 0.1).type).toBe('warning')
  })
})
