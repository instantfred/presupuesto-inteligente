import { Trash2 } from 'lucide-react'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { parseDateString } from '@/utils/date'
import type { SavingsContribution } from '@/utils/savings-progress'

const dateFormat = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'short', year: 'numeric' })

export function ContributionList({ goalName, contributions, currency, decimals, onDelete, disabled }: {
  goalName: string; contributions: SavingsContribution[]; currency: string; decimals: number
  onDelete?: (id: string) => void; disabled?: boolean
}) {
  return <ul className="savings-contributions" aria-label={`Aportes de ${goalName}`}>
    {contributions.map(contribution => <li key={contribution.id}>
      <div className="min-w-0"><time dateTime={contribution.date}>{dateFormat.format(parseDateString(contribution.date))}</time>
        {contribution.note && <p>{contribution.note}</p>}
      </div>
      <span className="amount">{formatCurrency(parseAmount(contribution.amount), currency, decimals)}</span>
      {onDelete && <button type="button" className="savings-icon-action savings-delete" disabled={disabled}
        aria-label={`Eliminar aporte del ${contribution.date} de ${goalName}`} onClick={() => onDelete(contribution.id)}>
        <Trash2 className="size-4" aria-hidden="true" />
      </button>}
    </li>)}
  </ul>
}
