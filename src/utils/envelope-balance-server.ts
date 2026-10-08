import { getGroupContext } from '@/utils/group-context'
import { parseAmount } from '@/utils/currency'
import type { EnvelopeBalance } from '@/utils/envelope-feedback'

type Context = Awaited<ReturnType<typeof getGroupContext>>

export async function readEnvelopeBalance({ supabase, groupId }: Context, budgetId: string, categoryId: string): Promise<EnvelopeBalance | null> {
  const envelope = await supabase.from('budget_envelopes')
    .select('assigned_amount, closed').eq('group_id', groupId)
    .eq('budget_id', budgetId).eq('category_id', categoryId).maybeSingle()
  if (envelope.error) throw envelope.error
  if (!envelope.data) return null

  const [totals, category, group] = await Promise.all([
    // El total del RPC incluye todas las filas aunque sólo pidamos una.
    supabase.rpc('search_transactions', {
      p_group_id: groupId, p_budget_id: budgetId, p_category_ids: [categoryId],
      p_type: 'expense', p_limit: 1, p_offset: 0,
    }),
    supabase.from('categories').select('name').eq('group_id', groupId).eq('id', categoryId).single(),
    supabase.from('family_groups').select('currency, decimals').eq('id', groupId).single(),
  ])
  if (totals.error || category.error || group.error) throw totals.error || category.error || group.error
  return {
    name: category.data.name, assigned: parseAmount(envelope.data.assigned_amount),
    spent: parseAmount(totals.data?.[0]?.total_expense ?? 0), closed: envelope.data.closed,
    currency: group.data.currency || 'USD', decimals: group.data.decimals ?? 2,
  }
}
