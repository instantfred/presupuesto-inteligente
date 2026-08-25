import { describe, it, expect } from 'vitest'
import { safeNextPath } from '@/utils/safe-redirect'

describe('safeNextPath', () => {
  it('acepta rutas internas', () => {
    expect(safeNextPath('/auth/reset-password')).toBe('/auth/reset-password')
    expect(safeNextPath('/dashboard/transactions?filter=all')).toBe('/dashboard/transactions?filter=all')
  })

  it('cae al destino por defecto sin valor', () => {
    expect(safeNextPath(null)).toBe('/dashboard')
    expect(safeNextPath(undefined)).toBe('/dashboard')
    expect(safeNextPath('')).toBe('/dashboard')
  })

  it('rechaza destinos externos', () => {
    expect(safeNextPath('https://malicioso.com')).toBe('/dashboard')
    expect(safeNextPath('//malicioso.com/phishing')).toBe('/dashboard')
    expect(safeNextPath('/\\malicioso.com')).toBe('/dashboard')
    expect(safeNextPath('javascript:alert(1)')).toBe('/dashboard')
  })

  it('rechaza caracteres de control que romperían la cabecera', () => {
    expect(safeNextPath('/dashboard\nLocation: https://malicioso.com')).toBe('/dashboard')
    expect(safeNextPath('/dashboard\r\n')).toBe('/dashboard')
  })

  it('respeta el destino por defecto que le pasen', () => {
    expect(safeNextPath(null, '/login')).toBe('/login')
  })
})
