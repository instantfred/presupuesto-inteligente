'use client'

import type { Row } from '@/types/database'

import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { fetchBudgetTotals } from '@/utils/budget-totals'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { requireAuth } from '@/utils/auth-guard'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { closeAllEnvelopes } from '@/app/actions/envelopes'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { withTimeout, TimeoutError } from '@/utils/with-timeout'
import { computePeriodStats } from '@/utils/budget-report'
import { ArrowLeft, Calendar, CheckCircle2, AlertTriangle, Lock, Printer, Target, PiggyBank, TrendingDown, ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'
import { PageSkeleton } from '@/components/skeletons'
import { useMyRole } from '@/hooks/use-my-role'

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

type Transaction = {
  category_id: string
  amount: number
  type: string
}

function DeltaBadge({ current, previous, higherIsBetter, format }: {
  current: number
  previous: number
  higherIsBetter: boolean
  format: (n: number) => string
}) {
  const diff = current - previous
  const isFlat = Math.abs(diff) < 0.005
  const good = higherIsBetter ? diff > 0 : diff < 0
  const color = isFlat ? 'text-muted-foreground' : good ? 'text-positive-foreground' : 'text-danger-foreground'
  const Icon = isFlat ? Minus : diff > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className={`flex items-center gap-0.5 text-xs font-medium ${color}`}>
      <Icon className="w-3 h-3" />
      {isFlat ? 'Sin cambio' : format(Math.abs(diff))}
    </span>
  )
}

