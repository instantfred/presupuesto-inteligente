'use client'

import { useState, useEffect, useCallback, useMemo, type CSSProperties } from 'react'
import { Target, Trophy, Archive, ChevronDown, Plus, ArrowUpRight, Sparkles } from 'lucide-react'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { createClient } from '@/utils/supabase/client'
import { createSavingsGoal, updateSavingsGoal, deleteSavingsGoal, completeSavingsGoal, archiveSavingsGoal, addContribution, deleteContribution } from '@/app/actions/savings'
import { requireAuth } from '@/utils/auth-guard'
import { withTimeout } from '@/utils/with-timeout'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { savingsProgress, type SavingsGoal, type SavingsContribution } from '@/utils/savings-progress'
import type { ActionResult } from '@/utils/action-result'
import { useMyRole } from '@/hooks/use-my-role'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'
import { Button } from '@/components/ui/button'
import { SavingsSkeleton } from '@/components/skeletons'
import { EmptyState } from '@/components/empty-state'
import { SavingsGoalForm } from './components/savings-goal-form'
import { ActiveGoalCard } from './components/active-goal-card'
import { FinishedGoalCard } from './components/finished-goal-card'

export default function SavingsPage() {
  const { canEdit, groupName } = useMyRole()
  const [goals, setGoals] = useState<SavingsGoal[]>([])
  const [contributions, setContributions] = useState<SavingsContribution[]>([])
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [showPlanner, setShowPlanner] = useState(false)
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null)
  const [contributingGoalId, setContributingGoalId] = useState<string | null>(null)
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const confirm = useConfirm()
  const { toast } = useToast()

  const loadData = useCallback(() => withTimeout(requireAuth().then(async user => {
    if (!user) return
    setLoadError(null)
    const supabase = createClient()
    const { data: groupId, error: groupError } = await supabase.rpc('ensure_user_group')
    if (groupError || !groupId) throw new Error('No se pudo cargar el grupo')
    const [group, goalsResult, contribsResult] = await Promise.all([
      supabase.from('family_groups').select('currency, decimals').eq('id', groupId).single(),
      fetchAllRows((from, to) => supabase.from('savings_goals').select('*').eq('group_id', groupId).order('created_at', { ascending: false }).order('id').range(from, to)),
      fetchAllRows((from, to) => supabase.from('savings_contributions').select('*').eq('group_id', groupId).order('date', { ascending: false }).order('id').range(from, to)),
    ])
    if (group.error) throw group.error
    setCurrency(group.data?.currency || 'USD'); setDecimals(group.data?.decimals ?? 2)
    setGoals(goalsResult.data.map(goal => ({ ...goal, frequency: goal.frequency || 'monthly', created_at: goal.created_at || '' })))
    setContributions(contribsResult.data)
  })).catch(() => setLoadError('No se pudieron cargar tus metas de ahorro. Intentá de nuevo.')).finally(() => setLoading(false)), [])

  useEffect(() => { void loadData() }, [loadData])
  useEffect(() => {
    if (showPlanner) document.getElementById('savings-name')?.focus()
  }, [showPlanner, editingGoal])
  useEffect(() => {
    if (contributingGoalId) document.getElementById(`contribution-amount-${contributingGoalId}`)?.focus()
  }, [contributingGoalId])

  const contributionsByGoal = useMemo(() => {
    const result = new Map<string, SavingsContribution[]>()
    for (const contribution of contributions) {
      const items = result.get(contribution.goal_id) || []
      items.push(contribution); result.set(contribution.goal_id, items)
    }
    return result
  }, [contributions])
  const activeGoals = goals.filter(goal => goal.status === 'active')
  const completedGoals = goals.filter(goal => goal.status === 'completed')
  const archivedGoals = goals.filter(goal => goal.status === 'archived')
  const snapshots = activeGoals.map(goal => ({ goal, ...savingsProgress(goal.target_amount,
    (contributionsByGoal.get(goal.id) || []).reduce((sum, item) => sum + parseAmount(item.amount), 0), decimals) }))
  const totalSaved = snapshots.reduce((sum, item) => sum + item.saved, 0)
  const totalRemaining = snapshots.reduce((sum, item) => sum + item.remaining, 0)
  const spotlight = [...snapshots].filter(item => !item.reached).sort((a, b) => b.percentage - a.percentage)[0] || snapshots[0]

  function openPlanner(goal: SavingsGoal | null = null) { setEditingGoal(goal); setShowPlanner(true) }
  function closePlanner() { setShowPlanner(false); setEditingGoal(null) }

  async function saveGoal(form: FormData): Promise<ActionResult> {
    setBusy(true)
    try {
      const result = await (editingGoal ? updateSavingsGoal(null, form) : createSavingsGoal(null, form))
      if (result.success) { toast(editingGoal ? 'Meta actualizada' : '¡Tu nueva meta ya tiene un plan!'); closePlanner(); await loadData() }
      return result
    } catch { return { error: 'No se pudo guardar la meta. Intentá de nuevo.' } }
    finally { setBusy(false) }
  }
  async function saveContribution(form: FormData): Promise<ActionResult> {
    setBusy(true)
    try {
      const result = await addContribution(null, form)
      if (result.success) { toast('¡Un aporte más hacia tu meta!', 'celebrate'); setContributingGoalId(null); await loadData() }
      return result
    } catch { return { error: 'No se pudo guardar el aporte. Intentá de nuevo.' } }
    finally { setBusy(false) }
  }
  async function mutate(action: () => Promise<ActionResult>, message: string, celebrate = false) {
    setBusy(true)
    try {
      const result = await action()
      if (result.error) { toast(result.error, 'error'); return false }
      toast(message, celebrate ? 'celebrate' : undefined); await loadData(); return true
    } catch { toast('No se pudo completar la acción. Intentá de nuevo.', 'error'); return false }
    finally { setBusy(false) }
  }
  async function handleDelete(goal: SavingsGoal) {
    if (await confirm({ title: `¿Eliminar "${goal.name}"?`, description: 'Se eliminarán todos los aportes asociados. Esta acción no se puede deshacer.', confirmLabel: 'Eliminar', variant: 'danger' })) {
      const deleted = await mutate(() => deleteSavingsGoal(goal.id), 'Meta eliminada')
      if (deleted && editingGoal?.id === goal.id) closePlanner()
    }
  }
  async function handleComplete(goal: SavingsGoal) {
    if (await confirm({ title: `¿Completar "${goal.name}"?`, description: 'La meta se marcará como lograda. Luego podrás archivarla.', confirmLabel: 'Completar' }))
      await mutate(() => completeSavingsGoal(goal.id), '¡Meta completada! Llegaste al objetivo', true)
  }
  async function handleDeleteContribution(id: string) {
    if (await confirm({ title: '¿Eliminar este aporte?', description: 'El monto se descontará del progreso de la meta.', confirmLabel: 'Eliminar', variant: 'danger' }))
      await mutate(() => deleteContribution(id), 'Aporte eliminado')
  }

  if (loading) return <SavingsSkeleton />
  if (loadError) return <div className="py-20 text-center"><Target className="mx-auto mb-4 size-8 text-muted-foreground" aria-hidden="true" />
    <p role="alert" className="mb-4 text-sm text-muted-foreground">{loadError}</p><Button variant="outline" onClick={() => { setLoading(true); void loadData() }}>Intentar de nuevo</Button></div>

  return <div className="budget-workspace savings-workspace">
    <header className="budget-page-header"><div><p className="budget-eyebrow">{groupName || 'Tu presupuesto'}</p><h1>Ahorros</h1><p className="budget-date-range mt-2">Tus planes merecen un lugar para crecer.</p></div>
      {canEdit && <Button className="budget-primary-action" disabled={busy} onClick={() => openPlanner()} aria-expanded={showPlanner} aria-controls="savings-planner"><Plus className="size-4" aria-hidden="true" /> Nueva meta</Button>}
    </header>
    <section className="savings-hero" aria-labelledby="savings-hero-title">
      <div className="savings-hero-main"><p className="budget-eyebrow"><Sparkles className="size-3.5" aria-hidden="true" /> Cada aporte cuenta</p><h2 id="savings-hero-title">{totalSaved > 0 ? 'Mirá todo lo que ya construiste.' : 'Los grandes planes empiezan con un paso.'}</h2>
        <p className="savings-total amount">{formatCurrency(totalSaved, currency, decimals)}</p><p className="budget-caption">Ahorrado en tus metas activas</p>
        <dl className="savings-hero-stats"><div><dt>En marcha</dt><dd>{activeGoals.length} meta{activeGoals.length !== 1 ? 's' : ''}</dd></div><div><dt>Completadas</dt><dd>{completedGoals.length}</dd></div><div><dt>Por alcanzar en metas activas</dt><dd className="amount">{formatCurrency(totalRemaining, currency, decimals)}</dd></div></dl>
      </div>
      <div className="savings-spotlight">{spotlight ? <>
        <div className="savings-spotlight-heading"><div className="savings-progress-ring" style={{ '--savings-progress': `${spotlight.percentage}%` } as CSSProperties} role="img" aria-label={`${spotlight.goal.name}: ${Math.floor(spotlight.percentage)}% ahorrado`}><span aria-hidden="true">{Math.floor(spotlight.percentage)}%</span></div>
          <div className="min-w-0"><p className="budget-eyebrow">{spotlight.reached ? 'Un logro para celebrar' : 'Tu siguiente hito'}</p><h3>{spotlight.goal.name}</h3></div></div>
        <p>{spotlight.reached ? 'Ya reuniste el objetivo de esta meta. Podés marcarla como lograda.' : <>Con <strong className="amount">{formatCurrency(spotlight.toNextMilestone, currency, decimals)}</strong> más alcanzás el <strong>{spotlight.nextMilestone}%</strong>. Paso a paso también se llega.</>}</p>
        {canEdit ? <Button variant="outline" className="budget-secondary-action" disabled={busy} onClick={() => spotlight.reached ? void handleComplete(spotlight.goal) : setContributingGoalId(spotlight.goal.id)}>
          {spotlight.reached ? 'Marcar como lograda' : 'Dar el siguiente paso'}<ArrowUpRight className="size-4" aria-hidden="true" /></Button> : <a className="budget-text-link" href={`#savings-goal-${spotlight.goal.id}`}>Ver meta <ArrowUpRight className="size-3.5" aria-hidden="true" /></a>}
      </> : <><Trophy className="savings-spotlight-trophy" aria-hidden="true" /><h3>{completedGoals.length ? 'Ya sabés lo que es llegar.' : '¿Qué te gustaría hacer posible?'}</h3><p>{completedGoals.length ? 'Tus metas completadas siguen acá. Cuando quieras, podés empezar un nuevo plan.' : 'Un fondo de tranquilidad, un viaje o ese proyecto pendiente. Elegí tu próximo propósito.'}</p>
        {canEdit && <Button variant="outline" className="budget-secondary-action" onClick={() => openPlanner()} disabled={busy}>Crear mi próxima meta <Plus className="size-4" aria-hidden="true" /></Button>}
      </>}</div>
    </section>

    {showPlanner && canEdit && <SavingsGoalForm key={editingGoal?.id || 'new'} editingGoal={editingGoal} onSave={saveGoal} onCancel={closePlanner} currency={currency} decimals={decimals} busy={busy} />}

    <section className="budget-section" aria-labelledby="active-savings-title"><div className="budget-section-heading"><h2 id="active-savings-title">Tus metas en marcha</h2><p className="budget-caption">{activeGoals.length} activa{activeGoals.length !== 1 ? 's' : ''}</p></div>
      {activeGoals.length ? <div className="savings-goals-grid">{activeGoals.map(goal => <div id={`savings-goal-${goal.id}`} key={goal.id} className="savings-goal-anchor"><ActiveGoalCard goal={goal} contributions={contributionsByGoal.get(goal.id) || []}
        expanded={expandedGoalId === goal.id} contributing={contributingGoalId === goal.id} onToggleExpand={() => setExpandedGoalId(expandedGoalId === goal.id ? null : goal.id)}
        onToggleContribForm={() => setContributingGoalId(contributingGoalId === goal.id ? null : goal.id)} onCancelContrib={() => setContributingGoalId(null)} onSaveContribution={saveContribution}
        onEdit={openPlanner} onDelete={handleDelete} onComplete={handleComplete} onDeleteContribution={handleDeleteContribution} currency={currency} decimals={decimals} canEdit={canEdit} busy={busy} /></div>)}</div>
        : <div className="savings-empty"><EmptyState art="presupuesto" title={goals.length ? 'Hay espacio para tu siguiente meta' : 'Tu primer logro empieza acá'} description={canEdit ? 'Elegí algo que te importe. Podés empezar con un monto pequeño y avanzar a tu ritmo.' : 'Cuando un editor del grupo cree una meta, podrás seguir su progreso acá.'}
          action={canEdit && <Button className="budget-primary-action" onClick={() => openPlanner()}>Crear una meta</Button>} /></div>}
    </section>

    {completedGoals.length > 0 && <section className="budget-section" aria-labelledby="completed-savings-title"><div className="budget-section-heading"><h2 id="completed-savings-title" className="flex items-center gap-2"><Trophy className="size-4 text-brand-foreground" aria-hidden="true" /> Lo que ya lograste</h2><p className="budget-caption">{completedGoals.length} completada{completedGoals.length !== 1 ? 's' : ''}</p></div>
      <div className="savings-finished-list">{completedGoals.map(goal => <FinishedGoalCard key={goal.id} goal={goal} status="completed" contributions={contributionsByGoal.get(goal.id) || []} expanded={expandedGoalId === goal.id} onToggleExpand={() => setExpandedGoalId(expandedGoalId === goal.id ? null : goal.id)} onArchive={goal => void mutate(() => archiveSavingsGoal(goal.id), 'Meta archivada')} onDelete={handleDelete} currency={currency} decimals={decimals} canEdit={canEdit} busy={busy} />)}</div>
    </section>}
    {archivedGoals.length > 0 && <section className="savings-archive" aria-label="Metas archivadas"><button type="button" className="savings-archive-toggle" onClick={() => setShowArchived(!showArchived)} aria-expanded={showArchived} aria-controls="archived-savings"><Archive className="size-4" aria-hidden="true" /> {archivedGoals.length} meta{archivedGoals.length !== 1 ? 's' : ''} archivada{archivedGoals.length !== 1 ? 's' : ''}<ChevronDown className={`ml-auto size-4 ${showArchived ? 'rotate-180' : ''}`} aria-hidden="true" /></button>
      {showArchived && <div id="archived-savings" className="savings-finished-list mt-3">{archivedGoals.map(goal => <FinishedGoalCard key={goal.id} goal={goal} status="archived" contributions={contributionsByGoal.get(goal.id) || []} expanded={expandedGoalId === goal.id} onToggleExpand={() => setExpandedGoalId(expandedGoalId === goal.id ? null : goal.id)} onArchive={() => {}} onDelete={handleDelete} currency={currency} decimals={decimals} canEdit={canEdit} busy={busy} />)}</div>}
    </section>}
  </div>
}
