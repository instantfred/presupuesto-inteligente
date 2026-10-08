'use server'

import { getGroupContext } from '@/utils/group-context'
import { readEnvelopeBalance } from '@/utils/envelope-balance-server'

export async function getEnvelopeBalance(budgetId: string, categoryId: string) {
  try {
    const context = await getGroupContext()
    return { balance: await readEnvelopeBalance(context, budgetId, categoryId) }
  } catch {
    return { error: 'No se pudo consultar el saldo del sobre.' }
  }
}
