'use client'

import { useId, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronDown, Lock, MessageSquare, Pencil, Trash2, Unlock, Wallet } from 'lucide-react'
import { EnvelopeExpenses } from '@/components/envelope-expenses'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { EnvelopeBonsai } from '@/components/envelope-bonsai'
import { BONSAI_LABELS, bonsaiGrowth, envelopeBonsaiState } from '@/utils/envelope-bonsai'
import { useBonsaiPreferences } from '@/hooks/use-bonsai-preferences'

export type BudgetEnvelope = {
  id: string; category_id: string; assigned_amount: number; notes: string | null
  closed?: boolean; closed_at?: string | null
}

export function BudgetEnvelopeRow({ budgetId, category, envelope, spent, paceFraction, currency, decimals, canEdit, onSave, onToggleClosed, onDelete }: {
  budgetId: string
  category: { id: string; name: string; icon: string | null }
  envelope?: BudgetEnvelope
  spent: number
  paceFraction: number | null
  currency: string
  decimals: number
  canEdit: boolean
  onSave: (categoryId: string, amount: string, notes: string) => Promise<boolean>
  onToggleClosed: (id: string, closed: boolean, goalMet: boolean) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [amount, setAmount] = useState('')
  const [notes, setNotes] = useState('')
  const [pending, setPending] = useState(false)
  const formId = useId()
  const assigned = envelope ? parseAmount(envelope.assigned_amount) : 0
  const available = assigned - spent
  const percent = assigned > 0 ? spent / assigned * 100 : 0
  const closed = !!envelope?.closed
  const over = available < -0.005
  const { preferences } = useBonsaiPreferences()
  // El recuerdo dura sólo en esta vista. No se inventa historial al volver a abrirla.
  const [health, setHealth] = useState({ over, recovered: false })
  if (health.over !== over) setHealth({ over, recovered: health.over && !over })
  const bonsaiState = envelopeBonsaiState({ assigned, spent, closed, paceFraction, recovered: health.recovered })
  const met = assigned > 0 && Math.abs(available) < 0.005
  const goalMet = closed && available >= -0.005
  const tone = closed ? goalMet ? 'info' : 'danger' : over ? 'danger' : met ? 'info' : percent >= 80 ? 'caution' : 'brand'
  const money = (value: number) => formatCurrency(value, currency, decimals)

  function startEdit(useSpent = false) {
    setAmount(useSpent ? String(spent) : envelope ? String(assigned) : '')
    setNotes(envelope?.notes || '')
    setEditing(true)
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    try {
      if (await onSave(category.id, amount, notes)) setEditing(false)
    } finally { setPending(false) }
  }

  async function run(action: () => Promise<void>) {
    setPending(true)
    try { await action() } finally { setPending(false) }
  }

  return (
    <article className="budget-envelope-row" data-tone={tone} aria-label={`Sobre ${category.name}`}>
      <EnvelopeExpenses budgetId={budgetId} categoryId={category.id} categoryName={category.name}
        currency={currency} decimals={decimals} compact
        summaryAction={canEdit && !editing ? <Button type="button" variant="ghost" className="budget-envelope-edit" aria-label={`${envelope ? 'Editar' : 'Asignar'} sobre ${category.name}`} onClick={() => startEdit()}>
          <Pencil aria-hidden="true" className="h-4 w-4" />
        </Button> : undefined}
        summary={
          <span className={`budget-envelope-grid ${canEdit ? '' : 'budget-envelope-grid-readonly'}`}>
            <span className={`budget-env-identity${envelope && preferences.illustrations ? ' budget-env-with-bonsai' : ''}`}>
              {envelope && preferences.illustrations && <EnvelopeBonsai state={bonsaiState} growth={bonsaiGrowth(paceFraction, closed)} motion={preferences.motion !== 'off'} />}
              <span className="budget-env-description">
                <span className="budget-envelope-name">
                  <span className="budget-category-icon" aria-hidden="true">{category.icon || <Wallet className="h-4 w-4" />}</span>
                  <span className="budget-envelope-title font-medium">{category.name}</span>
                  {closed && <Lock aria-label="Cerrado" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                  <ChevronDown aria-hidden="true" className="budget-envelope-chevron h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </span>
                <span className="budget-envelope-caption">
                  {closed ? goalMet ? 'Cerrado · meta cumplida' : 'Cerrado · meta no cumplida' : !envelope ? 'Sin sobre' : met ? 'Meta cumplida' : `${Math.round(percent)}% usado`}
                  <span className="budget-mobile-spent"> · {money(spent)} gastados</span>
                </span>
                {envelope && <span className="budget-bonsai-status" data-state={bonsaiState}>{BONSAI_LABELS[bonsaiState]}</span>}
                {envelope && assigned > 0 && (
                  <span className="budget-meter-wrap">
                    <span className="budget-meter" role="progressbar" aria-label={`Gasto de ${category.name}`}
                      aria-valuenow={Math.round(Math.min(percent, 100))} aria-valuemin={0} aria-valuemax={100}
                      aria-valuetext={`${money(spent)} gastados de ${money(assigned)} asignados`}>
                      <span style={{ width: `${Math.min(percent, 100)}%` }} />
                    </span>
                    {paceFraction !== null && !closed && <span aria-hidden="true" className="budget-meter-marker" style={{ left: `calc(${Math.min(paceFraction * 100, 100)}% - 1px)` }} />}
                  </span>
                )}
              </span>
            </span>
            <span className="budget-env-assigned"><span className="budget-mobile-label">Asignado</span><span className="amount">{money(assigned)}</span><span className="budget-assigned-suffix"> asignados</span></span>
            <span className="budget-env-spent amount">{money(spent)}</span>
            <span className="budget-env-available"><span className="budget-mobile-label">Disponible</span><span className="amount">{money(available)}</span></span>
          </span>
        }>
        {(over || (closed && goalMet && available > 0.005)) && (
          <p className={`budget-envelope-verdict ${over ? 'text-danger-foreground' : 'text-info-foreground'}`}>
            {over ? <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
            {over ? `Sobregiro de ${money(Math.abs(available))}` : `Cumplida — ahorraste ${money(available)}`}
          </p>
        )}
        {!editing && envelope?.notes && <p className="budget-envelope-notes"><MessageSquare aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="whitespace-pre-line break-words">{envelope.notes}</span></p>}
        {!envelope && spent > 0 && canEdit && !editing && <Button variant="ghost" className="budget-secondary-action" onClick={() => startEdit(true)}>Asignar lo gastado</Button>}
        {canEdit && editing && (
          <form id={formId} onSubmit={save} className="budget-envelope-editor" onKeyDown={event => { if (event.key === 'Escape' && !pending) setEditing(false) }}>
            <div className="budget-envelope-fields">
              <label className="budget-field"><span>Monto asignado · {currency}</span><Input type="number" min="0" step="0.01" required autoFocus value={amount}
                onChange={event => setAmount(event.target.value)} disabled={pending} className="min-h-11" placeholder="0.00" /></label>
              <label className="budget-field"><span>Notas</span><textarea value={notes} onChange={event => setNotes(event.target.value)} disabled={pending} maxLength={2000}
                rows={2} className="budget-notes-input" placeholder="Detalle de lo que cubre este sobre" /></label>
            </div>
            <div className="budget-envelope-editor-actions">
              <div className="flex flex-wrap gap-2"><Button type="submit" disabled={pending} className="budget-primary-action">{pending ? 'Procesando…' : 'Guardar asignación'}</Button><Button type="button" variant="ghost" disabled={pending} className="budget-secondary-action" onClick={() => setEditing(false)}>Cancelar</Button></div>
              {envelope && <div className="flex flex-wrap gap-2"><Button type="button" variant="ghost" disabled={pending} className="budget-secondary-action" onClick={() => run(() => onToggleClosed(envelope.id, !closed, available >= -0.005))}>
                {closed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}{closed ? 'Reabrir' : 'Terminar'}</Button>
                <Button type="button" variant="ghost" disabled={pending} className="budget-secondary-action text-danger-foreground hover:bg-danger-soft" onClick={() => run(() => onDelete(envelope.id))}><Trash2 className="h-3.5 w-3.5" />Eliminar</Button></div>}
            </div>
          </form>
        )}
      </EnvelopeExpenses>
    </article>
  )
}
