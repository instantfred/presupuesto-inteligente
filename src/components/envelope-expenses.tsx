'use client'

import { useEffect, useId, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { formatCurrency } from '@/utils/currency'
import { parseDateString } from '@/utils/date'
import { withTimeout } from '@/utils/with-timeout'

type Expense = { id: string; detail: string | null; date: string; amount: number }

function ExpenseList({ budgetId, categoryId, currency, decimals }: {
  budgetId: string; categoryId: string; currency: string; decimals: number
}) {
  const [expenses, setExpenses] = useState<Expense[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const result = await withTimeout((async () => await createClient()
          .from('transactions')
          .select('id, detail, date, amount')
          .eq('budget_id', budgetId)
          .eq('category_id', categoryId)
          .eq('type', 'expense')
          .order('date', { ascending: false })
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(6))())
        if (result.error) throw result.error
        if (active) setExpenses(result.data || [])
      } catch {
        if (active) setError(true)
      }
    }
    void load()
    return () => { active = false }
  }, [budgetId, categoryId, attempt])

  if (error) return (
    <div role="alert" className="text-sm">
      <p>No se pudieron cargar los gastos.</p>
      <button type="button" className="min-h-11 text-brand-foreground underline underline-offset-4"
        onClick={() => { setError(false); setAttempt(value => value + 1) }}>
        Reintentar
      </button>
    </div>
  )
  if (expenses === null) return <p role="status" className="text-sm text-muted-foreground">Cargando gastos…</p>
  if (expenses.length === 0) return <p role="status" className="text-sm text-muted-foreground">No hay gastos registrados en este rubro para este período.</p>

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {expenses.length === 1 ? 'Último gasto de este período' : `Últimos ${Math.min(expenses.length, 5)} gastos de este período`}
      </p>
      <ul className="divide-y divide-border/60">
        {expenses.slice(0, 5).map(expense => (
          <li key={expense.id}>
            <Link href={`/dashboard/transactions/${expense.id}/edit`} prefetch={false}
              className="flex min-h-11 items-center gap-2 rounded-md py-3 hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-ring">
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-medium">{expense.detail || 'Sin detalle'}</span>
                <time dateTime={expense.date} className="block text-xs text-muted-foreground">
                  {parseDateString(expense.date).toLocaleDateString('es-CR', { day: 'numeric', month: 'short', year: 'numeric' })}
                </time>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(expense.amount, currency, decimals)}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
      {expenses.length > 5 && (
        <Link href={`/dashboard/transactions?${new URLSearchParams({ budget: budgetId, category: categoryId, type: 'expense' })}`}
          prefetch={false}
          className="flex min-h-11 items-center gap-1 rounded-md text-sm font-medium text-brand-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
          Ver todos los gastos
          <ChevronRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      )}
    </div>
  )
}

export function EnvelopeExpenses({ budgetId, categoryId, categoryName, currency, decimals, summary, summaryAction, children, compact = false }: {
  budgetId: string; categoryId: string; categoryName: string; currency: string; decimals: number
  summary: ReactNode; summaryAction?: ReactNode; children?: ReactNode; compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <div className="space-y-2">
      <div className={compact ? 'budget-expense-heading' : undefined}>
      <button type="button" aria-expanded={open} aria-controls={panelId}
        aria-label={`${open ? 'Ocultar' : 'Ver'} gastos de ${categoryName}`}
        onClick={() => setOpen(value => !value)}
        className={`block w-full rounded-md text-left hover:bg-secondary/50 focus-visible:outline-2 focus-visible:outline-ring ${compact ? 'budget-expense-trigger' : ''}`}>
        {summary}
        <span className={compact ? 'sr-only' : 'mt-1 flex min-h-8 items-center gap-1 text-xs text-muted-foreground'}>
          <ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          {open ? 'Ocultar gastos' : 'Ver gastos'}
        </span>
      </button>
      {summaryAction}
      </div>
      {children}
      <div id={panelId} hidden={!open}>
        {open && <div className="border-t border-border/60 pt-3">
          <ExpenseList budgetId={budgetId} categoryId={categoryId} currency={currency} decimals={decimals} />
        </div>}
      </div>
    </div>
  )
}
