'use client'

import type { Row } from '@/types/database'

import { fetchBudgetTotals, type BudgetCategoryTotal } from '@/utils/budget-totals'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, ChevronDown, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { useEffect, useMemo, useState, useCallback } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { requireAuth } from '@/utils/auth-guard'
import { withTimeout, TimeoutError } from '@/utils/with-timeout'
import { DashboardSkeleton } from '@/components/skeletons'
import { useMyRole } from '@/hooks/use-my-role'
import { useTransactionsChanged } from '@/hooks/use-transactions-changed'
import { buildMonthlySeries, monthlyRangeStart } from '@/utils/monthly-chart'
import { PaceCard } from '@/components/pace-card'
import { ChartTooltip } from '@/components/chart-tooltip'
import { periodPace } from '@/utils/pace'
import { pickTightEnvelopes } from '@/utils/tight-envelopes'
import { daysFromToday, parseDateString, todayLocal } from '@/utils/date'
import { useCountUp } from '@/hooks/use-count-up'
import { EmptyState } from '@/components/empty-state'
import { BudgetPageHeader } from '@/components/budget-page-header'

type Category = {
  id: string
  name: string
  color: string
  icon: string | null
  type: string
  parent_id: string | null
}

type Envelope = {
  id: string
  category_id: string
  assigned_amount: number
  notes: string | null
  closed?: boolean
  closed_at?: string | null
}

const TREND_MONTHS = 6

