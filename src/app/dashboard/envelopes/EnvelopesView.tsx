'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import type { Row } from '@/types/database'
import { fetchBudgetTotals } from '@/utils/budget-totals'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { requireAuth } from '@/utils/auth-guard'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { upsertEnvelope, deleteEnvelope, setEnvelopeClosed, closeAllEnvelopes } from '@/app/actions/envelopes'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { withTimeout, TimeoutError } from '@/utils/with-timeout'
import { AlertTriangle, Wallet, Lock, FileText, ArrowUpRight } from 'lucide-react'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'
import { DashboardSkeleton } from '@/components/skeletons'
import { useMyRole } from '@/hooks/use-my-role'
import { PaceCard } from '@/components/pace-card'
import { BudgetEnvelopeRow } from '@/components/budget-envelope-row'
import { EnvelopeGroups } from '@/components/envelope-groups'
import { BudgetPageHeader } from '@/components/budget-page-header'
import { useTransactionsChanged } from '@/hooks/use-transactions-changed'
import { periodPace } from '@/utils/pace'
import { todayLocal } from '@/utils/date'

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

export function EnvelopesView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  // El período se lleva en la URL para poder compartir o marcar la vista
  const requestedBudgetId = searchParams.get('budget')

  const [loading, setLoading] = useState(true)
  const [budget, setBudget] = useState<Row<'budgets'> | null>(null)
  const [budgets, setBudgets] = useState<Row<'budgets'>[]>([])
  const [notFound, setNotFound] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [envelopes, setEnvelopes] = useState<Envelope[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)
  const { canEdit, groupName } = useMyRole()
  const [closingAll, setClosingAll] = useState(false)
  const [totalIncome, setTotalIncome] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const confirm = useConfirm()
  const { toast } = useToast()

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

        // Se traen también los archivados: la lista de períodos enlaza a los
        // archivados y esa URL tiene que seguir abriendo sus sobres.
        const { data: allBudgets } = await supabase
          .from('budgets')
          .select('*')
          .eq('group_id', groupId)
          .order('start_date', { ascending: false })

        const periods = allBudgets || []
        const active = periods.filter((b) => !b.archived)

        // Sin período en la URL: el vigente, y si no hay, el activo más reciente
        const today = todayLocal()
        const budgetData = requestedBudgetId
          ? periods.find((b) => b.id === requestedBudgetId) || null
          : active.find((b) => b.start_date <= today && b.end_date >= today) || active[0] || null

        // El selector ofrece los activos, más el actual si es archivado, para que
        // se vea dónde estás parado
        setBudgets(
          budgetData?.archived ? [budgetData, ...active] : active
        )
        setBudget(budgetData)
        setNotFound(!!requestedBudgetId && !budgetData)

        if (!budgetData) {
          setLoading(false)
          return
        }

        const budgetId = budgetData.id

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
      })())
    } catch (e) {
      setLoadError(e instanceof TimeoutError
        ? 'La conexión está tardando demasiado. Revisa tu internet e intenta de nuevo.'
        : 'Error al cargar el presupuesto.')
    } finally {
      setLoading(false)
    }

  }), [requestedBudgetId])

  useEffect(() => { loadData() }, [loadData])

  useTransactionsChanged(loadData)

  async function handleSaveEnvelope(categoryId: string, amount: string, notes: string): Promise<boolean> {
    if (!budget) return false
    const formData = new FormData()
    formData.set('budgetId', budget.id)
    formData.set('categoryId', categoryId)
    formData.set('assignedAmount', amount)
    formData.set('notes', notes)
    const result = await upsertEnvelope(null, formData)
    if (result.error) { toast(result.error, 'error'); return false }
    if (result.success) { await loadData(); toast('Asignación actualizada'); return true }
    return false
  }

  async function handleToggleClosed(envelopeId: string, closed: boolean, goalMet = false) {
    if (!budget) return
    // Optimistic
    const prevEnvelopes = envelopes
    setEnvelopes(prev => prev.map(e => e.id === envelopeId ? { ...e, closed } : e))
    const result = await setEnvelopeClosed(envelopeId, budget.id, closed)
    if (result.error) {
      setEnvelopes(prevEnvelopes)
      toast(result.error, 'error')
      return
    }
    // Terminar un sobre dentro de lo asignado es de las pocas buenas noticias
    // que da la app sola; hasta ahora pasaba en silencio.
    if (closed && goalMet) toast('¡Sobre cumplido! Cerraste dentro de lo asignado', 'celebrate')
  }

  async function handleDeleteEnvelope(envelopeId: string) {
    const ok = await confirm({
      title: '¿Eliminar este sobre?',
      description: 'El monto asignado se liberará.',
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok || !budget) return
    const result = await deleteEnvelope(envelopeId, budget.id)
    if (result.error) { toast(result.error, 'error'); return }
    await loadData()
    toast('Sobre eliminado')
  }

  async function handleCloseAll() {
    if (!budget || closingAll) return
    const ok = await confirm({ title: 'Cerrar sobres del período', description: 'Se fijará el resultado de todos los sobres abiertos de este período. Después podrás reabrirlos.', confirmLabel: 'Cerrar sobres' })
    if (!ok) return
    setClosingAll(true)
    try {
      const result = await closeAllEnvelopes(budget.id)
      if (result.error) { toast(result.error, 'error'); return }
      await loadData()
      toast('Sobres del período cerrados')
    } finally { setClosingAll(false) }
  }

  if (loading) {
    return <DashboardSkeleton envelopes />
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <p className="text-sm text-muted-foreground mb-4">{loadError}</p>
        <button onClick={() => { setLoading(true); loadData() }} className="text-sm font-medium text-brand-foreground underline underline-offset-4 transition-colors">
          Intentar de nuevo
        </button>
      </div>
    )
  }

  if (!budget) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <Wallet className="h-10 w-10 text-muted-foreground/40 mb-4" />
        <h2 className="text-xl font-bold mb-2">
          {notFound ? 'Ese período ya no existe' : 'No hay períodos activos'}
        </h2>
        <p className="text-sm text-muted-foreground max-w-sm mb-6">
          {notFound
            ? 'Puede que lo hayas eliminado. Elegí otro desde la lista de períodos.'
            : 'Los sobres se asignan dentro de un período. Creá uno para empezar a repartir tus ingresos.'}
        </p>
        <Link href="/dashboard/budgets">
          <Button variant="outline" size="sm">Gestionar períodos</Button>
        </Link>
      </div>
    )
  }

  const subcategories = categories.filter(c => c.parent_id !== null)

  const envelopeMap = new Map(envelopes.map(e => [e.category_id, e]))

  function getSpent(categoryId: string) {
    return transactions
      .filter(t => t.type === 'expense' && t.category_id === categoryId)
      .reduce((sum, t) => sum + (parseAmount(t.amount)), 0)
  }

  const totalAssigned = envelopes.reduce((sum, e) => {
    const amt = parseAmount(e.assigned_amount)
    return sum + amt
  }, 0)
  const unassigned = totalIncome - totalAssigned

  // Sin asignar manda el color y la etiqueta de la franja de resumen
  const unassignedTone = unassigned < 0
    ? { text: 'text-danger-foreground', badge: 'surface-danger', label: 'Sobreasignado' }
    : unassigned === 0
      ? { text: 'text-positive-foreground', badge: 'surface-positive', label: 'Cuadrado' }
      : { text: 'text-caution-foreground', badge: 'surface-caution', label: 'Por asignar' }

  const parentCategories = categories.filter(c => c.parent_id === null)

  // Sólo el gasto de categorías con sobre, igual que en el dashboard
  const assignedSpent = envelopes.reduce((sum, e) => sum + getSpent(e.category_id), 0)
  const paceFraction = periodPace(budget.start_date, budget.end_date)?.elapsedFraction ?? null

  return (
    <div className="budget-workspace editorial-workspace envelopes-workspace">
      <BudgetPageHeader title="Tus sobres" groupName={groupName} budget={budget} budgets={budgets}
        onPeriodChange={id => { setLoading(true); router.push(`/dashboard/envelopes?budget=${id}`) }}
        actions={<><Link href="/dashboard/budgets"><Button variant="outline" className="budget-secondary-action">Períodos</Button></Link><Link href={`/dashboard/budgets/${budget.id}/report`}><Button variant="outline" className="budget-secondary-action"><FileText aria-hidden="true" className="h-4 w-4" />Reporte</Button></Link></>} />
      {budget.archived && <p className="mb-4 inline-flex rounded-md bg-secondary px-2.5 py-1.5 text-xs text-muted-foreground">Período archivado</p>}

      <section className="budget-funding" aria-label="Asignación de ingresos">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="budget-caption">Sin asignar</h2><span className={`rounded-md px-2 py-1 text-[11px] font-medium ${unassignedTone.badge}`}>{unassignedTone.label}</span></div>
          <p className={`budget-funding-value amount mt-1 ${unassigned < 0 ? unassignedTone.text : ''}`}>{formatCurrency(unassigned, currency, decimals)}</p>
        </div>
        <dl className="budget-funding-stats"><div><dt>Ingresos</dt><dd className="amount">{formatCurrency(totalIncome, currency, decimals)}</dd></div><div><dt>Asignado a sobres</dt><dd className="amount">{formatCurrency(totalAssigned, currency, decimals)}</dd></div></dl>
        {totalIncome > 0 && <div className="envelopes-funding-meter" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(totalAssigned / totalIncome * 100, 100))}%` }} /></div>}
        <p className="budget-balance-note">{unassigned < 0 ? 'Asignaste más dinero del que ingresó en este período.' : 'Ingresos que todavía no tienen un sobre.'}</p>
      </section>

      <PaceCard compact startDate={budget.start_date} endDate={budget.end_date} spent={assignedSpent} assigned={totalAssigned} currency={currency} decimals={decimals} />

      {totalIncome === 0 && <div className="mt-4 flex items-start gap-2 rounded-xl border p-3 text-sm surface-caution"><AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /><p>No hay ingresos registrados en este período. {canEdit && <><Link href="/dashboard/transactions/new" className="font-medium underline underline-offset-4">Registra un ingreso</Link> para empezar a asignar sobres.</>}</p></div>}

      <section className="budget-section" aria-labelledby="budget-envelopes-title">
        <div className="budget-section-heading"><h2 id="budget-envelopes-title">Sobres del período</h2><span className="text-xs text-muted-foreground">{envelopes.length} {envelopes.length === 1 ? 'sobre' : 'sobres'} · {envelopes.filter(envelope => envelope.closed).length} cerrados</span></div>
        {subcategories.length === 0 ? (
          <Card><CardContent className="p-8 text-center"><Wallet className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" /><p className="mb-3 text-sm text-muted-foreground">No hay subcategorías de gasto para asignar sobres.</p>{canEdit && <Link href="/dashboard/categories"><Button variant="outline" className="budget-secondary-action">Crear subcategorías</Button></Link>}</CardContent></Card>
        ) : (
          <EnvelopeGroups currency={currency} decimals={decimals} groups={parentCategories.flatMap(parent => {
              const children = subcategories.filter(category => category.parent_id === parent.id)
              if (!children.length) return []
              const balances = children.map(category => ({ category, envelope: envelopeMap.get(category.id), spent: getSpent(category.id) }))
              return [{
                ...parent,
                envelopeCount: balances.filter(item => item.envelope).length,
                available: balances.reduce((sum, item) => sum + parseAmount(item.envelope?.assigned_amount ?? 0) - item.spent, 0),
                overdrawnCount: balances.filter(item => item.spent - parseAmount(item.envelope?.assigned_amount ?? 0) > 0.005).length,
                content: balances.map(({ category, envelope, spent }) => <BudgetEnvelopeRow key={`${budget.id}:${category.id}`} budgetId={budget.id} category={category}
                  envelope={envelope} spent={spent} paceFraction={paceFraction} currency={currency} decimals={decimals} canEdit={canEdit}
                  onSave={handleSaveEnvelope} onToggleClosed={handleToggleClosed} onDelete={handleDeleteEnvelope} />),
              }]
            })} />
        )}
        {envelopes.length > 0 && <div className="budget-envelope-footer">
          {canEdit && envelopes.some(envelope => !envelope.closed) && <Button variant="ghost" className="budget-secondary-action text-muted-foreground" disabled={closingAll} onClick={handleCloseAll}><Lock aria-hidden="true" className="h-3.5 w-3.5" />{closingAll ? 'Cerrando…' : 'Cerrar sobres del período'}</Button>}
          <Link href={`/dashboard/budgets/${budget.id}/report`} className="budget-text-link">Ver reporte <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" /></Link>
        </div>}
      </section>
    </div>
  )
}
