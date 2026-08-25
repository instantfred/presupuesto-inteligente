import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Plus,
  Edit2,
  Trash2,
  X,
  Trophy,
  CheckCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { todayLocal } from '@/utils/date'

type Contribution = {
  id: string
  goal_id: string
  amount: number
  date: string
  note: string | null
}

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

type ActiveGoalCardProps = {
  goal: Goal
  contributions: Contribution[]
  expandedGoalId: string | null
  contributingGoalId: string | null
  contribAction: (payload: FormData) => void
  contribError: string | null
  isContributing: boolean
  onToggleExpand: (goalId: string | null) => void
  onToggleContribForm: (goalId: string | null) => void
  onEdit: (goal: Goal) => void
  onDelete: (goal: Goal) => void
  onComplete: (goal: Goal) => void
  onDeleteContribution: (id: string) => void
  currency: string
  decimals: number
  canEdit: boolean
}

export function ActiveGoalCard({
  goal,
  contributions,
  expandedGoalId,
  contributingGoalId,
  contribAction,
  contribError,
  isContributing,
  onToggleExpand,
  onToggleContribForm,
  onEdit,
  onDelete,
  onComplete,
  onDeleteContribution,
  currency,
  decimals,
  canEdit,
}: ActiveGoalCardProps) {
  const target = parseAmount(goal.target_amount)
  const saved = contributions
    .filter(c => c.goal_id === goal.id)
    .reduce((sum, c) => sum + parseAmount(c.amount), 0)
  const percentage = target > 0 ? Math.min((saved / target) * 100, 100) : 0
  const isExpanded = expandedGoalId === goal.id
  const goalContribs = contributions.filter(c => c.goal_id === goal.id)
  const isContribForm = contributingGoalId === goal.id

  let barColor = 'bg-positive'
  if (percentage >= 100) barColor = 'bg-positive'
  else if (percentage >= 60) barColor = 'bg-info'
  else barColor = 'bg-neutral-tone'

  return (
    <Card>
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
          {canEdit && (
          <div className="flex items-center gap-1 shrink-0 ml-2">
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => onEdit(goal)}>
              <Edit2 className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={() => onDelete(goal)}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
          )}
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
            <span className="text-muted-foreground tabular-nums">
              {formatCurrency(saved, currency, decimals)} ahorrado
            </span>
            <span className="font-medium tabular-nums">
              {percentage.toFixed(0)}%
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1"
              onClick={() => onToggleContribForm(isContribForm ? null : goal.id)}
            >
              <Plus className="w-3 h-3" />
              Agregar aporte
            </Button>
          )}
          {canEdit && percentage >= 100 && (
            <Button
              size="sm"
              className="h-7 text-xs gap-1 bg-positive text-white hover:bg-positive/90"
              onClick={() => onComplete(goal)}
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
              onClick={() => onToggleExpand(isExpanded ? null : goal.id)}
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
              <Input type="date" name="date" required defaultValue={todayLocal()} className="h-8" />
            </div>
            <div className="flex-1 space-y-1">
              <Label className="text-xs">Nota</Label>
              <Input name="note" placeholder="Opcional" className="h-8" />
            </div>
            <Button size="sm" type="submit" className="h-8" disabled={isContributing}>
              {isContributing ? '...' : <CheckCircle className="w-4 h-4" />}
            </Button>
            <Button size="sm" variant="ghost" className="h-8" onClick={() => onToggleContribForm(null)} type="button">
              <X className="w-4 h-4" />
            </Button>
          </form>
        )}
        {contribError && isContribForm && (
          <p className="text-xs text-destructive">{contribError}</p>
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
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive"
                    onClick={() => onDeleteContribution(c.id)}
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