export default function BudgetReportPage() {
  const { id: budgetId } = useParams<{ id: string }>()
  const [loading, setLoading] = useState(true)
  const [budget, setBudget] = useState<Row<'budgets'> | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [envelopes, setEnvelopes] = useState<Envelope[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)
  const [totalIncome, setTotalIncome] = useState(0)
  const [prevPeriod, setPrevPeriod] = useState<{ budget: Pick<Row<'budgets'>, 'id' | 'name' | 'start_date' | 'end_date'>; transactions: Transaction[]; envelopes: Envelope[] } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)
  const confirm = useConfirm()
  const { toast } = useToast()
  const { canEdit } = useMyRole()

  const loadData = useCallback(() => requireAuth().then(async (user) => {
    if (!user) return

    try {
      await withTimeout((async () => {
        const supabase = createClient()
        setLoadError(null)

        const { data: groupId } = await supabase.rpc('ensure_user_group')
        if (!groupId) { setLoading(false); return }

        const { data: groupData } = await supabase
          .from('family_groups')
          .select('currency, decimals')
          .eq('id', groupId)
          .single()

        if (groupData) {
          setCurrency(groupData.currency || 'USD')
          setDecimals(groupData.decimals ?? 2)
        }

        const { data: budgetData, error: budgetError } = await supabase
          .from('budgets')
          .select('*')
          .eq('id', budgetId)
          .eq('group_id', groupId)
          .single()

        if (budgetError) throw budgetError
        setBudget(budgetData)

        const { data: cats } = await fetchAllRows((from, to) => supabase.from('categories').select('*').eq('group_id', groupId).eq('type', 'expense').order('id').range(from, to))

        setCategories((cats || []).map(c => ({ ...c, color: c.color || '#888888' })))

        const { data: envs } = await fetchAllRows((from, to) => supabase.from('budget_envelopes').select('*').eq('group_id', groupId).eq('budget_id', budgetId).order('id').range(from, to))

        setEnvelopes(envs || [])

        const { data: txs } = await fetchBudgetTotals(groupId, budgetId)

        setTransactions(txs || [])

        const income = (txs || [])
          .filter(t => t.type === 'income')
          .reduce((sum, t) => sum + (parseAmount(t.amount)), 0)
        setTotalIncome(income)

        // Período anterior (el presupuesto cuyo inicio precede al actual)
        if (budgetData) {
          const { data: prevBudget } = await supabase
            .from('budgets')
            .select('id, name, start_date, end_date')
            .eq('group_id', groupId)
            .lt('start_date', budgetData.start_date)
            .order('start_date', { ascending: false })
            .limit(1)
            .maybeSingle()

          if (prevBudget) {
            const [prevTxs, prevEnvs] = await Promise.all([
              fetchBudgetTotals(groupId, prevBudget.id),
              fetchAllRows((from, to) => supabase.from('budget_envelopes').select('*').eq('group_id', groupId).eq('budget_id', prevBudget.id).order('id').range(from, to)),
            ])
            setPrevPeriod({ budget: prevBudget, transactions: prevTxs.data || [], envelopes: prevEnvs.data || [] })
          } else {
            setPrevPeriod(null)
          }
        }
      })())
    } catch (e) {
      setLoadError(e instanceof TimeoutError
        ? 'La conexión está tardando demasiado. Revisa tu internet e intenta de nuevo.'
        : 'Error al cargar el reporte.')
    } finally {
      setLoading(false)
    }

  }), [budgetId])

  useEffect(() => { loadData() }, [loadData])

  async function handleCloseAll() {
    const ok = await confirm({
      title: 'Cerrar todos los sobres',
      description: 'Se marcarán como terminados todos los sobres abiertos y se fijará su veredicto de meta. Podrás reabrirlos individualmente después.',
      confirmLabel: 'Cerrar sobres',
    })
    if (!ok) return
    setClosing(true)
    const result = await closeAllEnvelopes(budgetId)
    if (result.error) toast(result.error, 'error')
    else { toast('Sobres cerrados'); await loadData() }
    setClosing(false)
  }

  if (loading) {
    return <PageSkeleton />
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <p className="text-sm text-muted-foreground mb-4">{loadError}</p>
        <button onClick={() => { setLoading(true); loadData() }} className="text-sm font-medium underline underline-offset-4 hover:text-foreground transition-colors">
          Intentar de nuevo
        </button>
      </div>
    )
  }

  if (!budget) {
    return (
      <div className="space-y-4">
        <Link href="/dashboard/budgets" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> Volver a presupuestos
        </Link>
        <p className="text-center text-muted-foreground py-8">Presupuesto no encontrado.</p>
      </div>
    )
  }

  // ---- Cálculos del reporte ----
  const subcategories = categories.filter(c => c.parent_id !== null)
  const parentCategories = categories.filter(c => c.parent_id === null)
  const envelopeMap = new Map(envelopes.map(e => [e.category_id, e]))

  // Comparación con el período anterior
  const curStats = computePeriodStats(transactions, envelopes)
  const prevStats = prevPeriod ? computePeriodStats(prevPeriod.transactions, prevPeriod.envelopes) : null

  function getSpent(categoryId: string) {
    return transactions
      .filter(t => t.type === 'expense' && t.category_id === categoryId)
      .reduce((sum, t) => sum + (parseAmount(t.amount)), 0)
  }

  const totalExpense = transactions
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + parseAmount(t.amount), 0)
  const balance = totalIncome - totalExpense


  // Sobres con meta (monto asignado > 0)
  const goalEnvelopes = envelopes
    .map(e => {
      const assigned = parseAmount(e.assigned_amount)
      const spent = getSpent(e.category_id)
      return { env: e, assigned, spent, available: assigned - spent }
    })
    .filter(g => g.assigned > 0)

  const metCount = goalEnvelopes.filter(g => g.available >= -0.005).length
  const goalCount = goalEnvelopes.length
  const compliance = goalCount > 0 ? Math.round((metCount / goalCount) * 100) : 0
  const openCount = goalEnvelopes.filter(g => !g.env.closed).length

  const totalSaved = goalEnvelopes.reduce((sum, g) => sum + Math.max(0, g.available), 0)
  const totalOverspent = goalEnvelopes.reduce((sum, g) => sum + Math.max(0, -g.available), 0)

  // Gasto en categorías sin sobre asignado
  const unbudgetedSpent = subcategories
    .filter(sub => !envelopeMap.get(sub.id) || parseAmount(envelopeMap.get(sub.id)!.assigned_amount) === 0)
    .reduce((sum, sub) => sum + getSpent(sub.id), 0)

  // Top categorías de gasto
  const topCategories = (() => {
    const byCat: Record<string, { name: string; color: string; icon: string | null; total: number }> = {}
    transactions.filter(t => t.type === 'expense').forEach(t => {
      const cat = categories.find(c => c.id === t.category_id)
      const name = cat?.name || 'Sin categoría'
      const key = t.category_id || name
      if (!byCat[key]) byCat[key] = { name, color: cat?.color || '#888888', icon: cat?.icon || null, total: 0 }
      byCat[key].total += parseAmount(t.amount)
    })
    return Object.values(byCat).sort((a, b) => b.total - a.total).slice(0, 5)
  })()

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link href={`/dashboard/budgets/${budgetId}`} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> Volver al presupuesto
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4 mr-1" /> Imprimir
          </Button>
          {canEdit && openCount > 0 && (
            <Button size="sm" onClick={handleCloseAll} disabled={closing}>
              <Lock className="w-4 h-4 mr-1" /> {closing ? 'Cerrando...' : `Cerrar ${openCount} sobre${openCount === 1 ? '' : 's'}`}
            </Button>
          )}
        </div>
      </div>

      {/* Header */}
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground font-medium">Reporte de fin de período</p>
        <h1 className="text-3xl font-bold">{budget.name}</h1>
        <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
          <Calendar className="w-3.5 h-3.5" />
          {budget.start_date} a {budget.end_date}
          <span className="ml-2 text-xs uppercase bg-foreground text-background px-2 py-0.5 rounded">
            {budget.frequency === 'monthly' ? 'Mensual' : 'Quincenal'}
          </span>
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-xs text-muted-foreground font-medium">Ingresos</p>
            <p className="text-lg font-bold text-positive-foreground amount">{formatCurrency(totalIncome, currency, decimals)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <p className="text-xs text-muted-foreground font-medium">Gastos</p>
            <p className="text-lg font-bold text-danger-foreground amount">{formatCurrency(totalExpense, currency, decimals)}</p>
          </CardContent>
        </Card>
        <Card className={balance < 0 ? 'surface-danger' : 'surface-positive'}>
          <CardContent className="p-4 text-center">
            <p className="text-xs text-muted-foreground font-medium">Balance</p>
            <p className={`text-lg font-bold amount ${balance < 0 ? 'text-danger-foreground' : 'text-positive-foreground'}`}>
              {formatCurrency(balance, currency, decimals)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Cumplimiento de metas */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Target className="w-4 h-4" /> Cumplimiento de metas
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {goalCount === 0 ? (
            <p className="text-sm text-muted-foreground">No hay sobres con monto asignado en este período.</p>
          ) : (
            <>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-3xl font-bold amount">{metCount}<span className="text-lg text-muted-foreground font-medium"> / {goalCount}</span></p>
                  <p className="text-xs text-muted-foreground">metas cumplidas ({compliance}%)</p>
                </div>
                {openCount > 0 && (
                  <span className="text-xs text-caution-foreground flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> {openCount} sin cerrar (provisional)
                  </span>
                )}
              </div>
              <div className="h-2 bg-neutral-soft rounded-full overflow-hidden">
                <div className="h-full rounded-full bg-info transition-all" style={{ width: `${compliance}%` }} />
              </div>
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-lg surface-positive flex items-center justify-center flex-shrink-0">
                    <PiggyBank className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Ahorro en sobres</p>
                    <p className="text-sm font-bold text-positive-foreground amount">{formatCurrency(totalSaved, currency, decimals)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-lg surface-danger flex items-center justify-center flex-shrink-0">
                    <TrendingDown className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Sobregiro en sobres</p>
                    <p className="text-sm font-bold text-danger-foreground amount">{formatCurrency(totalOverspent, currency, decimals)}</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Comparación con el período anterior */}
      {prevStats && (
        <Card className="break-inside-avoid">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4" /> Comparación con el período anterior
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              vs. {prevPeriod!.budget.name} · {prevPeriod!.budget.start_date} a {prevPeriod!.budget.end_date}
            </p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Gastos</p>
                <p className="text-lg font-bold amount">{formatCurrency(curStats.totalExpense, currency, decimals)}</p>
                <DeltaBadge current={curStats.totalExpense} previous={prevStats.totalExpense} higherIsBetter={false} format={n => formatCurrency(n, currency, decimals)} />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Cumplimiento</p>
                <p className="text-lg font-bold tabular-nums">{curStats.compliance}%</p>
                <DeltaBadge current={curStats.compliance} previous={prevStats.compliance} higherIsBetter={true} format={n => `${n.toFixed(0)} pts`} />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Ahorro en sobres</p>
                <p className="text-lg font-bold amount">{formatCurrency(curStats.totalSaved, currency, decimals)}</p>
                <DeltaBadge current={curStats.totalSaved} previous={prevStats.totalSaved} higherIsBetter={true} format={n => formatCurrency(n, currency, decimals)} />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Sobregiro en sobres</p>
                <p className="text-lg font-bold amount">{formatCurrency(curStats.totalOverspent, currency, decimals)}</p>
                <DeltaBadge current={curStats.totalOverspent} previous={prevStats.totalOverspent} higherIsBetter={false} format={n => formatCurrency(n, currency, decimals)} />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Desglose por sobre */}
      {goalCount > 0 && parentCategories.map(parent => {
        const children = subcategories.filter(c => c.parent_id === parent.id)
        const rows = children
          .map(sub => {
            const env = envelopeMap.get(sub.id)
            const assigned = env ? parseAmount(env.assigned_amount) : 0
            const spent = getSpent(sub.id)
            return { sub, env, assigned, spent, available: assigned - spent }
          })
          .filter(r => r.assigned > 0)
        if (rows.length === 0) return null

        return (
          <Card key={parent.id} className="break-inside-avoid">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: parent.color }} />
                {parent.icon && <span>{parent.icon}</span>}
                {parent.name}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {rows.map(({ sub, env, assigned, spent, available }) => {
                  const met = available >= -0.005
                  return (
                    <div key={sub.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        {sub.icon && <span className="text-sm">{sub.icon}</span>}
                        <span className="text-sm font-medium truncate">{sub.name}</span>
                        {env?.closed && <Lock className="w-3 h-3 text-muted-foreground flex-shrink-0" />}
                      </div>
                      <div className="flex items-center gap-4 flex-shrink-0">
                        <span className="text-xs text-muted-foreground tabular-nums hidden sm:inline">
                          {formatCurrency(spent, currency, decimals)} / {formatCurrency(assigned, currency, decimals)}
                        </span>
                        {met ? (
                          <span className="flex items-center gap-1 text-xs font-semibold text-info-foreground w-28 justify-end tabular-nums">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {available > 0.005 ? `+${formatCurrency(available, currency, decimals)}` : 'Cumplida'}
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs font-semibold text-danger-foreground w-28 justify-end tabular-nums">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {formatCurrency(available, currency, decimals)}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        )
      })}

      {/* Gasto sin presupuesto */}
      {unbudgetedSpent > 0.005 && (
        <Card className="surface-caution break-inside-avoid">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              <span className="text-sm">Gasto en categorías sin sobre asignado</span>
            </div>
            <span className="text-sm font-bold amount">{formatCurrency(unbudgetedSpent, currency, decimals)}</span>
          </CardContent>
        </Card>
      )}

      {/* Top categorías */}
      {topCategories.length > 0 && (
        <Card className="break-inside-avoid">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Categorías de mayor gasto</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {topCategories.map((c, i) => {
                const pct = totalExpense > 0 ? (c.total / totalExpense) * 100 : 0
                return (
                  <div key={`${c.name}-${i}`} className="flex items-center gap-3 py-1">
                    <span className="text-xs font-bold text-muted-foreground w-5 text-right">{i + 1}</span>
                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{c.icon && <span className="mr-1">{c.icon}</span>}{c.name}</p>
                      <p className="text-xs text-muted-foreground">{pct.toFixed(0)}% del gasto</p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{formatCurrency(c.total, currency, decimals)}</span>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
