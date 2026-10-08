import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  requireEditor: vi.fn(), insert: vi.fn(), readBalance: vi.fn(), revalidatePath: vi.fn(),
}))
vi.mock('@/utils/group-context', () => ({ requireEditor: mocks.requireEditor }))
vi.mock('@/utils/envelope-balance-server', () => ({ readEnvelopeBalance: mocks.readBalance }))
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

import { createTransaction, quickAddTransaction } from '@/app/actions/transactions'

function input(type = 'expense', amount = '10') {
  const data = new FormData()
  Object.entries({ type, amount, categoryId: 'category-1', budgetId: 'budget-1', date: '2026-10-07' })
    .forEach(([key, value]) => data.set(key, value))
  return data
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireEditor.mockResolvedValue({ groupId: 'group-1', role: 'editor', supabase: { from: () => ({ insert: mocks.insert }) } })
  mocks.insert.mockResolvedValue({ error: null })
  mocks.readBalance.mockResolvedValue({ name: 'Supermercado', assigned: 100, spent: 80, closed: false, currency: 'CRC', decimals: 0 })
})

describe.each([['formulario completo', createTransaction], ['captura rápida', quickAddTransaction]])('%s', (_, save) => {
  it('devuelve un aviso con el saldo posterior al guardado', async () => {
    const result = await save(null, input())
    expect(result).toMatchObject({ success: true, feedback: { type: 'warning', message: expect.stringContaining('80%') } })
    expect(mocks.insert).toHaveBeenCalledTimes(1)
    expect(mocks.insert.mock.invocationCallOrder[0]).toBeLessThan(mocks.readBalance.mock.invocationCallOrder[0])
  })
  it('confirma el guardado aunque falle la consulta del sobre', async () => {
    mocks.readBalance.mockRejectedValue(new Error('Sin conexión'))
    expect(await save(null, input())).toMatchObject({ success: true, feedback: { message: expect.stringContaining('Gasto registrado.') } })
    expect(mocks.insert).toHaveBeenCalledTimes(1)
  })
  it('no consulta sobres para ingresos', async () => {
    expect(await save(null, input('income'))).toMatchObject({ success: true, feedback: { message: 'Ingreso registrado', type: 'success' } })
    expect(mocks.readBalance).not.toHaveBeenCalled()
  })
  it('no devuelve avisos de éxito si la base rechaza el gasto', async () => {
    mocks.insert.mockResolvedValue({ error: { message: 'No autorizado' } })
    expect(await save(null, input())).toEqual({ error: 'Error de base de datos: No autorizado' })
    expect(mocks.readBalance).not.toHaveBeenCalled()
  })
  it('rechaza montos no finitos antes de escribir', async () => {
    expect(await save(null, input('expense', 'Infinity'))).toEqual({ error: 'El monto debe ser mayor a 0.' })
    expect(mocks.insert).not.toHaveBeenCalled()
  })
})
