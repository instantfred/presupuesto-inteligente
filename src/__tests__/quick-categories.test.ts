import { describe, it, expect } from 'vitest'
import { pickQuickCategories, type QuickCategory } from '@/utils/quick-categories'

function cat(id: string, name: string, parent_id: string | null = null): QuickCategory {
  return { id, name, color: null, type: 'expense', parent_id }
}

const superm = cat('c1', 'Supermercado', 'p1')
const gas = cat('c2', 'Gasolina', 'p1')
const vet = cat('c3', 'Veterinario', 'p2')
const casa = cat('p1', 'Casa')
const mascotas = cat('p2', 'Mascotas')
const all = [superm, gas, vet, casa, mascotas]

describe('pickQuickCategories', () => {
  it('respeta el orden de las más usadas', () => {
    const picked = pickQuickCategories(['c3', 'c1'], all)
    expect(picked.slice(0, 2).map(c => c.id)).toEqual(['c3', 'c1'])
  })

  it('rellena con el resto: subcategorías antes que padres, alfabéticas', () => {
    const picked = pickQuickCategories(['c1'], all)
    expect(picked.map(c => c.id)).toEqual(['c1', 'c2', 'c3', 'p1', 'p2'])
  })

  it('sin historial usa solo el relleno', () => {
    const picked = pickQuickCategories([], all)
    expect(picked.map(c => c.name)).toEqual([
      'Gasolina', 'Supermercado', 'Veterinario', 'Casa', 'Mascotas',
    ])
  })

  it('ignora ids que ya no existen y no repite', () => {
    const picked = pickQuickCategories(['borrada', 'c1', 'c1'], all)
    expect(picked.filter(c => c.id === 'c1')).toHaveLength(1)
    expect(picked.map(c => c.id)).not.toContain('borrada')
  })

  it('corta en el límite', () => {
    // c3 por frecuencia y después el primer relleno alfabético (Gasolina)
    const picked = pickQuickCategories(['c3'], all, 2)
    expect(picked.map(c => c.id)).toEqual(['c3', 'c2'])
  })

  it('devuelve vacío si no hay categorías de gasto', () => {
    expect(pickQuickCategories(['c1'], [])).toEqual([])
  })
})
