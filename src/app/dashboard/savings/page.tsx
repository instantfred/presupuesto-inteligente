'use client'

import { useState, useEffect, useActionState, useCallback } from 'react'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { createClient } from '@/utils/supabase/client'
import {
  createSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
  completeSavingsGoal,
  archiveSavingsGoal,
  addContribution,
  deleteContribution,
} from '@/app/actions/savings'
import { Target, Trophy, Archive, ChevronDown, ChevronUp } from 'lucide-react'
import { requireAuth } from '@/utils/auth-guard'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'

import { SavingsGoalForm } from './components/savings-goal-form'
import { SavingsProjection } from './components/savings-projection'
import { ActiveGoalCard } from './components/active-goal-card'
import { FinishedGoalCard } from './components/finished-goal-card'
import { daysFromToday } from '@/utils/date'
import { useMyRole } from '@/hooks/use-my-role'

type Goal = {
  id: string
  name: string
  target_amount: number
  mode: number
  frequency: string
  deadline: string | null
  periodic_capacity: number | null
  status: string
  created_at: string
}

type Contribution = {
  id: string
  goal_id: string
  amount: number
  date: string
  note: string | null
}

export default function SavingsPage() {
  const { canEdit } = useMyRole()


  const [mode, setMode] = useState<1 | 2>(1)
  const [targetAmount, setTargetAmount] = useState<number>(0)
  const [frequency, setFrequency] = useState<'monthly' | 'bi-weekly'>('monthly')
  const [deadline, setDeadline] = useState<string>('')
  const [periodicCapacity, setPeriodicCapacity] = useState<number>(0)

  const [goals, setGoals] = useState<Goal[]>([])
  const [contributions, setContributions] = useState<Contribution[]>([])
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)

  const [editingGoal, setEditingGoal] = useState<Goal | null>(null)
  const [contributingGoalId, setContributingGoalId] = useState<string | null>(null)
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const confirm = useConfirm()
  const { toast } = useToast()

  const loadData = useCallback(() => requireAuth().then(async (user) => {
    if (!user) return

    try {
      setLoadError(null)
      const supabase = createClient()
      const { data: groupId, error: groupError } = await supabase.rpc('ensure_user_group')
      if (groupError || !groupId) throw new Error('No se pudo cargar el presupuesto')

      const { data: groupData } = await supabase
        .from('family_groups')
        .select('currency, decimals')
        .eq('id', groupId)
        .single()

      if (groupData) {
        setCurrency(groupData.currency || 'USD')
        setDecimals(groupData.decimals ?? 2)
      }

      const [goalsResult, contribsResult] = await Promise.all([
        fetchAllRows((from, to) => supabase.from('savings_goals').select('*').eq('group_id', groupId).order('created_at', { ascending: false }).order('id').range(from, to)),
        fetchAllRows((from, to) => supabase.from('savings_contributions').select('*').eq('group_id', groupId).order('date', { ascending: false }).order('id').range(from, to)),
      ])

      setGoals((goalsResult.data || []).map(g => ({ ...g, frequency: g.frequency || 'monthly', created_at: g.created_at || '' })))
      setContributions(contribsResult.data || [])
    } catch {
      setLoadError('Error al cargar las metas de ahorro.')
    }

  }), [])

  const [createState, createAction, isCreating] = useActionState(async (previous: unknown, form: FormData) => {
    const result = await createSavingsGoal(previous, form)
    if (result.success) {  await loadData() }
    return result
  }, null)
  const [updateState, updateAction, isUpdating] = useActionState(async (previous: unknown, form: FormData) => {
    const result = await updateSavingsGoal(previous, form)
    if (result.success) { setEditingGoal(null); await loadData() }
    return result
  }, null)
  const [contribState, contribAction, isContributing] = useActionState(async (previous: unknown, form: FormData) => {
    const result = await addContribution(previous, form)
    if (result.success) { setContributingGoalId(null); await loadData() }
    return result
  }, null)

  useEffect(() => { loadData() }, [loadData])

  const daysPerPeriod = frequency === 'monthly' ? 30 : 15
  const diffDays = deadline ? daysFromToday(deadline) : 0
  const calculatedQuota = mode === 1 && targetAmount > 0 && diffDays > 0
    ? targetAmount / Math.max(1, diffDays / daysPerPeriod) : 0
  let calculatedDate = ''
  if (mode === 2 && targetAmount > 0 && periodicCapacity > 0) {
    const targetDate = new Date()
    targetDate.setDate(targetDate.getDate() + (targetAmount / periodicCapacity) * daysPerPeriod)
    calculatedDate = targetDate.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' })
  }

  async function handleDelete(goal: Goal) {
    const ok = await confirm({
      title: `¿Eliminar "${goal.name}"?`,
      description: 'Se eliminarán todos los aportes asociados. Esta acción no se puede deshacer.',
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return
    // Optimistic
    const prevGoals = goals
    const prevContribs = contributions
    setGoals(prev => prev.filter(g => g.id !== goal.id))
    setContributions(prev => prev.filter(c => c.goal_id !== goal.id))
    const result = await deleteSavingsGoal(goal.id)
    if (result.error) { setGoals(prevGoals); setContributions(prevContribs); toast(result.error, 'error') }
    else toast('Meta eliminada')
  }

  async function handleComplete(goal: Goal) {
    const ok = await confirm({
      title: `¿Completar "${goal.name}"?`,
      description: 'La meta se marcará como lograda. Luego podrás archivarla.',
      confirmLabel: 'Completar',
    })
    if (!ok) return
    // Optimistic
    const prevGoals = goals
    setGoals(prev => prev.map(g => g.id === goal.id ? { ...g, status: 'completed' } : g))
    const result = await completeSavingsGoal(goal.id)
    if (result.error) { setGoals(prevGoals); toast(result.error, 'error') }
    else toast('¡Meta completada! Llegaste al objetivo', 'celebrate')
  }

  async function handleArchive(goal: Goal) {
    // Optimistic
    const prevGoals = goals
    setGoals(prev => prev.map(g => g.id === goal.id ? { ...g, status: 'archived' } : g))
    const result = await archiveSavingsGoal(goal.id)
    if (result.error) { setGoals(prevGoals); toast(result.error, 'error') }
    else toast('Meta archivada')
  }

  async function handleDeleteContribution(id: string) {
    const ok = await confirm({
      title: '¿Eliminar este aporte?',
      description: 'El monto se descontará del progreso de la meta.',
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return
    // Optimistic
    const prevContribs = contributions
    setContributions(prev => prev.filter(c => c.id !== id))
    const result = await deleteContribution(id)
    if (result.error) { setContributions(prevContribs); toast(result.error, 'error') }
    else toast('Aporte eliminado')
  }

  const activeGoals = goals.filter(g => g.status === 'active')
  const completedGoals = goals.filter(g => g.status === 'completed')
  const archivedGoals = goals.filter(g => g.status === 'archived')

  const formState = editingGoal ? updateState : createState
  const formAction = editingGoal ? updateAction : createAction
  const formPending = editingGoal ? isUpdating : isCreating

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <Target className="h-6 w-6 text-destructive" />
        </div>
        <p className="text-sm text-muted-foreground mb-4">{loadError}</p>
        <button onClick={() => { setLoadError(null); loadData() }} className="text-sm font-medium underline underline-offset-4 hover:text-foreground transition-colors">
          Intentar de nuevo
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
        <Target className="w-6 h-6" /> Metas de Ahorro
      </h2>

      {canEdit && (
      <div className="grid md:grid-cols-2 gap-6">
        <SavingsGoalForm
          editingGoal={editingGoal}
          mode={mode}
          formAction={formAction}
          formPending={formPending}
          formState={formState}
          onModeChange={setMode}
          onCancelEdit={() => setEditingGoal(null)}
          onTargetAmountChange={setTargetAmount}
          onDeadlineChange={setDeadline}
          onPeriodicCapacityChange={setPeriodicCapacity}
          onFrequencyChange={setFrequency}
        />

        {!editingGoal && (
          <SavingsProjection
            mode={mode}
            targetAmount={targetAmount}
            calculatedQuota={calculatedQuota}
            calculatedDate={calculatedDate}
            periodicCapacity={periodicCapacity}
            frequency={frequency}
            currency={currency}
            decimals={decimals}
          />
        )}
      </div>
      )}

      {/* Active goals */}
      {activeGoals.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-semibold tracking-tight">Metas activas</h3>
          {activeGoals.map(goal => (
            <ActiveGoalCard
              key={goal.id}
              goal={goal}
              contributions={contributions}
              expandedGoalId={expandedGoalId}
              contributingGoalId={contributingGoalId}
              contribAction={contribAction}
              contribError={contribState?.error || null}
              isContributing={isContributing}
              onToggleExpand={setExpandedGoalId}
              onToggleContribForm={setContributingGoalId}
              onEdit={setEditingGoal}
              onDelete={handleDelete}
              onComplete={handleComplete}
              onDeleteContribution={handleDeleteContribution}
              currency={currency}
              decimals={decimals}
              canEdit={canEdit}
            />
          ))}
        </div>
      )}

      {/* Completed goals */}
      {completedGoals.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-semibold tracking-tight flex items-center gap-2">
            <Trophy className="w-4 h-4 text-positive" /> Metas completadas
          </h3>
          {completedGoals.map(goal => (
            <FinishedGoalCard
              key={goal.id}
              goal={goal}
              status="completed"
              contributions={contributions}
              expandedGoalId={expandedGoalId}
              onToggleExpand={setExpandedGoalId}
              onArchive={handleArchive}
              onDelete={handleDelete}
              currency={currency}
              decimals={decimals}
              canEdit={canEdit}
            />
          ))}
        </div>
      )}

      {/* Archived goals */}
      {archivedGoals.length > 0 && (
        <div className="space-y-3">
          <button
            onClick={() => setShowArchived(!showArchived)}
            className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
          >
            <Archive className="w-3.5 h-3.5" />
            {archivedGoals.length} meta{archivedGoals.length > 1 ? 's' : ''} archivada{archivedGoals.length > 1 ? 's' : ''}
            {showArchived ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {showArchived && archivedGoals.map(goal => (
            <FinishedGoalCard
              key={goal.id}
              goal={goal}
              status="archived"
              contributions={contributions}
              expandedGoalId={expandedGoalId}
              onToggleExpand={setExpandedGoalId}
              onArchive={handleArchive}
              onDelete={handleDelete}
              currency={currency}
              decimals={decimals}
              canEdit={canEdit}
            />
          ))}
        </div>
      )}

      {/* Empty state */}
      {goals.length === 0 && (
        <div className="text-center py-12">
          <Target className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground">{canEdit ? 'Crea tu primera meta de ahorro arriba.' : 'Este grupo no tiene metas de ahorro todavía.'}</p>
        </div>
      )}
    </div>
  )
}
