'use client'

import { startTransition, useActionState } from 'react'
import type { ActionResult } from '@/utils/action-result'
import type { SavingsGoal } from '@/utils/savings-progress'
import { todayLocal } from '@/utils/date'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'

export function ContributionForm({ goal, onSave, onCancel, disabled }: {
  goal: SavingsGoal; onSave: (form: FormData) => Promise<ActionResult>; onCancel: () => void; disabled: boolean
}) {
  const [state, action, pending] = useActionState(async (_previous: unknown, form: FormData) => onSave(form), null)
  return <form className="savings-contribution-form" aria-label={`Registrar aporte a ${goal.name}`}
    onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); startTransition(() => action(form)) }}>
    <input type="hidden" name="goalId" value={goal.id} />
    <div className="savings-contribution-fields">
      <div><Label htmlFor={`contribution-amount-${goal.id}`}>Monto del aporte</Label>
        <Input id={`contribution-amount-${goal.id}`} type="number" name="amount" min="0.01" step="0.01" required placeholder="0.00" disabled={disabled || pending} />
      </div>
      <div><Label htmlFor={`contribution-date-${goal.id}`}>Fecha</Label>
        <Input id={`contribution-date-${goal.id}`} type="date" name="date" required defaultValue={todayLocal()} disabled={disabled || pending} />
      </div>
      <div className="savings-contribution-note"><Label htmlFor={`contribution-note-${goal.id}`}>Nota (opcional)</Label>
        <Input id={`contribution-note-${goal.id}`} name="note" placeholder="Ej: Ahorro de esta quincena" disabled={disabled || pending} />
      </div>
    </div>
    {state?.error && <p role="alert" className="surface-danger rounded-lg p-3 text-xs">{state.error}</p>}
    <div className="savings-form-actions">
      <Button type="submit" className="budget-primary-action" disabled={disabled || pending}>{pending ? 'Guardando…' : 'Guardar aporte'}</Button>
      <Button type="button" variant="outline" className="budget-secondary-action" onClick={onCancel} disabled={disabled || pending}>Cancelar</Button>
    </div>
    <p className="budget-caption">Cada aporte cuenta. Elegí el monto que te funcione.</p>
  </form>
}
