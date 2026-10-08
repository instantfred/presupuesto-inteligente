import { formatCurrency } from '@/utils/currency'

export type EnvelopeBalance = {
  name: string
  assigned: number
  spent: number
  closed: boolean
  currency: string
  decimals: number
}

export type TransactionFeedback = { message: string; type: 'success' | 'warning' | 'error' }

/** Sólo avisa cuando este gasto cruza un umbral; cruzar varios genera un solo aviso. */
export function expenseFeedback(balance: EnvelopeBalance | null, amount: number): TransactionFeedback {
  if (!balance || balance.closed || balance.assigned <= 0) {
    return { message: 'Gasto registrado', type: 'success' }
  }
  const assigned = Math.round(balance.assigned * 100)
  const after = Math.round(balance.spent * 100)
  const before = after - Math.round(amount * 100)
  const money = (value: number) => formatCurrency(value / 100, balance.currency, balance.decimals)
  if (before <= assigned && after > assigned) {
    return { message: `Gasto registrado. ${balance.name}: excediste el sobre por ${money(after - assigned)}.`, type: 'error' }
  }
  if ([95, 80].some(threshold => before * 100 < assigned * threshold && after * 100 >= assigned * threshold)) {
    return { message: `Gasto registrado. ${balance.name}: consumiste el ${Math.floor(after / assigned * 100)}%; quedan ${money(assigned - after)}.`, type: 'warning' }
  }
  return { message: 'Gasto registrado', type: 'success' }
}
