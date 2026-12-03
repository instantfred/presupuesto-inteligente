'use client'

import { useId, type ReactNode } from 'react'
import { AlertTriangle, ChevronDown } from 'lucide-react'
import { useEnvelopeGroups } from '@/hooks/use-envelope-groups'
import { formatCurrency } from '@/utils/currency'

export type EnvelopeCategoryGroup = {
  id: string
  name: string
  color: string
  icon: string | null
  envelopeCount: number
  available: number
  overdrawnCount: number
  content: ReactNode
}

export function EnvelopeGroups({ groups, currency, decimals }: {
  groups: EnvelopeCategoryGroup[]; currency: string; decimals: number
}) {
  const prefix = useId()
  const { isExpanded, setExpanded } = useEnvelopeGroups()
  const ids = groups.map(group => group.id)

  return <>
    <div className="envelope-group-controls" role="group" aria-label="Visibilidad de categorías">
      <button type="button" disabled={ids.every(isExpanded)} onClick={() => setExpanded(ids, true)}>Expandir todo</button>
      <button type="button" disabled={ids.every(id => !isExpanded(id))} onClick={() => setExpanded(ids, false)}>Contraer todo</button>
    </div>
    <div className="budget-envelope-table-head" aria-hidden="true"><span>Categoría</span><span>Asignado</span><span>Gastado</span><span>Disponible</span></div>
    {groups.map(group => {
      const open = isExpanded(group.id)
      const headingId = `${prefix}-${group.id}-heading`
      const panelId = `${prefix}-${group.id}-panel`
      return <section key={group.id} className="budget-envelope-group budget-envelope-accordion" aria-labelledby={headingId}>
        <h3>
          <button type="button" id={headingId} className="envelope-group-trigger" aria-expanded={open} aria-controls={panelId}
            onClick={() => setExpanded([group.id], !open)}>
            <span className="envelope-group-identity">
              <ChevronDown className="envelope-group-chevron" aria-hidden="true" />
              <span className="envelope-group-dot" style={{ backgroundColor: group.color }} aria-hidden="true" />
              {group.icon && <span aria-hidden="true">{group.icon}</span>}
              <span className="envelope-group-name">{group.name}</span>
            </span>
            <span className="envelope-group-summary">
              <span>{group.envelopeCount} {group.envelopeCount === 1 ? 'sobre' : 'sobres'}</span>
              <span className={`envelope-group-balance${group.available < -0.005 ? ' envelope-group-negative' : ''}`}>{formatCurrency(group.available, currency, decimals)} disponibles</span>
              {group.overdrawnCount > 0 && <span className="envelope-group-warning"><AlertTriangle aria-hidden="true" />{group.overdrawnCount} {group.overdrawnCount === 1 ? 'sobregiro' : 'sobregiros'}</span>}
            </span>
          </button>
        </h3>
        <div id={panelId} hidden={!open}>{group.content}</div>
      </section>
    })}
  </>
}
