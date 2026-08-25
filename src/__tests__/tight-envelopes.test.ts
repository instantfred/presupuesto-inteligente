import { describe, it, expect } from 'vitest'
import { pickTightEnvelopes, type EnvelopeStatus } from '@/utils/tight-envelopes'

function envelope(
  name: string,
  spent: number,
  assigned: number,
  closed = false
): EnvelopeStatus {
  return {
    categoryId: name,
    name,
    icon: null,
    color: null,
    assigned,
    spent,
    fraction: assigned > 0 ? spent / assigned : 0,
    closed,
  }
}

describe('pickTightEnvelopes', () => {
  it('ordena por porcentaje gastado, no por monto', () => {
    const picked = pickTightEnvelopes([
      envelope('Casa', 700, 1000),      // 70%
      envelope('Súper', 95, 100),       // 95%
      envelope('Gasolina', 80, 100),    // 80%
    ])
    expect(picked.map(e => e.name)).toEqual(['Súper', 'Gasolina', 'Casa'])
  })

  it('deja fuera los holgados', () => {
    const picked = pickTightEnvelopes([
      envelope('Súper', 95, 100),
      envelope('Ropa', 10, 100),
    ])
    expect(picked.map(e => e.name)).toEqual(['Súper'])
  })

  it('deja fuera los cerrados: ya tienen veredicto', () => {
    const picked = pickTightEnvelopes([envelope('Súper', 95, 100, true)])
    expect(picked).toEqual([])
  })

  it('deja fuera los que no tienen monto asignado', () => {
    expect(pickTightEnvelopes([envelope('Sin sobre', 500, 0)])).toEqual([])
  })

  it('incluye los sobregirados y los pone primero', () => {
    const picked = pickTightEnvelopes([
      envelope('Súper', 90, 100),
      envelope('Gasolina', 130, 100),
    ])
    expect(picked[0].name).toBe('Gasolina')
  })

  it('corta en el límite', () => {
    const picked = pickTightEnvelopes(
      [envelope('a', 99, 100), envelope('b', 98, 100), envelope('c', 97, 100), envelope('d', 96, 100)],
      { limit: 3 }
    )
    expect(picked).toHaveLength(3)
  })

  it('sin sobres apretados devuelve vacío', () => {
    expect(pickTightEnvelopes([envelope('Ropa', 5, 100)])).toEqual([])
  })
})
