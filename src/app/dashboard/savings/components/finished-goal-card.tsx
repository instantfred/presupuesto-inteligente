import { Archive, Trophy, Trash2, ChevronDown } from 'lucide-react'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { savingsProgress, type SavingsGoal, type SavingsContribution } from '@/utils/savings-progress'
import { parseDateString } from '@/utils/date'
import { ContributionList } from './contribution-list'

export function FinishedGoalCard({ goal, status, contributions, expanded, onToggleExpand, onArchive, onDelete, currency, decimals, canEdit, busy }: {
  goal: SavingsGoal; status: 'completed' | 'archived'; contributions: SavingsContribution[]; expanded: boolean
  onToggleExpand: () => void; onArchive: (goal: SavingsGoal) => void; onDelete: (goal: SavingsGoal) => void
  currency: string; decimals: number; canEdit: boolean; busy: boolean
}) {
  const saved = contributions.reduce((sum, item) => sum + parseAmount(item.amount), 0)
  const archived = status === 'archived'
  const progress = savingsProgress(goal.target_amount, saved, decimals)
  return <article className="savings-finished" aria-label={`${archived ? 'Meta archivada' : 'Meta completada'}: ${goal.name}`}>
    <div className="savings-finished-heading">
      <span className="savings-finished-icon">{archived ? <Archive className="size-4" aria-hidden="true" /> : <Trophy className="size-4" aria-hidden="true" />}</span>
      <div className="min-w-0 flex-1"><h3>{goal.name}</h3><p>{archived ? 'Archivada' : 'Lograda'} · {goal.frequency === 'monthly' ? 'Mensual' : 'Quincenal'}{goal.deadline && <> · <time dateTime={goal.deadline}>{parseDateString(goal.deadline).toLocaleDateString('es-CR')}</time></>}</p></div>
      <div className="savings-finished-amount"><span className="amount">{formatCurrency(saved, currency, decimals)}</span><span>Objetivo: {formatCurrency(parseAmount(goal.target_amount), currency, decimals)}</span></div>
    </div>
    <div className="savings-finished-progress"><div className="savings-goal-meter" role="progressbar" aria-label={`Progreso de ${goal.name}`} aria-valuenow={progress.percentage} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress.percentage}%` }} /></div><span>{Math.floor(progress.percentage)}%</span></div>
    <div className="savings-finished-actions">
      {contributions.length > 0 && <button type="button" className="savings-history-toggle" onClick={onToggleExpand} aria-expanded={expanded} aria-label={`Ver aportes de ${goal.name}`} aria-controls={`history-${goal.id}`}>
        {contributions.length} aporte{contributions.length !== 1 ? 's' : ''}<ChevronDown className={`size-3.5 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>}
      {canEdit && <div className="ml-auto flex items-center">
        {!archived && <button type="button" className="savings-history-toggle" disabled={busy} onClick={() => onArchive(goal)} aria-label={`Archivar ${goal.name}`}><Archive className="size-3.5" aria-hidden="true" /> Archivar</button>}
        <button type="button" className="savings-icon-action savings-delete" aria-label={`Eliminar ${goal.name}`} disabled={busy} onClick={() => onDelete(goal)}><Trash2 className="size-4" aria-hidden="true" /></button>
      </div>}
    </div>
    {expanded && <div id={`history-${goal.id}`}><ContributionList goalName={goal.name} contributions={contributions} currency={currency} decimals={decimals} /></div>}
  </article>
}
