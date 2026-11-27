import { Plus, Edit2, Trash2, Trophy, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { parseDateString } from '@/utils/date'
import { savingsProgress, type SavingsGoal, type SavingsContribution } from '@/utils/savings-progress'
import type { ActionResult } from '@/utils/action-result'
import { ContributionForm } from './contribution-form'
import { ContributionList } from './contribution-list'

type Props = {
  goal: SavingsGoal; contributions: SavingsContribution[]; expanded: boolean; contributing: boolean
  onToggleExpand: () => void; onToggleContribForm: () => void; onCancelContrib: () => void
  onSaveContribution: (form: FormData) => Promise<ActionResult>
  onEdit: (goal: SavingsGoal) => void; onDelete: (goal: SavingsGoal) => void; onComplete: (goal: SavingsGoal) => void
  onDeleteContribution: (id: string) => void; currency: string; decimals: number; canEdit: boolean; busy: boolean
}
const dateFormat = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'short', year: 'numeric' })

export function ActiveGoalCard({ goal, contributions, expanded, contributing, onToggleExpand, onToggleContribForm,
  onCancelContrib, onSaveContribution, onEdit, onDelete, onComplete, onDeleteContribution, currency, decimals, canEdit, busy }: Props) {
  const progress = savingsProgress(goal.target_amount, contributions.reduce((sum, item) => sum + parseAmount(item.amount), 0), decimals)
  return <article className="savings-goal" aria-labelledby={`goal-${goal.id}`} data-reached={progress.reached}>
    <header className="savings-goal-heading">
      <div className="min-w-0"><p className="budget-eyebrow">{goal.frequency === 'monthly' ? 'Plan mensual' : 'Plan quincenal'}</p><h3 id={`goal-${goal.id}`}>{goal.name}</h3></div>
      {canEdit && <div className="flex shrink-0"><button type="button" className="savings-icon-action" aria-label={`Editar ${goal.name}`} title="Editar meta" disabled={busy} onClick={() => onEdit(goal)}><Edit2 className="size-4" aria-hidden="true" /></button>
        <button type="button" className="savings-icon-action savings-delete" aria-label={`Eliminar ${goal.name}`} title="Eliminar meta" disabled={busy} onClick={() => onDelete(goal)}><Trash2 className="size-4" aria-hidden="true" /></button></div>}
    </header>
    <div className="savings-goal-amount"><span className="amount">{formatCurrency(progress.saved, currency, decimals)}</span><span>de {formatCurrency(progress.target, currency, decimals)}</span></div>
    <div className="savings-goal-meter" role="progressbar" aria-label={`Progreso de ${goal.name}`} aria-valuenow={progress.percentage} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${progress.percentage}%` }} />
    </div>
    <div className="savings-milestones" aria-label={`Hitos de ${goal.name}`}>
      {[25, 50, 75, 100].map(value => <span key={value} data-reached={progress.percentage >= value}>{value}%<span className="sr-only">{progress.percentage >= value ? ' alcanzado' : ' por alcanzar'}</span></span>)}
    </div>
    <div className="savings-goal-context"><strong>{progress.reached ? '¡Objetivo alcanzado!' : `${Math.floor(progress.percentage)}% de tu objetivo`}</strong>
      <span>{progress.reached ? 'Podés marcar esta meta como completada.' : progress.saved === 0 ? 'Tu primer aporte pone el plan en marcha.' : `Próximo hito: ${progress.nextMilestone}% · faltan ${formatCurrency(progress.toNextMilestone, currency, decimals)}`}</span>
    </div>
    {goal.deadline && <p className="savings-goal-deadline">Fecha objetivo: <time dateTime={goal.deadline}>{dateFormat.format(parseDateString(goal.deadline))}</time></p>}
    {goal.mode === 2 && goal.periodic_capacity !== null && <p className="savings-goal-deadline">Tu plan: <span className="amount">{formatCurrency(parseAmount(goal.periodic_capacity), currency, decimals)}</span> por {goal.frequency === 'monthly' ? 'mes' : 'quincena'}</p>}
    <div className="savings-goal-actions">
      {canEdit && <Button className={progress.reached ? 'budget-secondary-action' : 'budget-primary-action'} variant={progress.reached ? 'outline' : 'default'} onClick={onToggleContribForm} disabled={busy} aria-expanded={contributing} aria-controls={`contribute-${goal.id}`}>
        <Plus className="size-4" aria-hidden="true" /> Agregar aporte
      </Button>}
      {canEdit && progress.reached && <Button className="budget-primary-action" disabled={busy} onClick={() => onComplete(goal)}><Trophy className="size-4" aria-hidden="true" /> Completar meta</Button>}
      {contributions.length > 0 ? <button type="button" className="savings-history-toggle" onClick={onToggleExpand} aria-expanded={expanded} aria-controls={`history-${goal.id}`} aria-label={`Ver aportes de ${goal.name}`}>
        {contributions.length} aporte{contributions.length !== 1 ? 's' : ''}<ChevronDown className={`size-3.5 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button> : <span className="budget-caption">Aún sin aportes</span>}
    </div>
    {contributing && canEdit && <div id={`contribute-${goal.id}`}><ContributionForm goal={goal} onSave={onSaveContribution} onCancel={onCancelContrib} disabled={busy} /></div>}
    {expanded && <div id={`history-${goal.id}`}><ContributionList goalName={goal.name} contributions={contributions} currency={currency} decimals={decimals} onDelete={canEdit ? onDeleteContribution : undefined} disabled={busy} /></div>}
  </article>
}
