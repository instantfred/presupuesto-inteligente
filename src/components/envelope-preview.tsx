'use client'

import { useEffect, useState } from 'react'
import { getEnvelopeBalance } from '@/app/actions/envelope-balance'
import { formatCurrency } from '@/utils/currency'
import type { EnvelopeBalance } from '@/utils/envelope-feedback'

export function EnvelopePreview({ budgetId, categoryId, amount }: { budgetId: string; categoryId: string; amount: string }) {
  const key = `${budgetId}:${categoryId}`
  const [result, setResult] = useState<{ key: string; balance?: EnvelopeBalance | null; error?: string } | null>(null)

  useEffect(() => {
    if (!budgetId || !categoryId) return
    let active = true
    getEnvelopeBalance(budgetId, categoryId).then(data => {
      if (active) setResult({ key, ...data })
    }).catch(() => {
      if (active) setResult({ key, error: 'No se pudo consultar el saldo del sobre.' })
    })
    return () => { active = false }
  }, [budgetId, categoryId, key])

  if (!budgetId || !categoryId) return null
  const current = result?.key === key ? result : null
  if (!current) return <p role="status" className="text-sm text-muted-foreground">Consultando saldo del sobre…</p>
  if (current.error) return <p role="status" className="text-sm text-muted-foreground">{current.error} Podés guardar el gasto igualmente.</p>
  const balance = current.balance
  if (!balance || balance.assigned <= 0) return <p role="status" className="text-sm text-muted-foreground">Esta categoría no tiene un monto asignado en sobres para este presupuesto.</p>

  const available = Math.round((balance.assigned - balance.spent) * 100) / 100
  const value = Number(amount)
  const hasAmount = Number.isFinite(value) && value > 0
  const projected = Math.round((available - (hasAmount ? value : 0)) * 100) / 100
  const money = (n: number) => formatCurrency(n, balance.currency, balance.decimals)
  return (
    <div role="status" aria-live="polite" className={`rounded-lg border p-3 text-sm space-y-1 ${projected < 0 ? 'surface-danger' : 'bg-secondary/50'}`}>
      <p className="font-medium">Sobre: {balance.name}{balance.closed ? ' · Cerrado' : ''}</p>
      <p>{available < 0 ? `Ya excedido por ${money(-available)}.` : `Disponible: ${money(available)}.`}</p>
      {hasAmount && <p>{projected < 0 ? `Con este gasto, el sobre quedaría excedido por ${money(-projected)}.` : `Con este gasto quedarían ${money(projected)}.`}</p>}
      {balance.closed && <p className="text-xs">Este sobre está cerrado; no generará alertas de consumo.</p>}
    </div>
  )
}
