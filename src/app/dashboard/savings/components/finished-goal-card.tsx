import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Archive, CheckCircle, Trash2, ChevronDown, ChevronUp } from 'lucide-react'
import { formatCurrency, parseAmount } from '@/utils/currency'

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

type FinishedGoalCardProps = {
  goal: Goal
  status: 'completed' | 'archived'
  contributions: Contribution[]
  expandedGoalId: string | null
  onToggleExpand: (goalId: string | null) => void
  onArchive: (goal: Goal) => void
  onDelete: (goal: Goal) => void
  currency: string
  decimals: number
  canEdit: boolean
}

export function FinishedGoalCard({
  goal,
  status,
  contributions,
  expandedGoalId,
  onToggleExpand,
  onArchive,
  onDelete,
  currency,
  decimals,
  canEdit,
}: FinishedGoalCardProps) {
  const target = parseAmount(goal.target_amount)
  const saved = contributions
    .filter(c => c.goal_id === goal.id)
    .reduce((sum, c) => sum + parseAmount(c.amount), 0)
  const percentage = target > 0 ? Math.min((saved / target) * 100, 100) : 0
  const goalContribs = contributions.filter(c => c.goal_id === goal.id)
  const isExpanded = expandedGoalId === goal.id
  const isArchived = status === 'archived'

  return (
    <Card className={isArchived ? 'opacity-60' : 'bg-emerald-50/50 border-emerald-200/50'}>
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
          {canEdit && (
          <div className="flex items-center gap-1 shrink-0 ml-2">
            {!isArchived && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1"
                onClick={() => onArchive(goal)}
              >
                <Archive className="w-3 h-3" /> Archivar
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-destructive hover:text-destructive"
              onClick={() => onDelete(goal)}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
          )}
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
              onClick={() => onToggleExpand(isExpanded ? null : goal.id)}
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
