'use client'

import { useState, useEffect, useActionState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  createSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
  completeSavingsGoal,
  archiveSavingsGoal,
  addContribution,
  deleteContribution,
} from '@/app/actions/savings'
import {
  Target,
  CalendarClock,
  TrendingUp,
  CheckCircle,
  Plus,
  Edit2,
  Trash2,
  X,
  Archive,
  Trophy,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { useConfirm } from '@/components/confirm-dialog'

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
  const [createState, createAction, isCreating] = useActionState(createSavingsGoal, null)
  const [updateState, updateAction, isUpdating] = useActionState(updateSavingsGoal, null)
  const [contribState, contribAction, isContributing] = useActionState(addContribution, null)

  const [mode, setMode] = useState<1 | 2>(1)
  const [targetAmount, setTargetAmount] = useState<number>(0)
  const [frequency, setFrequency] = useState<'monthly' | 'bi-weekly'>('monthly')
  const [deadline, setDeadline] = useState<string>('')
  const [periodicCapacity, setPeriodicCapacity] = useState<number>(0)
  const [calculatedQuota, setCalculatedQuota] = useState<number>(0)
  const [calculatedDate, setCalculatedDate] = useState<string>('')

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

  async function loadData() {
    try {
      setLoadError(null)
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data: groupId } = await supabase.rpc('ensure_user_group')
      if (!groupId) return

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
        supabase
          .from('savings_goals')
          .select('*')
          .eq('group_id', groupId)
          .order('created_at', { ascending: false }),
        supabase
          .from('savings_contributions')
          .select('*')
          .eq('group_id', groupId)
          .order('date', { ascending: false }),
      ])

      setGoals(goalsResult.data || [])
      setContributions(contribsResult.data || [])
    } catch {
      setLoadError('Error al cargar las metas de ahorro.')
    }
  }

  useEffect(() => { loadData() }, [])

  useEffect(() => {
    if (createState?.success) loadData()
  }, [createState])

  useEffect(() => {
    if (updateState?.success) {
      setEditingGoal(null)
      loadData()
    }
  }, [updateState])

  useEffect(() => {
    if (contribState?.success) {
      setContributingGoalId(null)
      loadData()
    }
  }, [contribState])

  const DAYS_PER_MONTH = 30
  const DAYS_PER_BIWEEK = 15

  function daysPerPeriod(freq: string) {
    return freq === 'monthly' ? DAYS_PER_MONTH : DAYS_PER_BIWEEK
  }

  useEffect(() => {
    if (mode === 1 && targetAmount > 0 && deadline) {
      const today = new Date()
      const targetDate = new Date(deadline)
      if (targetDate > today) {
        const diffDays = Math.ceil(Math.abs(targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
        let periods = diffDays / daysPerPeriod(frequency)
        if (periods < 1) periods = 1
        setCalculatedQuota(targetAmount / periods)
      } else {
        setCalculatedQuota(0)
      }
    } else if (mode === 2 && targetAmount > 0 && periodicCapacity > 0) {
      const periodsRequired = targetAmount / periodicCapacity
      const daysRequired = periodsRequired * daysPerPeriod(frequency)
      const targetDate = new Date()
      targetDate.setDate(targetDate.getDate() + daysRequired)
      setCalculatedDate(targetDate.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' }))
    }
  }, [mode, targetAmount, deadline, periodicCapacity, frequency])

  function getSaved(goalId: string) {
    return contributions
      .filter(c => c.goal_id === goalId)
      .reduce((sum, c) => sum + (parseAmount(c.amount)), 0)
  }

  function getGoalContributions(goalId: string) {
    return contributions.filter(c => c.goal_id === goalId)
  }

  async function handleDelete(goal: Goal) {
    const ok = await confirm({
      title: `¿Eliminar "${goal.name}"?`,
      description: 'Se eliminarán todos los aportes asociados. Esta acción no se puede deshacer.',
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return
    await deleteSavingsGoal(goal.id)
    await loadData()
  }

  async function handleComplete(goal: Goal) {
    const ok = await confirm({
      title: `¿Completar "${goal.name}"?`,
      description: 'La meta se marcará como lograda. Luego podrás archivarla.',
      confirmLabel: 'Completar',
    })
    if (!ok) return
    await completeSavingsGoal(goal.id)
    await loadData()
  }

  async function handleArchive(goal: Goal) {
    await archiveSavingsGoal(goal.id)
    await loadData()
  }

  async function handleDeleteContribution(id: string) {
    const ok = await confirm({
      title: '¿Eliminar este aporte?',
      description: 'El monto se descontará del progreso de la meta.',
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return
    await deleteContribution(id)
    await loadData()
  }

  const activeGoals = goals.filter(g => g.status === 'active')
  const completedGoals = goals.filter(g => g.status === 'completed')
  const archivedGoals = goals.filter(g => g.status === 'archived')

  function renderFinishedGoal(goal: Goal, status: 'completed' | 'archived') {
    const target = parseAmount(goal.target_amount)
    const saved = getSaved(goal.id)
    const percentage = target > 0 ? Math.min((saved / target) * 100, 100) : 0
    const goalContribs = getGoalContributions(goal.id)
    const isExpanded = expandedGoalId === goal.id
    const isArchived = status === 'archived'

    return (
      <Card key={goal.id} className={isArchived ? 'opacity-60' : 'bg-emerald-50/50 border-emerald-200/50'}>
        <CardContent className="p-4 space-y-3">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <h4 className="font-medium text-sm flex items-center gap-2">
                {isArchived
                  ? <Archive className="w-4 h-4 text-muted-foreground shrink-0" />
                  : <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                }
                {goal.name}
              </h4>
              <div className="text-xs text-muted-foreground mt-1 ml-6 space-y-0.5">
                <p>
                  Objetivo: {formatCurrency(target, currency, decimals)} —{' '}
                  {goal.frequency === 'monthly' ? 'Mensual' : 'Quincenal'}
                  {goal.deadline && ` — Fecha: ${goal.deadline}`}
                </p>
                <p>
                  Ahorrado: {formatCurrency(saved, currency, decimals)} ({percentage.toFixed(0)}%)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0 ml-2">
              {!isArchived && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() => handleArchive(goal)}
                >
                  <Archive className="w-3 h-3" /> Archivar
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                onClick={() => handleDelete(goal)}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="space-y-1 ml-6">
            <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${isArchived ? 'bg-zinc-400' : 'bg-emerald-500'}`}
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>

          {/* Contributions toggle */}
          {goalContribs.length > 0 && (
            <div className="ml-6">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs gap-1 -ml-2"
                onClick={() => setExpandedGoalId(isExpanded ? null : goal.id)}
              >
                {goalContribs.length} aporte{goalContribs.length > 1 ? 's' : ''}
                {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </Button>

              {isExpanded && (
                <div className="border-t pt-2 mt-1 space-y-1.5">
                  {goalContribs.map(c => (
                    <div key={c.id} className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground w-20">{c.date}</span>
                      <span className="font-medium tabular-nums">
                        {formatCurrency(parseAmount(c.amount), currency, decimals)}
                      </span>
                      {c.note && <span className="text-muted-foreground truncate max-w-[150px]">{c.note}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    )
  }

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

      <div className="grid md:grid-cols-2 gap-6">
        {/* Form */}
        <Card className={editingGoal ? 'border-primary/30' : ''}>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">
                {editingGoal ? 'Editar Meta' : 'Nueva Meta'}
              </CardTitle>
              {editingGoal && (
                <Button variant="ghost" size="sm" onClick={() => setEditingGoal(null)}>
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <form
              key={editingGoal ? editingGoal.id : 'new'}
              action={formAction}
              className="space-y-4"
            >
              {editingGoal && <input type="hidden" name="id" value={editingGoal.id} />}
              <input type="hidden" name="mode" value={editingGoal?.mode ?? mode} />

              {!editingGoal && (
                <div className="flex bg-secondary p-1 rounded-lg">
                  <button type="button" onClick={() => setMode(1)}
                    className={`flex-1 py-2 text-xs font-medium rounded-md transition-all ${mode === 1 ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}>
                    Calcular Cuota
                  </button>
                  <button type="button" onClick={() => setMode(2)}
                    className={`flex-1 py-2 text-xs font-medium rounded-md transition-all ${mode === 2 ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}>
                    Calcular Tiempo
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="name">Nombre de la meta</Label>
                <Input id="name" name="name" required placeholder="Ej: Vacaciones" defaultValue={editingGoal?.name || ''} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="targetAmount">Monto objetivo</Label>
                  <Input
                    id="targetAmount" name="targetAmount" type="number" min="1" required
                    placeholder="50000"
                    defaultValue={editingGoal?.target_amount || ''}
                    onChange={(e) => setTargetAmount(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="frequency">Frecuencia</Label>
                  <select
                    id="frequency" name="frequency" required
                    defaultValue={editingGoal?.frequency || 'monthly'}
                    onChange={(e) => setFrequency(e.target.value as 'monthly' | 'bi-weekly')}
                  >
                    <option value="monthly">Mensual</option>
                    <option value="bi-weekly">Quincenal</option>
                  </select>
                </div>
              </div>

              {(editingGoal ? editingGoal.mode === 1 : mode === 1) ? (
                <div className="space-y-2 p-3 bg-secondary/50 rounded-xl">
                  <Label htmlFor="deadline" className="flex items-center gap-1.5 text-xs">
                    <CalendarClock className="w-3.5 h-3.5" /> Fecha límite
                  </Label>
                  <Input
                    id="deadline" name="deadline" type="date"
                    required={editingGoal ? editingGoal.mode === 1 : mode === 1}
                    defaultValue={editingGoal?.deadline || ''}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </div>
              ) : (
                <div className="space-y-2 p-3 bg-secondary/50 rounded-xl">
                  <Label htmlFor="periodicCapacity" className="flex items-center gap-1.5 text-xs">
                    <TrendingUp className="w-3.5 h-3.5" /> Capacidad de ahorro por período
                  </Label>
                  <Input
                    id="periodicCapacity" name="periodicCapacity" type="number" min="1"
                    required={editingGoal ? editingGoal.mode === 2 : mode === 2}
                    placeholder="Ej: 2000"
                    defaultValue={editingGoal?.periodic_capacity || ''}
                    onChange={(e) => setPeriodicCapacity(Number(e.target.value))}
                  />
                </div>
              )}

              {formState?.error && (
                <p className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{formState.error}</p>
              )}
              {formState?.success && typeof formState.success === 'string' && (
                <p className="text-sm text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" /> {formState.success}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={formPending}>
                {formPending ? 'Guardando...' : editingGoal ? 'Guardar Cambios' : 'Crear Meta'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Live projection — only when creating */}
        {!editingGoal && targetAmount > 0 && (
          <div className="rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 text-white p-6 shadow-2xl shadow-zinc-900/20 overflow-hidden relative h-fit">
            <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/[0.03] rounded-full blur-2xl" />
            <p className="text-xs text-zinc-400 uppercase tracking-widest mb-4">Proyección</p>
            {mode === 1 ? (
              <div className="space-y-3">
                <p className="text-sm text-zinc-400">
                  Para alcanzar {formatCurrency(targetAmount, currency, decimals)} deberás ahorrar:
                </p>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-bold tracking-tight tabular-nums text-emerald-400">
                    {formatCurrency(calculatedQuota, currency, decimals)}
                  </span>
                  <span className="text-zinc-500 text-sm">/ {frequency === 'monthly' ? 'mes' : 'quincena'}</span>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-zinc-400">
                  Ahorrando {formatCurrency(periodicCapacity, currency, decimals)} cada {frequency === 'monthly' ? 'mes' : 'quincena'}, alcanzarás tu meta:
                </p>
                <div className="text-3xl font-bold tracking-tight text-amber-400">
                  {calculatedDate || '...'}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active goals */}
      {activeGoals.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-semibold tracking-tight">Metas activas</h3>
          {activeGoals.map(goal => {
            const target = parseAmount(goal.target_amount)
            const saved = getSaved(goal.id)
            const percentage = target > 0 ? Math.min((saved / target) * 100, 100) : 0
            const remaining = target - saved
            const isExpanded = expandedGoalId === goal.id
            const goalContribs = getGoalContributions(goal.id)
            const isContribForm = contributingGoalId === goal.id

            let barColor = 'bg-emerald-500'
            if (percentage >= 100) barColor = 'bg-emerald-500'
            else if (percentage >= 60) barColor = 'bg-blue-500'
            else barColor = 'bg-zinc-400'

            return (
              <Card key={goal.id}>
                <CardContent className="p-4 space-y-3">
                  {/* Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium text-sm truncate">{goal.name}</h4>
                        <span className="text-[10px] font-medium text-muted-foreground bg-secondary px-1.5 py-0.5 rounded shrink-0">
                          {goal.frequency === 'monthly' ? 'Mensual' : 'Quincenal'}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Objetivo: {formatCurrency(target, currency, decimals)}
                        {goal.deadline && ` — Fecha: ${goal.deadline}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 ml-2">
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setEditingGoal(goal)}>
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={() => handleDelete(goal)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="space-y-1.5">
                    <div className="h-2 bg-secondary rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">
                        {formatCurrency(saved, currency, decimals)} ahorrado
                      </span>
                      <span className="font-medium tabular-nums">
                        {percentage.toFixed(0)}%
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      onClick={() => setContributingGoalId(isContribForm ? null : goal.id)}
                    >
                      <Plus className="w-3 h-3" />
                      Agregar aporte
                    </Button>
                    {percentage >= 100 && (
                      <Button
                        size="sm"
                        className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => handleComplete(goal)}
                      >
                        <Trophy className="w-3 h-3" />
                        Completar
                      </Button>
                    )}
                    {goalContribs.length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs gap-1 ml-auto"
                        onClick={() => setExpandedGoalId(isExpanded ? null : goal.id)}
                      >
                        {goalContribs.length} aporte{goalContribs.length > 1 ? 's' : ''}
                        {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      </Button>
                    )}
                  </div>

                  {/* Contribution form */}
                  {isContribForm && (
                    <form action={contribAction} className="flex items-end gap-2 pt-2 border-t">
                      <input type="hidden" name="goalId" value={goal.id} />
                      <div className="flex-1 space-y-1">
                        <Label className="text-xs">Monto</Label>
                        <Input type="number" name="amount" min="0.01" step="0.01" required placeholder="0.00" className="h-8" />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Fecha</Label>
                        <Input type="date" name="date" defaultValue={new Date().toISOString().split('T')[0]} className="h-8" />
                      </div>
                      <div className="flex-1 space-y-1">
                        <Label className="text-xs">Nota</Label>
                        <Input name="note" placeholder="Opcional" className="h-8" />
                      </div>
                      <Button size="sm" type="submit" className="h-8" disabled={isContributing}>
                        {isContributing ? '...' : <CheckCircle className="w-4 h-4" />}
                      </Button>
                      <Button size="sm" variant="ghost" className="h-8" onClick={() => setContributingGoalId(null)} type="button">
                        <X className="w-4 h-4" />
                      </Button>
                    </form>
                  )}
                  {contribState?.error && isContribForm && (
                    <p className="text-xs text-destructive">{contribState.error}</p>
                  )}

                  {/* Contributions list */}
                  {isExpanded && goalContribs.length > 0 && (
                    <div className="border-t pt-2 space-y-1.5">
                      {goalContribs.map(c => (
                        <div key={c.id} className="flex items-center justify-between text-xs group">
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground w-20">{c.date}</span>
                            <span className="font-medium tabular-nums">{formatCurrency(parseAmount(c.amount), currency, decimals)}</span>
                            {c.note && <span className="text-muted-foreground truncate max-w-[120px]">{c.note}</span>}
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive"
                            onClick={() => handleDeleteContribution(c.id)}
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Completed goals */}
      {completedGoals.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-semibold tracking-tight flex items-center gap-2">
            <Trophy className="w-4 h-4 text-emerald-600" /> Metas completadas
          </h3>
          {completedGoals.map(goal => renderFinishedGoal(goal, 'completed'))}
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
          {showArchived && archivedGoals.map(goal => renderFinishedGoal(goal, 'archived'))}
        </div>
      )}

      {/* Empty state */}
      {goals.length === 0 && (
        <div className="text-center py-12">
          <Target className="w-10 h-10 mx-auto text-muted-foreground/30 mb-3" />
          <p className="text-sm text-muted-foreground">Crea tu primera meta de ahorro arriba.</p>
        </div>
      )}
    </div>
  )
}
