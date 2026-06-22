import { parseAmount } from '@/utils/currency'

type Tx = { category_id: string; amount: number | string; type: string }
type Env = { category_id: string; assigned_amount: number | string }

export type PeriodStats = {
  totalIncome: number
  totalExpense: number
  balance: number
  totalAssigned: number
  goalCount: number
  metCount: number
  compliance: number // % de metas cumplidas (0-100)
  totalSaved: number
  totalOverspent: number
}

/**
 * Calcula los agregados de un período a partir de sus transacciones y sobres.
 * Una "meta" es un sobre con monto asignado > 0; se considera cumplida si el
 * gasto se mantuvo dentro de lo asignado (con tolerancia de redondeo).
 */
export function computePeriodStats(transactions: Tx[], envelopes: Env[]): PeriodStats {
  let totalIncome = 0
  let totalExpense = 0
  const spentByCategory: Record<string, number> = {}

  for (const t of transactions) {
    const amt = parseAmount(t.amount)
    if (t.type === 'income') {
      totalIncome += amt
    } else if (t.type === 'expense') {
      totalExpense += amt
      spentByCategory[t.category_id] = (spentByCategory[t.category_id] || 0) + amt
    }
  }

  let totalAssigned = 0
  let goalCount = 0
  let metCount = 0
  let totalSaved = 0
  let totalOverspent = 0

  for (const e of envelopes) {
    const assigned = parseAmount(e.assigned_amount)
    totalAssigned += assigned
    if (assigned > 0) {
      goalCount++
      const spent = spentByCategory[e.category_id] || 0
      const available = assigned - spent
      if (available >= -0.005) metCount++
      if (available > 0) totalSaved += available
      else if (available < 0) totalOverspent += -available
    }
  }

  return {
    totalIncome,
    totalExpense,
    balance: totalIncome - totalExpense,
    totalAssigned,
    goalCount,
    metCount,
    compliance: goalCount > 0 ? Math.round((metCount / goalCount) * 100) : 0,
    totalSaved,
    totalOverspent,
  }
}
