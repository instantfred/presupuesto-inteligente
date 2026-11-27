'use client'

import Link from 'next/link'
import { Archive, ArchiveRestore, ArrowUpRight, CalendarDays, Copy, FileText, Pencil, Trash2 } from 'lucide-react'
import type { Row } from '@/types/database'
import { parseDateString } from '@/utils/date'

type Budget = Row<'budgets'>
type Props = {
  budget: Budget
  today: string
  canEdit: boolean
  busy: boolean
  onEdit: (budget: Budget) => void
  onClone: (budget: Budget) => void
  onArchive: (budget: Budget) => void
  onRestore: (budget: Budget) => void
  onDelete: (budget: Budget) => void
}

const dateFormat = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'short', year: 'numeric' })

export function BudgetPeriodRow({ budget, today, canEdit, busy, onEdit, onClone, onArchive, onRestore, onDelete }: Props) {
  const status = budget.archived ? 'Archivado' : budget.start_date > today ? 'Próximo' : budget.end_date < today ? 'Finalizado' : 'En curso'
  const frequency = budget.frequency === 'monthly' ? 'Mensual' : 'Quincenal'
  return <li className="period-row" data-current={status === 'En curso'} aria-busy={busy}>
    <div className="period-row-heading">
      <span className="budget-category-icon"><CalendarDays className="size-4" aria-hidden="true" /></span>
      <div className="period-row-title">
        <Link href={`/dashboard/envelopes?budget=${budget.id}`}>{budget.name}</Link>
        <p><time dateTime={budget.start_date}>{dateFormat.format(parseDateString(budget.start_date))}</time> — <time dateTime={budget.end_date}>{dateFormat.format(parseDateString(budget.end_date))}</time></p>
      </div>
      <span className="period-status" data-current={status === 'En curso'}>{status}</span>
    </div>
    <div className="period-row-footer">
      <span className="period-frequency">{frequency}</span>
      <div className="period-row-actions" aria-label={`Acciones de ${budget.name}`}>
        {!budget.archived && <Link href={`/dashboard/budgets/${budget.id}/report`} className="period-icon-action" aria-label={`Ver reporte de ${budget.name}`} title="Ver reporte"><FileText className="size-4" aria-hidden="true" /></Link>}
        {canEdit && (budget.archived ? <>
          <button type="button" onClick={() => onRestore(budget)} disabled={busy} className="period-icon-action" aria-label={`Restaurar ${budget.name}`} title="Restaurar"><ArchiveRestore className="size-4" aria-hidden="true" /></button>
          <button type="button" onClick={() => onDelete(budget)} disabled={busy} className="period-icon-action period-danger" aria-label={`Eliminar permanentemente ${budget.name}`} title="Eliminar permanentemente"><Trash2 className="size-4" aria-hidden="true" /></button>
        </> : <>
          <button type="button" onClick={() => onEdit(budget)} disabled={busy} className="period-icon-action" aria-label={`Editar ${budget.name}`} title="Editar"><Pencil className="size-4" aria-hidden="true" /></button>
          <button type="button" onClick={() => onClone(budget)} disabled={busy} className="period-icon-action" aria-label={`Duplicar ${budget.name}`} title="Duplicar"><Copy className="size-4" aria-hidden="true" /></button>
          <button type="button" onClick={() => onArchive(budget)} disabled={busy} className="period-icon-action" aria-label={`Archivar ${budget.name}`} title="Archivar"><Archive className="size-4" aria-hidden="true" /></button>
        </>)}
        <Link href={`/dashboard/envelopes?budget=${budget.id}`} className="period-icon-action" aria-label={`Ver sobres de ${budget.name}`} title="Ver sobres"><ArrowUpRight className="size-4" aria-hidden="true" /></Link>
      </div>
    </div>
  </li>
}
