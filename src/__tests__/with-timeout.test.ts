import { describe, it, expect } from 'vitest'
import { withTimeout, TimeoutError } from '@/utils/with-timeout'

const delay = <T>(ms: number, value: T) =>
  new Promise<T>(resolve => setTimeout(() => resolve(value), ms))

const reject = (ms: number, err: Error) =>
  new Promise((_, r) => setTimeout(() => r(err), ms))

describe('withTimeout', () => {
  it('resuelve con el valor si la promesa termina antes del límite', async () => {
    const result = await withTimeout(delay(10, 'ok'), 100)
    expect(result).toBe('ok')
  })

  it('rechaza con TimeoutError si excede el límite', async () => {
    await expect(withTimeout(delay(100, 'tarde'), 20)).rejects.toBeInstanceOf(TimeoutError)
  })

  it('propaga el error original si la promesa rechaza antes del límite', async () => {
    const original = new Error('falla de red')
    await expect(withTimeout(reject(10, original), 100)).rejects.toBe(original)
  })

  it('usa el mensaje personalizado en el TimeoutError', async () => {
    await expect(withTimeout(delay(100, 1), 20, 'demasiado lento')).rejects.toThrow('demasiado lento')
  })
})
