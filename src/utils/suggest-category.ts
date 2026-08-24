import { createClient } from '@/utils/supabase/client'

/** Mínimo de letras antes de molestar al servidor con una sugerencia. */
export const MIN_SUGGEST_LENGTH = 3

export type CategorySuggestion = {
  categoryId: string
  matches: number
  /** Un detalle anterior de esa categoría, para explicar la sugerencia. */
  sample: string | null
}

/**
 * Categoría que el historial asocia con este detalle, o null si no hay con
 * qué compararlo.
 */
export async function suggestCategory(
  groupId: string,
  detail: string,
  type: string = 'expense'
): Promise<CategorySuggestion | null> {
  if (detail.trim().length < MIN_SUGGEST_LENGTH) return null

  const supabase = createClient()
  const { data, error } = await supabase.rpc('suggest_category_for_detail', {
    p_group_id: groupId,
    p_detail: detail,
    p_type: type,
  })

  if (error) return null

  const row = (Array.isArray(data) ? data[0] : data) as
    | { category_id: string; matches: number | string; sample_detail: string | null }
    | undefined

  if (!row?.category_id) return null

  return {
    categoryId: row.category_id,
    matches: Number(row.matches),
    sample: row.sample_detail,
  }
}
