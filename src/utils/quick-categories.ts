export type QuickCategory = {
  id: string
  name: string
  color: string | null
  icon?: string | null
  type: string
  parent_id: string | null
}

/**
 * Categorías que se muestran como chips en la captura rápida: primero las más
 * usadas (en el orden que da el servidor) y después el resto para rellenar,
 * con las subcategorías antes que las padres porque son las que llevan sobre.
 */
export function pickQuickCategories<T extends QuickCategory>(
  frequentIds: string[],
  expenseCategories: T[],
  limit = 8
): T[] {
  const byId = new Map(expenseCategories.map(c => [c.id, c]))
  const picked: T[] = []
  const seen = new Set<string>()

  for (const id of frequentIds) {
    const category = byId.get(id)
    if (category && !seen.has(id)) {
      picked.push(category)
      seen.add(id)
    }
  }

  const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'es')
  const rest = expenseCategories.filter(c => !seen.has(c.id))
  const fillers = [
    ...rest.filter(c => c.parent_id).sort(byName),
    ...rest.filter(c => !c.parent_id).sort(byName),
  ]

  return [...picked, ...fillers].slice(0, limit)
}
