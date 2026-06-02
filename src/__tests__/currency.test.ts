import { describe, it, expect } from 'vitest'
import { parseAmount, formatCurrency } from '@/utils/currency'

describe('parseAmount', () => {
  it('parses a number as-is', () => {
    expect(parseAmount(100)).toBe(100)
    expect(parseAmount(0)).toBe(0)
    expect(parseAmount(-50)).toBe(-50)
  })

  it('parses a numeric string', () => {
    expect(parseAmount('100.50')).toBe(100.5)
    expect(parseAmount('0')).toBe(0)
    expect(parseAmount('-25.75')).toBe(-25.75)
  })

  it('returns 0 for invalid values', () => {
    expect(parseAmount('abc')).toBe(0)
    expect(parseAmount('')).toBe(0)
    expect(parseAmount(NaN)).toBe(0)
  })

  it('handles Supabase decimal strings with many decimals', () => {
    expect(parseAmount('1234.5678')).toBeCloseTo(1234.5678)
  })
})

describe('formatCurrency', () => {
  it('formats USD with 2 decimals by default', () => {
    const result = formatCurrency(1500, 'USD', 2)
    expect(result).toContain('1,500')
    expect(result).toContain('00')
  })

  it('formats CRC (colones)', () => {
    const result = formatCurrency(50000, 'CRC', 0)
    expect(result).toContain('50')
    expect(result).toContain('000')
  })

  it('formats with 0 decimals', () => {
    const result = formatCurrency(1500.99, 'USD', 0)
    expect(result).toContain('1,501')
    expect(result).not.toContain('.')
  })

  it('handles string input via parseAmount', () => {
    const result = formatCurrency('2500.50', 'USD', 2)
    expect(result).toContain('2,500')
    expect(result).toContain('50')
  })

  it('handles zero', () => {
    const result = formatCurrency(0, 'USD', 2)
    expect(result).toContain('0')
  })
})
