import { describe, it, expect, vi, beforeEach } from 'vitest'

const rpc = vi.fn()

vi.mock('@/utils/supabase/client', () => ({
  createClient: () => ({ rpc }),
}))

const { suggestCategory, MIN_SUGGEST_LENGTH } = await import('@/utils/suggest-category')

describe('suggestCategory', () => {
  beforeEach(() => rpc.mockReset())

  it('no consulta con menos de 3 letras', async () => {
    expect(await suggestCategory('group-1', 'su')).toBeNull()
    expect(await suggestCategory('group-1', '   ')).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
    expect(MIN_SUGGEST_LENGTH).toBe(3)
  })

  it('devuelve la categoría con el detalle de ejemplo', async () => {
    rpc.mockResolvedValue({
      data: [{ category_id: 'cat-super', matches: '7', sample_detail: 'Auto Mercado' }],
      error: null,
    })

    const suggestion = await suggestCategory('group-1', 'auto mercado sábado')

    expect(rpc).toHaveBeenCalledWith('suggest_category_for_detail', {
      p_group_id: 'group-1',
      p_detail: 'auto mercado sábado',
      p_type: 'expense',
    })
    expect(suggestion).toEqual({ categoryId: 'cat-super', matches: 7, sample: 'Auto Mercado' })
  })

  it('acepta otro tipo de movimiento', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    await suggestCategory('group-1', 'salario', 'income')
    expect(rpc.mock.calls[0][1].p_type).toBe('income')
  })

  it('sin coincidencias devuelve null', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    expect(await suggestCategory('group-1', 'algo nuevo')).toBeNull()
  })

  it('un error no rompe la captura: devuelve null', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    expect(await suggestCategory('group-1', 'super')).toBeNull()
  })
})