export default function DashboardPage() {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)
  const [activeBudget, setActiveBudget] = useState<Row<'budgets'> | null>(null)
  const [budgets, setBudgets] = useState<Row<'budgets'>[]>([])
  const [transactions, setTransactions] = useState<BudgetCategoryTotal[]>([])
  const [topExpenses, setTopExpenses] = useState<{ id: string; amount: number; detail: string | null; date: string; categories: { name: string; icon: string | null; color: string | null } | null }[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [envelopes, setEnvelopes] = useState<Envelope[]>([])
  const { canEdit, groupName } = useMyRole()
  const [monthlyData, setMonthlyData] = useState<{ month: string; ingresos: number; gastos: number }[]>([])

  const loadData = useCallback((budgetId?: string) => requireAuth().then(async (user) => {
    if (!user) return

    try {
      await withTimeout((async () => {
        setLoadError(null)
        const supabase = createClient()

        const { data: groupId, error: groupError } = await supabase.rpc('ensure_user_group')

        if (groupError || !groupId) {
          setLoadError('No se pudo cargar tu grupo. Intenta recargar la página.')
          setLoading(false)
          return
        }

        const { data: groupData, error: settingsError } = await supabase
          .from('family_groups')
          .select('currency, decimals')
          .eq('id', groupId)
          .single()

        if (settingsError) throw settingsError
        if (groupData) {
          setCurrency(groupData.currency || 'USD')
          setDecimals(groupData.decimals ?? 2)
        }

        const { data: allBudgets, error: budgetsError } = await supabase
          .from('budgets')
          .select('*')
          .eq('group_id', groupId)
          .eq('archived', false)
          .order('start_date', { ascending: false })

        if (budgetsError) throw budgetsError
        setBudgets(allBudgets || [])

        const budget = budgetId
          ? allBudgets?.find(b => b.id === budgetId)
          : allBudgets?.[0]

        setActiveBudget(budget ?? null)

        if (budget) {
          const [txsResult, catsResult, envsResult, topResult] = await Promise.all([
            fetchBudgetTotals(groupId, budget.id),
            fetchAllRows((from, to) => supabase.from('categories').select('*').eq('group_id', groupId).order('id').range(from, to)),
            fetchAllRows((from, to) => supabase.from('budget_envelopes').select('*').eq('group_id', groupId).eq('budget_id', budget.id).order('id').range(from, to)),
            supabase.from('transactions').select('id, amount, detail, date, categories(name, icon, color)').eq('group_id', groupId).eq('budget_id', budget.id).eq('type', 'expense').order('amount', { ascending: false }).order('id').limit(5),
          ])
          if (topResult.error) throw topResult.error
          setTopExpenses(topResult.data as unknown as typeof topExpenses)
          setTransactions(txsResult.data || [])
          setCategories((catsResult.data || []).map(c => ({ ...c, color: c.color || '#888888' })))
          setEnvelopes(envsResult.data || [])
        } else {
          setTopExpenses([])
          setTransactions([])
          setCategories([])
          setEnvelopes([])
        }

        // Tendencia de los últimos 6 meses: Postgres devuelve un total por mes
        // en vez de todas las transacciones del período
        const reference = parseDateString(todayLocal())
        const { data: totals, error: totalsError } = await supabase.rpc('monthly_totals', {
          p_group_id: groupId,
          p_from: monthlyRangeStart(reference, TREND_MONTHS),
        })

        if (totalsError) throw totalsError
        setMonthlyData(buildMonthlySeries((totals || []).map(t => ({ month: t.month || '', income: t.income || 0, expense: t.expense || 0 })), reference, TREND_MONTHS))
      })())
    } catch (e) {
      setLoadError(e instanceof TimeoutError
        ? 'La conexión está tardando demasiado. Revisa tu internet e intenta de nuevo.'
        : 'Error de conexión. Verifica tu internet e intenta de nuevo.')
    } finally {
      setLoading(false)
    }

  }), [])

  useEffect(() => { loadData() }, [loadData])

  useTransactionsChanged(() => { loadData(activeBudget?.id) })

  function switchBudget(budgetId: string) {
    setLoading(true)
    loadData(budgetId)
  }


  // Memoized calculations — all hooks must run before early returns
  const { totalIncome, totalExpense, availableBalance, safeToSpend, remainingDays } = useMemo(() => {
    let income = 0
    let expense = 0

    transactions.forEach(t => {
      const amt = parseAmount(t.amount)
      if (t.type === 'income') income += amt
      if (t.type === 'expense') expense += amt
    })

    const balance = income - expense
    let safe = 0
    let days = 0

    if (activeBudget) {
      days = daysFromToday(activeBudget.end_date)
      if (days < 1) days = 1
      safe = Math.max(0, balance / days)
    }

    return { totalIncome: income, totalExpense: expense, availableBalance: balance, safeToSpend: safe, remainingDays: days }
  }, [transactions, activeBudget])

  // Envelope calculations
  const { totalAssigned, assignedSpent, unassigned, spentByCategory } = useMemo(() => {
    const assigned = envelopes.reduce((sum, e) => sum + parseAmount(e.assigned_amount), 0)

    const spent: Record<string, number> = {}
    transactions.forEach(t => {
      if (t.type === 'expense') {
        const catId = t.category_id
        spent[catId] = (spent[catId] || 0) + parseAmount(t.amount)
      }
    })

    // Sólo el gasto de categorías con sobre: comparar todo el gasto contra lo
    // asignado mezclaría lo que nunca se presupuestó.
    const assignedSpent = envelopes.reduce(
      (sum, e) => sum + (spent[e.category_id] || 0),
      0
    )

    return {
      totalAssigned: assigned,
      assignedSpent,
      unassigned: totalIncome - assigned,
      spentByCategory: spent,
    }
  }, [envelopes, transactions, totalIncome])

  // El encabezado arranca en cero y sube: da un segundo de contexto antes de
  // que el número quede quieto, y avisa que la cifra se acaba de recalcular.
  const safeToSpendShown = useCountUp(safeToSpend)
  const availableBalanceShown = useCountUp(availableBalance)
  const totalIncomeShown = useCountUp(totalIncome)
  const totalExpenseShown = useCountUp(totalExpense)

  const tightEnvelopes = useMemo(() => {
    const byId = new Map(categories.map(c => [c.id, c]))
    return pickTightEnvelopes(
      envelopes.map(e => {
        const category = byId.get(e.category_id)
        const assigned = parseAmount(e.assigned_amount)
        const spent = spentByCategory[e.category_id] || 0
        return {
          categoryId: e.category_id,
          name: category?.name || 'Sin categoría',
          icon: category?.icon ?? null,
          color: category?.color ?? null,
          assigned,
          spent,
          fraction: assigned > 0 ? spent / assigned : 0,
          closed: !!e.closed,
        }
      })
    )
  }, [envelopes, categories, spentByCategory])

  const pieData = useMemo(() => {
    const byCategory = transactions
      .filter(t => t.type === 'expense')
      .reduce((acc, t) => {
        const catName = t.categories?.name || 'Sin categoría'
        const color = t.categories?.color || '#888888'
        const amt = parseAmount(t.amount)
        if (!acc[catName]) {
          acc[catName] = { name: catName, value: 0, color }
        }
        acc[catName].value += amt
        return acc
      }, {} as Record<string, { name: string; value: number; color: string }>)

    return Object.values(byCategory) as { name: string; value: number; color: string }[]
  }, [transactions])

  const topCategories = useMemo(() => {
    const byCategory = transactions
      .filter(t => t.type === 'expense')
      .reduce((acc, t) => {
        const name = t.categories?.name || 'Sin categoría'
        const key = t.category_id || name
        if (!acc[key]) {
          acc[key] = {
            name,
            color: t.categories?.color || '#888888',
            icon: t.categories?.icon || null,
            total: 0,
            count: 0,
          }
        }
        acc[key].total += parseAmount(t.amount)
        acc[key].count += Number(t.count)
        return acc
      }, {} as Record<string, { name: string; color: string; icon: string | null; total: number; count: number }>)

    return (Object.values(byCategory) as { name: string; color: string; icon: string | null; total: number; count: number }[])
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
  }, [transactions])

  // Early returns — after all hooks
  if (loading) {
    return <DashboardSkeleton />
  }

  if (loadError) {
    return (
      <div className="summary-workspace flex flex-col items-center justify-center py-20 px-4 text-center">
        <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <AlertTriangle className="h-6 w-6 text-destructive" />
        </div>
        <p className="text-sm text-muted-foreground mb-4">{loadError}</p>
        <button onClick={() => { setLoading(true); loadData() }} className="text-sm font-medium text-brand-foreground underline underline-offset-4 transition-colors">
          Intentar de nuevo
        </button>
      </div>
    )
  }

  const daysToEnd = activeBudget ? daysFromToday(activeBudget.end_date) : 0
  const elapsedFraction = activeBudget ? periodPace(activeBudget.start_date, activeBudget.end_date)?.elapsedFraction : undefined
  const expenseRows = topExpenses.length === 0 ? <p className="summary-muted py-3 text-sm">Todavía no hay gastos en este período.</p> : (
    <ol className="summary-expenses">{topExpenses.map(transaction => <li key={transaction.id}>
      <div className="min-w-0"><p>{transaction.detail || transaction.categories?.name || 'Sin detalle'}</p><p className="summary-muted text-xs">{transaction.categories?.name || 'Sin categoría'}</p></div>
      <time dateTime={transaction.date} className="summary-muted">{parseDateString(transaction.date).toLocaleDateString('es-CR', { day: 'numeric', month: 'short' })}</time>
      <strong className="amount">{formatCurrency(parseAmount(transaction.amount), currency, decimals)}</strong>
    </li>)}</ol>
  )

  return (
    <div className="budget-workspace summary-workspace">
      {!activeBudget ? (
        <EmptyState art="presupuesto" className="py-16"
          title={canEdit ? 'Crea tu primer presupuesto' : 'Todavía no hay presupuestos'}
          description={canEdit ? 'Define un período y empieza a asignar tus ingresos a sobres.' : 'Cuando un editor del grupo cree un presupuesto, lo verás acá.'}
          action={canEdit && <Link href="/dashboard/budgets"><Button size="lg">Comenzar <ArrowRight className="h-4 w-4" /></Button></Link>} />
      ) : (
        <>
          <BudgetPageHeader title="Resumen" groupName={groupName} budget={activeBudget} budgets={budgets}
            onPeriodChange={switchBudget} actions={<Link href="/dashboard/budgets" className="summary-period-link">Gestionar períodos</Link>} />

          <div className="summary-overview">
            <section className="summary-balance" aria-labelledby="summary-balance-title">
              <h2 id="summary-balance-title" className="summary-muted">Saldo del período</h2>
              <p className={`summary-balance-value ${availableBalance < 0 ? 'summary-negative' : ''}`}>{formatCurrency(availableBalanceShown, currency, decimals)}</p>
              <dl className="summary-flow">
                <div><dt className="summary-muted">Ingresos</dt><dd className="amount">{formatCurrency(totalIncomeShown, currency, decimals)}</dd></div>
                <div><dt className="summary-muted">Gastos</dt><dd className="amount">{formatCurrency(totalExpenseShown, currency, decimals)}</dd></div>
              </dl>
            </section>
            <section className="summary-pace" aria-label="Ritmo y disponible por día">
              <PaceCard editorial startDate={activeBudget.start_date} endDate={activeBudget.end_date} spent={assignedSpent} assigned={totalAssigned} currency={currency} decimals={decimals} />
              <div className="summary-daily">
                <div><h2>Disponible por día</h2><p className="summary-daily-context">{daysToEnd < 0 ? 'Referencia del período finalizado' : daysToEnd === 0 ? 'Último día' : `${remainingDays} ${remainingDays === 1 ? 'día restante' : 'días restantes'}`}</p></div>
                <p className="summary-daily-value amount">{formatCurrency(safeToSpendShown, currency, decimals)}</p>
              </div>
            </section>
          </div>

          <div className="summary-ledger">
            <section aria-labelledby="envelopes-to-review">
              <div className="summary-ledger-heading">
                <h2 id="envelopes-to-review">Sobres para revisar</h2>
                {tightEnvelopes.length > 0 && <span className="summary-muted pr-5">Disponible</span>}
              </div>
              {envelopes.length === 0 ? (
                <div className="py-3"><p className="summary-muted text-sm">Todavía no repartiste este período en sobres.</p>
                  {canEdit && <Link href={`/dashboard/envelopes?budget=${activeBudget.id}`} className="budget-text-link">Asignar sobres <ArrowRight className="h-4 w-4" /></Link>}
                </div>
              ) : tightEnvelopes.length === 0 ? (
                <p className="summary-muted flex items-center gap-2 py-3 text-sm"><CheckCircle2 className="h-4 w-4 text-positive shrink-0" aria-hidden="true" />Todos tus sobres van holgados por ahora.</p>
              ) : (
                <div>
                  {tightEnvelopes.map(env => {
                    const available = env.assigned - env.spent
                    const percent = Math.round(env.fraction * 100)
                    const barPercent = Math.max(0, Math.min(env.fraction * 100, 100))
                    return (
                      <details key={env.categoryId} className="summary-envelope" data-over={available < 0}>
                        <summary><span className="summary-envelope-mark" aria-hidden="true" /><span>{env.name}</span>
                          <strong className="amount"><span className="sr-only">{available < 0 ? 'Sobregiro: ' : 'Disponible: '}</span>{formatCurrency(available, currency, decimals)}</strong>
                          <ChevronDown aria-hidden="true" className="h-4 w-4" />
                        </summary>
                        <p className="summary-muted">Gastaste <strong className="amount">{formatCurrency(env.spent, currency, decimals)}</strong> de <strong className="amount">{formatCurrency(env.assigned, currency, decimals)}</strong> asignados · {percent}% usado</p>
                        <span className="budget-meter-wrap" aria-hidden="true">
                          <span className="budget-meter"><span style={{ width: `${barPercent}%` }} /></span>
                          {elapsedFraction !== undefined && <span className="budget-meter-marker" style={{ left: `clamp(0px, ${elapsedFraction * 100}%, calc(100% - 2px))` }} />}
                        </span>
                      </details>
                    )
                  })}
                </div>
              )}
              <div className="summary-ledger-footer">
                {envelopes.length > 0 && <p className="summary-muted">{unassigned === 0 ? 'Todos tus ingresos están asignados.' : <><span className={`amount ${unassigned < 0 ? 'summary-negative' : ''}`}>{formatCurrency(Math.abs(unassigned), currency, decimals)}</span> {unassigned < 0 ? 'asignados por encima de tus ingresos.' : 'de tus ingresos todavía sin asignar.'}</>}</p>}
                <Link href={`/dashboard/envelopes?budget=${activeBudget.id}`} className="summary-text-link">Ver sobres <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" /></Link>
              </div>
            </section>

            <details className="summary-expense-disclosure">
              <summary className="summary-ledger-heading"><h2>Gastos más altos</h2><ChevronDown aria-hidden="true" className="h-4 w-4" /></summary>
              {expenseRows}
              <Link href={`/dashboard/transactions?budget=${activeBudget.id}&type=expense`} className="summary-text-link">Ver todos los gastos <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" /></Link>
            </details>
            <section className="summary-expense-desktop" aria-labelledby="largest-expenses">
              <div className="summary-ledger-heading"><h2 id="largest-expenses">Gastos más altos</h2><span className="summary-muted">Monto</span></div>
              {expenseRows}
              <Link href={`/dashboard/transactions?budget=${activeBudget.id}&type=expense`} className="summary-text-link">Ver todos los gastos <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" /></Link>
            </section>
          </div>

          <section className="budget-section" aria-labelledby="category-spending">
            <div className="budget-section-heading"><h2 id="category-spending">Categorías de mayor gasto</h2><span className="text-xs text-muted-foreground">Top 5</span></div>
            {topCategories.length === 0 ? <p className="text-sm text-muted-foreground">La distribución aparecerá al registrar gastos.</p> : (
              <ol className="budget-category-list">{topCategories.map((category, index) => {
                const percentage = totalExpense > 0 ? category.total / totalExpense * 100 : 0
                return <li key={`${category.name}-${index}`}>
                  <div className="flex items-center justify-between gap-2"><p className="min-w-0 break-words text-xs">{category.icon && <span className="mr-1" aria-hidden="true">{category.icon}</span>}{category.name}</p><span className="amount shrink-0 text-xs font-medium">{formatCurrency(category.total, currency, decimals)}</span></div>
                  <div className="budget-meter" role="progressbar" aria-label={`Porcentaje del gasto en ${category.name}`} aria-valuenow={Math.round(percentage)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percentage}%`, backgroundColor: category.color }} /></div>
                  <p className="mt-1 text-[11px] text-muted-foreground">{category.count} {category.count === 1 ? 'movimiento' : 'movimientos'} · {Math.round(percentage)}% del gasto</p>
                </li>
              })}</ol>
            )}
          </section>

          <details className="budget-trend">
            <summary>Distribución completa y tendencia mensual</summary>
            <div className="budget-lower-grid">
              {pieData.length > 0 && <section className="budget-section" aria-label="Distribución completa de gastos"><h2 className="text-sm font-medium">Distribución de gastos</h2><div className="budget-trend-chart"><ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}><PieChart><Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={85} paddingAngle={4} dataKey="value" nameKey="name">{pieData.map((entry, index) => <Cell key={index} fill={entry.color} stroke="var(--card)" strokeWidth={2} />)}</Pie><Tooltip content={<ChartTooltip format={value => formatCurrency(value, currency, decimals)} />} /><Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11 }} /></PieChart></ResponsiveContainer></div></section>}
              <section className="budget-section" aria-label="Tendencia de los últimos seis meses"><h2 className="text-sm font-medium">Últimos 6 meses</h2><div className="budget-trend-chart"><ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                <BarChart data={monthlyData} margin={{ top: 8, right: 5, left: -15, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} tickFormatter={value => value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)}M` : value >= 1_000 ? `${(value / 1_000).toFixed(0)}K` : value} />
                  <Tooltip cursor={{ fill: 'var(--foreground)', fillOpacity: .05 }} content={<ChartTooltip format={value => formatCurrency(value, currency, decimals)} colors={{ ingresos: 'var(--brand)', gastos: 'var(--muted-foreground)' }} />} />
                  <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 11 }} /><Bar dataKey="ingresos" name="Ingresos" fill="var(--brand)" radius={[4, 4, 0, 0]} /><Bar dataKey="gastos" name="Gastos" fill="var(--muted-foreground)" fillOpacity={.5} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer></div></section>
            </div>
          </details>
        </>
      )}
    </div>
  )
}
