'use client'

import type { ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { daysFromToday, parseDateString } from '@/utils/date'

type Period = { id: string; name: string; start_date: string; end_date: string; archived?: boolean }

export function BudgetPageHeader({ title, groupName, budget, budgets, onPeriodChange, actions }: {
  title: string
  groupName: string | null
  budget: Period
  budgets: Period[]
  onPeriodChange: (id: string) => void
  actions: ReactNode
}) {
  const days = daysFromToday(budget.end_date)
  const date = (value: string) => parseDateString(value).toLocaleDateString('es-CR', { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <header className="budget-page-header">
      <div className="min-w-0">
        {groupName && <p className="budget-eyebrow">{groupName}</p>}
        <h1>{title}</h1>
        <div className="budget-period">
          <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />
          <select aria-label="Período presupuestario" value={budget.id} onChange={event => onPeriodChange(event.target.value)}
            className="budget-period-select" disabled={budgets.length < 2}>
            {budgets.map(period => <option key={period.id} value={period.id}>{period.name}{period.archived ? ' · Archivado' : ''}</option>)}
          </select>
          <span className="budget-period-status">{days < 0 ? 'Período finalizado' : days === 0 ? 'Último día' : `${days} ${days === 1 ? 'día restante' : 'días restantes'}`}</span>
        </div>
        <p className="budget-date-range">{date(budget.start_date)} — {date(budget.end_date)}</p>
      </div>
      <div className="budget-header-actions">{actions}</div>
    </header>
  )
}
