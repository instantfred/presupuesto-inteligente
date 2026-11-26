'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import type { Row } from '@/types/database'
import { fetchBudgetTotals } from '@/utils/budget-totals'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { requireAuth } from '@/utils/auth-guard'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { upsertEnvelope, deleteEnvelope, setEnvelopeClosed } from '@/app/actions/envelopes'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { withTimeout, TimeoutError } from '@/utils/with-timeout'
import { Calendar, Trash2, AlertTriangle, CheckCircle2, Wallet, Lock, Unlock, FileText, ChevronDown } from 'lucide-react'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'
import { PageSkeleton } from '@/components/skeletons'
import { useMyRole } from '@/hooks/use-my-role'
import { PaceCard } from '@/components/pace-card'
import { EnvelopeExpenses } from '@/components/envelope-expenses'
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
  const [periodOpen, setPeriodOpen] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [envelopes, setEnvelopes] = useState<Envelope[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)
  const { canEdit } = useMyRole()
  const [editingAmounts, setEditingAmounts] = useState<Record<string, string>>({})
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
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

  async function handleSaveEnvelope(categoryId: string) {
    const amount = editingAmounts[categoryId]
    if (amount === undefined || amount === '' || !budget) return

    setSavingId(categoryId)
    const formData = new FormData()
    formData.set('budgetId', budget.id)
    formData.set('categoryId', categoryId)
    formData.set('assignedAmount', amount)
    formData.set('notes', editingNotes[categoryId] ?? '')

    const result = await upsertEnvelope(null, formData)
    if (result.success) {
      await loadData()
      setEditingAmounts(prev => { const n = { ...prev }; delete n[categoryId]; return n })
      setEditingNotes(prev => { const n = { ...prev }; delete n[categoryId]; return n })
    }
    setSavingId(null)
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
    await deleteEnvelope(envelopeId, budget.id)
    await loadData()
  }

  if (loading) {
    return <PageSkeleton />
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="relative">
          <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground mb-0.5">Sobres</p>
          <button
            onClick={() => setPeriodOpen(!periodOpen)}
            className="flex items-center gap-2 group"
            disabled={budgets.length < 2}
          >
            <h2 className="text-2xl font-bold tracking-tight">{budget.name}</h2>
            {budgets.length > 1 && (
              <ChevronDown className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
            )}
          </button>
          <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-0.5">
            <Calendar className="w-3.5 h-3.5" />
            {budget.start_date} — {budget.end_date}
            <span className="text-xs font-medium bg-secondary px-2 py-0.5 rounded-full ml-1">
              {budget.frequency === 'monthly' ? 'Mensual' : 'Quincenal'}
            </span>
            {budget.archived && (
              <span className="text-xs font-medium bg-secondary text-muted-foreground px-2 py-0.5 rounded-full">
                Archivado
              </span>
            )}
          </p>

          {periodOpen && budgets.length > 1 && (
            <div className="absolute top-full left-0 mt-2 bg-card border rounded-xl shadow-xl z-20 w-72 overflow-hidden">
              {budgets.map(b => (
                <button
                  key={b.id}
                  onClick={() => {
                    setPeriodOpen(false)
                    router.push(`/dashboard/envelopes?budget=${b.id}`)
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-secondary/80 transition-colors ${
                    b.id === budget.id ? 'bg-secondary font-medium' : ''
                  }`}
                >
                  <span className="text-sm">{b.name}</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">{b.start_date} — {b.end_date}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 self-start shrink-0">
          <Link href={`/dashboard/budgets/${budget.id}/report`}>
            <Button variant="outline" size="sm">
              <FileText className="w-4 h-4 mr-1" /> Reporte
            </Button>
          </Link>
          <Link href="/dashboard/budgets">
            <Button variant="outline" size="sm">Períodos</Button>
          </Link>
        </div>
      </div>

      {periodOpen && (
        <div className="fixed inset-0 z-10" onClick={() => setPeriodOpen(false)} />
      )}

      {/*
        Resumen del período. Antes eran tres tarjetas con `p-4` dentro de un
        `Card` que ya trae `py-4`: el doble padding las volvía enormes y en el
        teléfono los montos peleaban por ~70px de ancho. Ahora es una sola
        franja —mismo idioma que PaceCard— con Sin Asignar como cifra
        protagonista y su estado en un chip; Ingresos y Asignado bajan a datos
        de apoyo, que es el peso que de verdad tienen.
      */}
      <div className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">Sin asignar</p>
          <div className="flex items-center gap-2.5 mt-1">
            <p className={`text-2xl font-bold amount leading-none ${unassignedTone.text}`}>
              {formatCurrency(unassigned, currency, decimals)}
            </p>
            <span className={`shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full border ${unassignedTone.badge}`}>
              {unassignedTone.label}
            </span>
          </div>
        </div>

        <div className="mt-3.5 pt-3.5 border-t border-border/60 grid grid-cols-2 gap-3 sm:mt-0 sm:flex sm:gap-6 sm:pt-0 sm:border-t-0 sm:text-right sm:shrink-0">
          <div>
            <p className="text-[11px] text-muted-foreground">Ingresos</p>
            <p className="text-sm font-semibold amount text-positive-foreground mt-0.5">{formatCurrency(totalIncome, currency, decimals)}</p>
          </div>
          <div className="border-l border-border/60 pl-3 sm:border-l-0 sm:pl-0">
            <p className="text-[11px] text-muted-foreground">Asignado</p>
            <p className="text-sm font-semibold amount mt-0.5">{formatCurrency(totalAssigned, currency, decimals)}</p>
          </div>
        </div>
      </div>

      <PaceCard
        startDate={budget.start_date}
        endDate={budget.end_date}
        spent={assignedSpent}
        assigned={totalAssigned}
        currency={currency}
        decimals={decimals}
      />

      {totalIncome === 0 && (
        <div className="flex items-center gap-2 p-3 border surface-caution text-sm rounded-lg">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>
            No hay ingresos registrados en este período.{' '}
            {canEdit && (
              <><Link href="/dashboard/transactions/new" className="text-brand-foreground underline underline-offset-4 font-medium">Registra un ingreso</Link> para empezar a asignar sobres.</>
            )}
          </span>
        </div>
      )}

      {/* Envelopes by parent category */}
      {subcategories.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <Wallet className="w-12 h-12 mx-auto text-muted-foreground/40 mb-3" />
            <p className="text-muted-foreground mb-2">No hay subcategorías de gasto para asignar sobres.</p>
            {canEdit && (
              <Link href="/dashboard/categories">
                <Button variant="outline" size="sm">Crear subcategorías</Button>
              </Link>
            )}
          </CardContent>
        </Card>
      ) : (
        parentCategories.map(parent => {
          const children = subcategories.filter(c => c.parent_id === parent.id)
          if (children.length === 0) return null

          return (
            <Card key={parent.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: parent.color }} />
                  {parent.icon && <span>{parent.icon}</span>}
                  {parent.name}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {children.map(sub => {
                  const envelope = envelopeMap.get(sub.id)
                  const assigned = envelope
                    ? (parseAmount(envelope.assigned_amount))
                    : 0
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

                  let barColor = 'bg-positive'
                  if (isClosed) barColor = goalMet ? 'bg-info' : 'bg-danger'
                  else if (isOver) barColor = 'bg-danger'
                  else if (isMet) barColor = 'bg-info'
                  else if (percentage >= 80) barColor = 'bg-caution'

                  const barPulse = !isClosed && (isMet || isOver)

                  return (
                    <div key={sub.id} className="border rounded-lg p-3 space-y-2">
                      <EnvelopeExpenses
                        key={`${budget.id}:${sub.id}`}
                        budgetId={budget.id}
                        categoryId={sub.id}
                        categoryName={sub.name}
                        currency={currency}
                        decimals={decimals}
                        summary={
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
                              {sub.icon && <span className="text-sm">{sub.icon}</span>}
                              <span className="text-sm font-medium">{sub.name}</span>
                              {isClosed && (
                                <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide surface-neutral px-1.5 py-0.5 rounded-full">
                                  <Lock className="w-2.5 h-2.5" /> Cerrado
                                </span>
                              )}
                            </span>
                            <span className="flex items-center gap-2">
                              {isClosed ? (
                                goalMet ? (
                                  <span className="flex items-center gap-1 text-sm font-semibold text-info-foreground">
                                    <CheckCircle2 className="w-4 h-4" />
                                    Meta cumplida
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 text-sm font-semibold text-danger-foreground tabular-nums">
                                    <AlertTriangle className="w-4 h-4" />
                                    Meta no cumplida
                                  </span>
                                )
                              ) : envelope ? (
                                isMet ? (
                                  <span className="flex items-center gap-1 text-sm font-semibold text-info-foreground">
                                    <CheckCircle2 className="w-4 h-4" />
                                    Meta cumplida
                                  </span>
                                ) : isOver ? (
                                  <span className="flex items-center gap-1 text-sm font-semibold text-danger-foreground tabular-nums">
                                    <AlertTriangle className="w-4 h-4 animate-pulse" />
                                    {formatCurrency(available, currency, decimals)}
                                  </span>
                                ) : (
                                  <>
                                    <span className="text-sm font-semibold text-foreground tabular-nums">
                                      {formatCurrency(available, currency, decimals)}
                                    </span>
                                    <span className="text-xs text-muted-foreground">disponible</span>
                                  </>
                                )
                              ) : spent > 0 ? (
                                <>
                                  <span className="text-sm font-semibold text-caution-foreground tabular-nums">
                                    {formatCurrency(spent, currency, decimals)}
                                  </span>
                                  <span className="text-xs text-muted-foreground">gastado</span>
                                </>
                              ) : (
                                <span className="text-xs text-muted-foreground">Sin sobre</span>
                              )}
                            </span>
                          </span>
                        }
                      >
                        {envelope && assigned > 0 && (
                          <div className="space-y-1">
                            <div className="relative">
                              <div className={`h-2 bg-neutral-soft rounded-full overflow-hidden ${(isMet || goalMet) ? 'ring-2 ring-info/30' : ''} ${(isOver || (isClosed && !goalMet)) ? 'ring-2 ring-danger/30' : ''}`}>
                                <div
                                  className={`h-full rounded-full transition-all ${barColor} ${barPulse ? 'animate-pulse' : ''}`}
                                  style={{ width: `${Math.min(percentage, 100)}%` }}
                                />
                              </div>
                              {/* Dónde debería ir el gasto según el día del período */}
                              {paceFraction !== null && !isClosed && (
                                <span
                                  aria-hidden="true"
                                  className="absolute -top-1 -bottom-1 w-0.5 bg-foreground/50 rounded-full"
                                  style={{ left: `calc(${Math.min(paceFraction * 100, 100)}% - 1px)` }}
                                />
                              )}
                            </div>
                            <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
                              <span>Gastado: {formatCurrency(spent, currency, decimals)}</span>
                              <span>Asignado: {formatCurrency(assigned, currency, decimals)}</span>
                            </div>
                            {isClosed && goalMet && available > 0.005 && (
                              <p className="flex items-center gap-1 text-xs font-medium text-info-foreground tabular-nums">
                                <CheckCircle2 className="w-3 h-3" />
                                Cumplida — ahorraste {formatCurrency(available, currency, decimals)}
                              </p>
                            )}
                            {isOver && (
                              <p className="flex items-center gap-1 text-xs font-medium text-danger-foreground tabular-nums">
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
                      </EnvelopeExpenses>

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
                                className="h-8"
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
                              className="h-8 text-xs"
                              onClick={() => { setEditingAmounts(prev => ({ ...prev, [sub.id]: envelope ? String(assigned) : '' })); setEditingNotes(prev => ({ ...prev, [sub.id]: envelope?.notes || '' })) }}
                            >
                              {envelope ? 'Editar monto' : 'Asignar sobre'}
                            </Button>
                            {!envelope && spent > 0 && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 text-xs"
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
                                  className="h-8 text-xs"
                                  onClick={() => handleToggleClosed(envelope.id, false)}
                                >
                                  <Unlock className="w-3 h-3 mr-1" /> Reabrir
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 text-xs"
                                  onClick={() => handleToggleClosed(envelope.id, true, available >= -0.005)}
                                >
                                  <Lock className="w-3 h-3 mr-1" /> Terminar
                                </Button>
                              )
                            )}
                            {envelope && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 text-danger-foreground hover:bg-danger-soft"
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
    </div>
  )
}
