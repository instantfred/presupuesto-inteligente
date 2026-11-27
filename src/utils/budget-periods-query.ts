import { createClient } from '@/utils/supabase/client'
import { todayLocal } from '@/utils/date'

export const BUDGET_PERIODS_PAGE_SIZE = 4

/** El rango se aplica en Postgres; nunca se descarga el historial completo. */
export async function fetchBudgetPeriods(groupId: string, archived: boolean, offset = 0) {
  const { data, count, error } = await createClient().from('budgets')
    .select('*', { count: 'exact' })
    .eq('group_id', groupId).eq('archived', archived)
    .order('start_date', { ascending: false }).order('id', { ascending: false })
    .range(offset, offset + BUDGET_PERIODS_PAGE_SIZE - 1)
  if (error) throw error
  if (count === null) throw new Error('No se pudo contar los períodos.')
  return { rows: data || [], total: count }
}

/** Los contadores consultan sólo cabeceras, sin transferir presupuestos. */
export async function fetchBudgetPeriodCounts(groupId: string) {
  const supabase = createClient()
  const today = todayLocal()
  const [archived, current] = await Promise.all([
    supabase.from('budgets').select('id', { count: 'exact', head: true })
      .eq('group_id', groupId).eq('archived', true),
    supabase.from('budgets').select('id', { count: 'exact', head: true })
      .eq('group_id', groupId).eq('archived', false).lte('start_date', today).gte('end_date', today),
  ])
  if (archived.error) throw archived.error
  if (current.error) throw current.error
  if (archived.count === null || current.count === null) throw new Error('No se pudieron contar los períodos.')
  return { archived: archived.count, current: current.count }
}
