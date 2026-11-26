import type { getGroupContext } from '@/utils/group-context'
import { InputError } from '@/utils/validation'

type Context = Awaited<ReturnType<typeof getGroupContext>>

/** Defensa adicional a las claves foráneas compuestas de la migración 017. */
export async function requireGroupResource({ supabase, groupId }: Context, table: 'budgets' | 'categories' | 'savings_goals', id: string) {
  const { data, error } = await supabase.from(table).select('id').eq('id', id).eq('group_id', groupId).maybeSingle()
  if (error) throw error
  if (!data) throw new InputError('El recurso no está disponible en este presupuesto.')
}
