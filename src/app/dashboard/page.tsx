'use client'

import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import Link from 'next/link'
import { Wallet, TrendingUp, TrendingDown, ArrowRight, Calendar, AlertTriangle, CheckCircle2, Trash2, ChevronDown, ChevronUp, Lock, Unlock } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { requireAuth } from '@/utils/auth-guard'
import { withTimeout, TimeoutError } from '@/utils/with-timeout'
import { upsertEnvelope, deleteEnvelope, setEnvelopeClosed } from '@/app/actions/envelopes'
import { useConfirm } from '@/components/confirm-dialog'
import { DashboardSkeleton } from '@/components/skeletons'
import { useMyRole } from '@/hooks/use-my-role'
import { useTransactionsChanged } from '@/hooks/use-transactions-changed'
import { buildMonthlySeries, monthlyRangeStart } from '@/utils/monthly-chart'
import { PaceCard } from '@/components/pace-card'
import { periodPace } from '@/utils/pace'
import { daysFromToday, parseDateString, todayLocal } from '@/utils/date'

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
  const [activeBudget, setActiveBudget] = useState<any>(null)
  const [budgets, setBudgets] = useState<any[]>([])
  const [transactions, setTransactions] = useState<any[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [envelopes, setEnvelopes] = useState<Envelope[]>([])
  const { canEdit } = useMyRole()
  const [editingAmounts, setEditingAmounts] = useState<Record<string, string>>({})
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [budgetSelectorOpen, setBudgetSelectorOpen] = useState(false)
  const [envelopesOpen, setEnvelopesOpen] = useState(false)
  const [monthlyData, setMonthlyData] = useState<{ month: string; ingresos: number; gastos: number }[]>([])
  const confirm = useConfirm()

  async function loadData(budgetId?: string) {
    try {
      setLoadError(null)
      await withTimeout((async () => {
      const user = await requireAuth()
      if (!user) return
      const supabase = createClient()

      const { data: groupId, error: groupError } = await supabase.rpc('ensure_user_group')

      if (groupError || !groupId) {
        setLoadError('No se pudo cargar tu grupo. Intenta recargar la página.')
        setLoading(false)
        return
      }

      const { data: groupData } = await supabase
        .from('family_groups')
        .select('currency, decimals')
        .eq('id', groupId)
        .single()

      if (groupData) {
        setCurrency(groupData.currency || 'USD')
        setDecimals(groupData.decimals ?? 2)
      }

      const { data: allBudgets } = await supabase
        .from('budgets')
        .select('*')
        .eq('group_id', groupId)
        .eq('archived', false)
        .order('start_date', { ascending: false })

      setBudgets(allBudgets || [])

      const budget = budgetId
        ? allBudgets?.find(b => b.id === budgetId)
        : allBudgets?.[0]

      setActiveBudget(budget ?? null)

      if (budget) {
        const [txsResult, catsResult, envsResult] = await Promise.all([
          supabase
            .from('transactions')
            .select('*, categories(name, color, type, icon)')
            .eq('budget_id', budget.id),
          supabase
            .from('categories')
            .select('*')
            .eq('group_id', groupId)
            .order('name'),
          supabase
            .from('budget_envelopes')
            .select('*')
            .eq('budget_id', budget.id),
        ])

        setTransactions(txsResult.data || [])
        setCategories(catsResult.data || [])
        setEnvelopes(envsResult.data || [])
      } else {
        setTransactions([])
        setCategories([])
        setEnvelopes([])
      }

      // Tendencia de los últimos 6 meses: Postgres devuelve un total por mes
      // en vez de todas las transacciones del período
      const reference = parseDateString(todayLocal())
      const { data: totals } = await supabase.rpc('monthly_totals', {
        p_group_id: groupId,
        p_from: monthlyRangeStart(reference, TREND_MONTHS),
      })

      setMonthlyData(buildMonthlySeries(totals || [], reference, TREND_MONTHS))
      })())
    } catch (e) {
      setLoadError(e instanceof TimeoutError
        ? 'La conexión está tardando demasiado. Revisa tu internet e intenta de nuevo.'
        : 'Error de conexión. Verifica tu internet e intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadData() }, [])

  useTransactionsChanged(() => { loadData(activeBudget?.id) })

  function switchBudget(budgetId: string) {
    setLoading(true)
    setBudgetSelectorOpen(false)
    loadData(budgetId)
  }

  async function handleSaveEnvelope(categoryId: string) {
    const amount = editingAmounts[categoryId]
    if (amount === undefined || amount === '' || !activeBudget) return

    setSavingId(categoryId)
    const formData = new FormData()
    formData.set('budgetId', activeBudget.id)
    formData.set('categoryId', categoryId)
    formData.set('assignedAmount', amount)
    formData.set('notes', editingNotes[categoryId] ?? '')

    const result = await upsertEnvelope(null, formData)
    if (result.success) {
      await loadData(activeBudget.id)
      setEditingAmounts(prev => { const n = { ...prev }; delete n[categoryId]; return n })
      setEditingNotes(prev => { const n = { ...prev }; delete n[categoryId]; return n })
    }
    setSavingId(null)
  }

  async function handleToggleClosed(envelopeId: string, closed: boolean) {
    if (!activeBudget) return
    // Optimistic
    const prevEnvelopes = envelopes
    setEnvelopes(prev => prev.map(e => e.id === envelopeId ? { ...e, closed } : e))
    const result = await setEnvelopeClosed(envelopeId, activeBudget.id, closed)
    if (result.error) setEnvelopes(prevEnvelopes)
  }

  async function handleDeleteEnvelope(envelopeId: string) {
    if (!activeBudget) return
    const ok = await confirm({
      title: '¿Eliminar este sobre?',
      description: 'El monto asignado se liberará.',
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return
    // Optimistic
    const prevEnvelopes = envelopes
    setEnvelopes(prev => prev.filter(e => e.id !== envelopeId))
    const result = await deleteEnvelope(envelopeId, activeBudget.id)
    if (result.error) setEnvelopes(prevEnvelopes)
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
  const { expenseSubcategories, expenseParents, envelopeMap, totalAssigned, assignedSpent, unassigned, spentByCategory } = useMemo(() => {
    const subs = categories.filter(c => c.type === 'expense' && c.parent_id !== null)
    const parents = categories.filter(c => c.type === 'expense' && c.parent_id === null)
    const envMap = new Map(envelopes.map(e => [e.category_id, e]))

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
      expenseSubcategories: subs,
      expenseParents: parents,
      envelopeMap: envMap,
      totalAssigned: assigned,
      assignedSpent,
      unassigned: totalIncome - assigned,
      spentByCategory: spent,
    }
  }, [categories, envelopes, transactions, totalIncome])

  function getSpent(categoryId: string) {
    return spentByCategory[categoryId] || 0
  }

  // Marca de "dónde deberías ir" en cada barra de sobre
  const paceFraction = activeBudget
    ? periodPace(activeBudget.start_date, activeBudget.end_date)?.elapsedFraction ?? null
    : null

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

  const topExpenses = useMemo(() => {
    return transactions
      .filter(t => t.type === 'expense')
      .sort((a, b) => parseAmount(b.amount) - parseAmount(a.amount))
      .slice(0, 5)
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
        acc[key].count += 1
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
        <button onClick={() => { setLoading(true); loadData() }} className="text-sm font-medium underline underline-offset-4 hover:text-foreground transition-colors">
          Intentar de nuevo
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Budget period selector */}
      {!activeBudget ? (
        <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
          <div className="h-16 w-16 rounded-2xl bg-foreground flex items-center justify-center mb-5">
            <Wallet className="h-8 w-8 text-background" />
          </div>
          <h1 className="text-2xl font-bold mb-2">
            {canEdit ? 'Crea tu primer presupuesto' : 'Todavía no hay presupuestos'}
          </h1>
          <p className="text-muted-foreground mb-6 max-w-sm">
            {canEdit
              ? 'Define un período y empieza a asignar cada peso a un sobre.'
              : 'Cuando un editor del grupo cree un presupuesto, lo verás acá.'}
          </p>
          {canEdit && (
            <Link href="/dashboard/budgets">
              <Button size="lg">
                Comenzar <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* Period header with switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative">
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
                      className={`w-full text-left px-4 py-3 hover:bg-secondary/80 transition-colors ${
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
                <h2 className="text-4xl sm:text-5xl font-bold tracking-tight tabular-nums">{formatCurrency(safeToSpend, currency, decimals)}</h2>
                <span className="text-zinc-500 text-sm font-medium">/ día</span>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
                <div>
                  <p className="text-[11px] text-zinc-500 uppercase tracking-wider mb-0.5">Balance</p>
                  <p className="text-base font-semibold tabular-nums">{formatCurrency(availableBalance, currency, decimals)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-emerald-400/80 uppercase tracking-wider mb-0.5">Ingresos</p>
                  <p className="text-base font-semibold tabular-nums">{formatCurrency(totalIncome, currency, decimals)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-red-400/80 uppercase tracking-wider mb-0.5">Gastos</p>
                  <p className="text-base font-semibold tabular-nums">{formatCurrency(totalExpense, currency, decimals)}</p>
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
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: any) => formatCurrency(value, currency, decimals)} />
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
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => {
                          if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
                          if (v >= 1_000) return `${(v / 1_000).toFixed(0)}K`
                          return v
                        }}
                      />
                      <Tooltip
                        formatter={(value: any) => formatCurrency(value, currency, decimals)}
                        contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                      />
                      <Legend
                        iconType="circle"
                        iconSize={8}
                        wrapperStyle={{ fontSize: '12px' }}
                      />
                      <Bar dataKey="ingresos" name="Ingresos" fill="#10b981" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="gastos" name="Gastos" fill="#ef4444" radius={[3, 3, 0, 0]} />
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
                      <span className="text-sm font-semibold tabular-nums text-right">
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
                        <span className="text-sm font-semibold tabular-nums text-right">
                          {formatCurrency(c.total, currency, decimals)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Envelopes Section — collapsible */}
          <div className="space-y-3">
            <button
              onClick={() => setEnvelopesOpen(!envelopesOpen)}
              className="flex items-center justify-between w-full"
            >
              <h3 className="text-base font-semibold tracking-tight flex items-center gap-2">
                Sobres
                {envelopesOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
              </h3>
              {envelopes.length > 0 && (
                <span className={`text-sm font-medium px-3 py-1 rounded-full ${
                  unassigned < 0 ? 'bg-red-100 text-red-700'
                  : unassigned === 0 ? 'bg-green-100 text-green-700'
                  : 'bg-amber-100 text-amber-700'
                }`}>
                  {unassigned === 0 ? 'Todo asignado' : `${formatCurrency(unassigned, currency, decimals)} sin asignar`}
                </span>
              )}
            </button>

            {envelopesOpen && <>
            {totalIncome === 0 && (
              <div className="flex items-center gap-2.5 p-3.5 bg-amber-50 border border-amber-200/60 text-amber-800 text-sm rounded-xl">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-500" />
                <span>
                  Registra un ingreso para empezar a asignar sobres.{' '}
                  {canEdit && <Link href="/dashboard/transactions/new" className="underline font-medium">Agregar ingreso</Link>}
                </span>
              </div>
            )}

            {expenseSubcategories.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center">
                  <Wallet className="w-10 h-10 mx-auto text-zinc-300 mb-2" />
                  <p className="text-sm text-zinc-500 mb-3">Crea subcategorías de gasto para asignar sobres.</p>
                  {canEdit && (
                    <Link href="/dashboard/categories">
                      <Button variant="outline" size="sm">Ir a categorías</Button>
                    </Link>
                  )}
                </CardContent>
              </Card>
            ) : (
              expenseParents.map(parent => {
                const children = expenseSubcategories.filter(c => c.parent_id === parent.id)
                if (children.length === 0) return null

                const parentAssigned = children.reduce((sum, c) => {
                  const env = envelopeMap.get(c.id)
                  if (!env) return sum
                  return sum + (parseAmount(env.assigned_amount))
                }, 0)
                const parentSpent = children.reduce((sum, c) => sum + getSpent(c.id), 0)

                return (
                  <Card key={parent.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: parent.color }} />
                          {parent.icon && <span>{parent.icon}</span>}
                          {parent.name}
                        </CardTitle>
                        <span className="text-xs text-muted-foreground">
                          {formatCurrency(parentSpent, currency, decimals)} / {formatCurrency(parentAssigned, currency, decimals)}
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {children.map(sub => {
                        const envelope = envelopeMap.get(sub.id)
                        const assigned = envelope ? parseAmount(envelope.assigned_amount) : 0
                        const spent = getSpent(sub.id)
                        const available = assigned - spent
                        const percentage = assigned > 0 ? Math.min((spent / assigned) * 100, 100) : 0
                        const isEditing = editingAmounts[sub.id] !== undefined
                        const isClosed = !!envelope?.closed
                        // Tolerancia para redondeo de decimales
                        const isMet = assigned > 0 && Math.abs(available) < 0.005
                        const isOver = available < -0.005
                        // Veredicto final cuando el sobre está cerrado: meta cumplida
                        // si el gasto se mantuvo dentro de lo asignado.
                        const goalMet = isClosed && available >= -0.005

                        let barColor = 'bg-green-500'
                        if (isClosed) barColor = goalMet ? 'bg-blue-500' : 'bg-red-500'
                        else if (isOver) barColor = 'bg-red-500'
                        else if (isMet) barColor = 'bg-blue-500'
                        else if (percentage >= 80) barColor = 'bg-amber-500'

                        const barPulse = !isClosed && (isMet || isOver)

                        return (
                          <div key={sub.id} className="border rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                {sub.icon && <span className="text-sm">{sub.icon}</span>}
                                <span className="text-sm font-medium">{sub.name}</span>
                                {isClosed && (
                                  <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground bg-secondary px-1.5 py-0.5 rounded-full">
                                    <Lock className="w-2.5 h-2.5" /> Cerrado
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                {isClosed ? (
                                  goalMet ? (
                                    <span className="flex items-center gap-1 text-sm font-semibold text-blue-600">
                                      <CheckCircle2 className="w-4 h-4" />
                                      Meta cumplida
                                    </span>
                                  ) : (
                                    <span className="flex items-center gap-1 text-sm font-semibold text-red-600">
                                      <AlertTriangle className="w-4 h-4" />
                                      Meta no cumplida
                                    </span>
                                  )
                                ) : envelope ? (
                                  isMet ? (
                                    <span className="flex items-center gap-1 text-sm font-semibold text-blue-600">
                                      <CheckCircle2 className="w-4 h-4" />
                                      Meta cumplida
                                    </span>
                                  ) : isOver ? (
                                    <span className="flex items-center gap-1 text-sm font-semibold text-red-600">
                                      <AlertTriangle className="w-4 h-4 animate-pulse" />
                                      {formatCurrency(available, currency, decimals)}
                                    </span>
                                  ) : (
                                    <>
                                      <span className="text-sm font-semibold text-foreground">
                                        {formatCurrency(available, currency, decimals)}
                                      </span>
                                      <span className="text-xs text-muted-foreground">disponible</span>
                                    </>
                                  )
                                ) : spent > 0 ? (
                                  <>
                                    <span className="text-sm font-semibold text-amber-600">
                                      {formatCurrency(spent, currency, decimals)}
                                    </span>
                                    <span className="text-xs text-muted-foreground">gastado</span>
                                  </>
                                ) : (
                                  <span className="text-xs text-muted-foreground">Sin sobre</span>
                                )}
                              </div>
                            </div>

                            {envelope && assigned > 0 && (
                              <div className="space-y-1">
                                <div className="relative">
                                  <div className={`h-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden ${(isMet || goalMet) ? 'ring-2 ring-blue-500/30' : ''} ${(isOver || (isClosed && !goalMet)) ? 'ring-2 ring-red-500/30' : ''}`}>
                                    <div
                                      className={`h-full rounded-full transition-all ${barColor} ${barPulse ? 'animate-pulse' : ''}`}
                                      style={{ width: `${Math.min(percentage, 100)}%` }}
                                    />
                                  </div>
                                  {/* Dónde debería ir el gasto según el día del período */}
                                  {paceFraction !== null && !isClosed && (
                                    <span
                                      className="absolute -top-1 -bottom-1 w-0.5 bg-foreground/50 rounded-full"
                                      style={{ left: `calc(${Math.min(paceFraction * 100, 100)}% - 1px)` }}
                                      title={`Ritmo del período: ${Math.round(paceFraction * 100)}%`}
                                    />
                                  )}
                                </div>
                                <div className="flex justify-between text-xs text-muted-foreground">
                                  <span>Gastado: {formatCurrency(spent, currency, decimals)}</span>
                                  <span>Asignado: {formatCurrency(assigned, currency, decimals)}</span>
                                </div>
                                {isClosed && goalMet && available > 0.005 && (
                                  <p className="flex items-center gap-1 text-xs font-medium text-blue-600">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Cumplida — ahorraste {formatCurrency(available, currency, decimals)}
                                  </p>
                                )}
                                {isOver && (
                                  <p className="flex items-center gap-1 text-xs font-medium text-red-600">
                                    <AlertTriangle className="w-3 h-3" />
                                    Sobregiro de {formatCurrency(Math.abs(available), currency, decimals)}
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Notes display */}
                            {!isEditing && envelope?.notes && (
                              <p className="text-xs text-muted-foreground whitespace-pre-line bg-secondary/50 rounded-md px-2.5 py-1.5">{envelope.notes}</p>
                            )}

                            {canEdit && (
                            <div className="space-y-2">
                              {isEditing ? (
                                <>
                                  <div className="flex items-center gap-2">
                                    <Input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={editingAmounts[sub.id]}
                                      onChange={e => setEditingAmounts(prev => ({ ...prev, [sub.id]: e.target.value }))}
                                      className="h-8 w-32 text-sm"
                                      placeholder="0.00"
                                      autoFocus
                                      onKeyDown={e => {
                                        if (e.key === 'Enter') { e.preventDefault(); handleSaveEnvelope(sub.id) }
                                        if (e.key === 'Escape') { setEditingAmounts(prev => { const n = { ...prev }; delete n[sub.id]; return n }); setEditingNotes(prev => { const n = { ...prev }; delete n[sub.id]; return n }) }
                                      }}
                                    />
                                    <Button
                                      size="sm"
                                      className="h-8"
                                      onClick={() => handleSaveEnvelope(sub.id)}
                                      disabled={savingId === sub.id}
                                    >
                                      {savingId === sub.id ? '...' : <CheckCircle2 className="w-4 h-4" />}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-8 text-xs"
                                      onClick={() => { setEditingAmounts(prev => { const n = { ...prev }; delete n[sub.id]; return n }); setEditingNotes(prev => { const n = { ...prev }; delete n[sub.id]; return n }) }}
                                    >
                                      Cancelar
                                    </Button>
                                  </div>
                                  <textarea
                                    value={editingNotes[sub.id] ?? ''}
                                    onChange={e => setEditingNotes(prev => ({ ...prev, [sub.id]: e.target.value }))}
                                    className="w-full text-xs rounded-md border border-input bg-transparent px-2.5 py-1.5 min-h-[52px] resize-none focus:border-ring focus:ring-3 focus:ring-ring/50 focus:outline-none"
                                    placeholder="Ej: Citas ₡15,000 + Medicinas ₡8,000"
                                  />
                                </>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    onClick={() => { setEditingAmounts(prev => ({ ...prev, [sub.id]: envelope ? String(assigned) : '' })); setEditingNotes(prev => ({ ...prev, [sub.id]: envelope?.notes || '' })) }}
                                  >
                                    {envelope ? 'Editar' : 'Asignar'}
                                  </Button>
                                  {!envelope && spent > 0 && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 text-xs"
                                      onClick={() => { setEditingAmounts(prev => ({ ...prev, [sub.id]: String(spent) })); setEditingNotes(prev => ({ ...prev, [sub.id]: '' })) }}
                                    >
                                      Asignar lo gastado
                                    </Button>
                                  )}
                                  {envelope && (
                                    isClosed ? (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 text-xs"
                                        onClick={() => handleToggleClosed(envelope.id, false)}
                                      >
                                        <Unlock className="w-3 h-3 mr-1" /> Reabrir
                                      </Button>
                                    ) : (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 text-xs"
                                        onClick={() => handleToggleClosed(envelope.id, true)}
                                      >
                                        <Lock className="w-3 h-3 mr-1" /> Terminar
                                      </Button>
                                    )
                                  )}
                                  {envelope && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                                      onClick={() => handleDeleteEnvelope(envelope.id)}
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>
                            )}
                          </div>
                        )
                      })}
                    </CardContent>
                  </Card>
                )
              })
            )}
            </>}
          </div>
        </>
      )}
    </div>
  )
}
