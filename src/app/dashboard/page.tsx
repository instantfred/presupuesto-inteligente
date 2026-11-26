'use client'

import type { Row } from '@/types/database'

import { fetchBudgetTotals, type BudgetCategoryTotal } from '@/utils/budget-totals'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { Wallet, ArrowRight, Calendar, AlertTriangle, CheckCircle2, ChevronDown } from 'lucide-react'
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
  const [budgetSelectorOpen, setBudgetSelectorOpen] = useState(false)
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
    setBudgetSelectorOpen(false)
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

  // Marca de "dónde deberías ir" en cada barra de sobre
  const paceFraction = activeBudget
    ? periodPace(activeBudget.start_date, activeBudget.end_date)?.elapsedFraction ?? null
    : null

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
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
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

  return (
    <div className="space-y-6">
      {/* Budget period selector */}
      {!activeBudget ? (
        <EmptyState
          art="presupuesto"
          className="py-16"
          title={canEdit ? 'Crea tu primer presupuesto' : 'Todavía no hay presupuestos'}
          description={canEdit
            ? 'Define un período y empieza a asignar cada peso a un sobre.'
            : 'Cuando un editor del grupo cree un presupuesto, lo verás acá.'}
          action={canEdit && (
            <Link href="/dashboard/budgets">
              <Button size="lg">
                Comenzar <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            </Link>
          )}
        />
      ) : (
        <>
          {/* Period header with switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative">
              {/* Qué presupuesto se está mirando; el h1 de abajo es el período */}
              {groupName && (
                <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground mb-0.5">
                  {groupName}
                </p>
              )}
              <button
                onClick={() => setBudgetSelectorOpen(!budgetSelectorOpen)}
                className="flex items-center gap-2 group"
              >
                <h1 className="text-2xl font-bold tracking-tight">{activeBudget.name}</h1>
                {budgets.length > 1 && <ChevronDown className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />}
              </button>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-sm text-muted-foreground flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {activeBudget.start_date} — {activeBudget.end_date}
                </span>
                <span className="text-xs font-medium text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                  {remainingDays}d restantes
                </span>
              </div>

              {budgetSelectorOpen && budgets.length > 1 && (
                <div className="absolute top-full left-0 mt-2 bg-card border rounded-xl shadow-xl z-20 w-72 overflow-hidden">
                  {budgets.map(b => (
                    <button
                      key={b.id}
                      onClick={() => switchBudget(b.id)}
                      className={`w-full text-left px-4 py-3 hover:bg-secondary/80 pressable ${
                        b.id === activeBudget.id ? 'bg-secondary font-medium' : ''
                      }`}
                    >
                      <span className="text-sm">{b.name}</span>
                      <span className="block text-xs text-muted-foreground mt-0.5">{b.start_date} — {b.end_date}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Link href="/dashboard/budgets">
              <Button variant="outline" size="sm">Gestionar períodos</Button>
            </Link>
          </div>

          {/* Close dropdown on outside click */}
          {budgetSelectorOpen && (
            <div className="fixed inset-0 z-10" onClick={() => setBudgetSelectorOpen(false)} />
          )}

          {/* Safe-to-Spend Hero */}
          <div className="rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 text-white p-6 shadow-2xl shadow-zinc-900/20 overflow-hidden relative">
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/[0.03] rounded-full blur-2xl" />
            <div className="absolute bottom-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            <div className="relative">
              <p className="text-xs text-zinc-400 font-medium uppercase tracking-widest mb-1">Límite Diario Seguro</p>
              <div className="flex items-baseline gap-2">
                <h2 className="text-4xl sm:text-5xl font-bold amount">{formatCurrency(safeToSpendShown, currency, decimals)}</h2>
                <span className="text-zinc-500 text-sm font-medium">/ día</span>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
                <div>
                  <p className="text-[11px] text-zinc-500 uppercase tracking-wider mb-0.5">Balance</p>
                  <p className="text-base font-semibold amount">{formatCurrency(availableBalanceShown, currency, decimals)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-emerald-400/80 uppercase tracking-wider mb-0.5">Ingresos</p>
                  <p className="text-base font-semibold amount">{formatCurrency(totalIncomeShown, currency, decimals)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-red-400/80 uppercase tracking-wider mb-0.5">Gastos</p>
                  <p className="text-base font-semibold amount">{formatCurrency(totalExpenseShown, currency, decimals)}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Ritmo del período */}
          <PaceCard
            startDate={activeBudget.start_date}
            endDate={activeBudget.end_date}
            spent={assignedSpent}
            assigned={totalAssigned}
            currency={currency}
            decimals={decimals}
          />

          {/* Charts */}
          <div className="grid md:grid-cols-2 gap-6">
            {pieData.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Distribución de Gastos</CardTitle>
                  <CardDescription>Período actual</CardDescription>
                </CardHeader>
                <CardContent className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {pieData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.color}
                            stroke="var(--card)"
                            strokeWidth={2}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        content={<ChartTooltip format={(v) => formatCurrency(v, currency, decimals)} />}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}

            {monthlyData.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Tendencia Mensual</CardTitle>
                  <CardDescription>Últimos 6 meses</CardDescription>
                </CardHeader>
                <CardContent className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <BarChart data={monthlyData} margin={{ top: 5, right: 5, left: -15, bottom: 0 }}>
                      <defs>
                        <linearGradient id="barIngresos" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--brand)" stopOpacity={1} />
                          <stop offset="100%" stopColor="var(--brand)" stopOpacity={0.45} />
                        </linearGradient>
                        <linearGradient id="barGastos" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--danger)" stopOpacity={1} />
                          <stop offset="100%" stopColor="var(--danger)" stopOpacity={0.45} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--foreground)" strokeOpacity={0.1} vertical={false} />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => {
                          if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
                          if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`
                          return v
                        }}
                      />
                      <Tooltip
                        cursor={{ fill: 'var(--foreground)', fillOpacity: 0.05 }}
                        content={
                          <ChartTooltip
                            format={(v) => formatCurrency(v, currency, decimals)}
                            colors={{ ingresos: 'var(--brand)', gastos: 'var(--danger)' }}
                          />
                        }
                      />
                      <Legend
                        iconType="circle"
                        iconSize={8}
                        wrapperStyle={{ fontSize: '12px', color: 'var(--muted-foreground)' }}
                      />
                      <Bar dataKey="ingresos" name="Ingresos" fill="url(#barIngresos)" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="gastos" name="Gastos" fill="url(#barGastos)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Top expenses */}
          {topExpenses.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Gastos más grandes</CardTitle>
                <CardDescription>Top 5 del período actual</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {topExpenses.map((t, i) => (
                    <div key={t.id} className="flex items-center gap-3 py-1.5">
                      <span className="text-xs font-bold text-muted-foreground w-5 text-right">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{t.detail || t.categories?.name || 'Sin detalle'}</p>
                        <p className="text-xs text-muted-foreground">{t.categories?.name} · {t.date}</p>
                      </div>
                      <span className="text-sm font-semibold amount text-right">
                        {formatCurrency(parseAmount(t.amount), currency, decimals)}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Top categories */}
          {topCategories.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-lg">Categorías de mayor gasto</CardTitle>
                <CardDescription>Top 5 del período actual</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {topCategories.map((c, i) => {
                    const percentage = totalExpense > 0 ? (c.total / totalExpense) * 100 : 0
                    return (
                      <div key={`${c.name}-${i}`} className="flex items-center gap-3 py-1.5">
                        <span className="text-xs font-bold text-muted-foreground w-5 text-right">{i + 1}</span>
                        <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">
                            {c.icon && <span className="mr-1">{c.icon}</span>}
                            {c.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {c.count} {c.count === 1 ? 'movimiento' : 'movimientos'} · {percentage.toFixed(0)}% del gasto
                          </p>
                        </div>
                        <span className="text-sm font-semibold amount text-right">
                          {formatCurrency(c.total, currency, decimals)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Sobres — resumen; la asignación vive en /dashboard/envelopes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold tracking-tight">Sobres</h3>
              <div className="flex items-center gap-2">
                {envelopes.length > 0 && (
                  <span className={`text-xs font-medium px-2.5 py-1 rounded-full tabular-nums ${
                    unassigned < 0 ? 'surface-danger'
                    : unassigned === 0 ? 'surface-positive'
                    : 'surface-caution'
                  }`}>
                    {unassigned === 0 ? 'Todo asignado' : `${formatCurrency(unassigned, currency, decimals)} sin asignar`}
                  </span>
                )}
                <Link href={`/dashboard/envelopes?budget=${activeBudget.id}`}>
                  <Button variant="outline" size="sm">Ver sobres</Button>
                </Link>
              </div>
            </div>

            <Card>
              <CardContent className="p-4">
                {envelopes.length === 0 ? (
                  <div className="text-center py-4">
                    <Wallet className="w-8 h-8 mx-auto text-muted-foreground/30 mb-2" />
                    <p className="text-sm text-muted-foreground mb-3">Todavía no repartiste este período en sobres.</p>
                    {canEdit && (
                      <Link href={`/dashboard/envelopes?budget=${activeBudget.id}`}>
                        <Button variant="outline" size="sm">Asignar sobres</Button>
                      </Link>
                    )}
                  </div>
                ) : tightEnvelopes.length === 0 ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground py-1">
                    <CheckCircle2 className="w-4 h-4 text-positive shrink-0" />
                    Todos tus sobres van holgados por ahora.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">Los que más apuran</p>
                    {tightEnvelopes.map(env => {
                      const percentage = Math.min(env.fraction * 100, 100)
                      const over = env.spent > env.assigned
                      return (
                        <div key={env.categoryId} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="flex items-center gap-1.5 min-w-0">
                              {env.icon && <span>{env.icon}</span>}
                              <span className="truncate font-medium">{env.name}</span>
                            </span>
                            <span className={`text-xs tabular-nums shrink-0 ${over ? 'text-danger-foreground font-medium' : 'text-muted-foreground'}`}>
                              {formatCurrency(env.spent, currency, decimals)} / {formatCurrency(env.assigned, currency, decimals)}
                            </span>
                          </div>
                          <div className="relative">
                            <div className="h-1.5 bg-neutral-soft rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${over ? 'bg-danger' : percentage >= 80 ? 'bg-caution' : 'bg-positive'}`}
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                            {paceFraction !== null && (
                              <span
                                className="absolute -top-1 -bottom-1 w-0.5 bg-foreground/50 rounded-full"
                                style={{ left: `calc(${Math.min(paceFraction * 100, 100)}% - 1px)` }}
                                title={`Ritmo del período: ${Math.round(paceFraction * 100)}%`}
                              />
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
