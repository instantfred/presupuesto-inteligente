'use client'

import { startTransition, useActionState, useState } from 'react'
import { CalendarClock, TrendingUp, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import type { SavingsGoal } from '@/utils/savings-progress'
import type { ActionResult } from '@/utils/action-result'
import { daysFromToday } from '@/utils/date'
import { SavingsProjection } from './savings-projection'

export function SavingsGoalForm({ editingGoal, onSave, onCancel, currency, decimals, busy }: {
  editingGoal: SavingsGoal | null; onSave: (form: FormData) => Promise<ActionResult>; onCancel: () => void
  currency: string; decimals: number; busy: boolean
}) {
  const [mode, setMode] = useState<1 | 2>(editingGoal?.mode === 2 ? 2 : 1)
  const [name, setName] = useState(editingGoal?.name || '')
  const [targetAmount, setTargetAmount] = useState(String(editingGoal?.target_amount || ''))
  const [frequency, setFrequency] = useState(editingGoal?.frequency || 'monthly')
  const [deadline, setDeadline] = useState(editingGoal?.deadline || '')
  const [capacity, setCapacity] = useState(String(editingGoal?.periodic_capacity || ''))
  const [state, action, pending] = useActionState(async (_previous: unknown, form: FormData) => onSave(form), null)
  const daysPerPeriod = frequency === 'monthly' ? 30 : 15
  const diffDays = deadline ? daysFromToday(deadline) : 0
  const calculatedQuota = mode === 1 && Number(targetAmount) > 0 && diffDays > 0
    ? Number(targetAmount) / Math.max(1, diffDays / daysPerPeriod) : 0
  let calculatedDate = ''
  if (mode === 2 && Number(targetAmount) > 0 && Number(capacity) > 0) {
    const targetDate = new Date()
    targetDate.setDate(targetDate.getDate() + (Number(targetAmount) / Number(capacity)) * daysPerPeriod)
    if (Number.isFinite(targetDate.getTime())) calculatedDate = targetDate.toLocaleDateString('es-CR', { year: 'numeric', month: 'long', day: 'numeric' })
  }

  return <section className="savings-planner" aria-labelledby="savings-planner-title" id="savings-planner">
    <header className="savings-planner-heading"><div><p className="budget-eyebrow">Dale forma a tu siguiente logro</p><h2 id="savings-planner-title">{editingGoal ? 'Editar meta' : 'Nueva meta'}</h2></div>
      <button type="button" className="savings-icon-action" onClick={onCancel} disabled={busy || pending} aria-label="Cerrar formulario de meta"><X className="size-4" aria-hidden="true" /></button>
    </header>
    <div className="savings-planner-grid"><form aria-label={editingGoal ? 'Editar meta de ahorro' : 'Crear meta de ahorro'} className="savings-planner-form space-y-4"
      onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); startTransition(() => action(form)) }}>
      {editingGoal && <input type="hidden" name="id" value={editingGoal.id} />}
      <input type="hidden" name="mode" value={mode} />
      {!editingGoal && <fieldset className="savings-mode-picker"><legend className="sr-only">Cómo querés planear tu ahorro</legend>
        <button type="button" aria-pressed={mode === 1} onClick={() => setMode(1)} disabled={busy || pending}><CalendarClock className="size-4" aria-hidden="true" /><span>Tengo una fecha<small>Calcular cuota</small></span></button>
        <button type="button" aria-pressed={mode === 2} onClick={() => setMode(2)} disabled={busy || pending}><TrendingUp className="size-4" aria-hidden="true" /><span>Sé cuánto aportar<small>Calcular tiempo</small></span></button>
      </fieldset>}
      <div className="space-y-2"><Label htmlFor="savings-name">Nombre de la meta</Label><Input id="savings-name" name="name" required placeholder="Ej: Mi fondo de tranquilidad" value={name} onChange={event => setName(event.target.value)} disabled={busy || pending} /></div>
      <div className="grid grid-cols-2 gap-3"><div className="space-y-2"><Label htmlFor="savings-target">Monto objetivo</Label>
        <Input id="savings-target" name="targetAmount" type="number" min="1" step="0.01" required placeholder="50000" value={targetAmount} onChange={event => setTargetAmount(event.target.value)} disabled={busy || pending} />
      </div><div className="space-y-2"><Label htmlFor="savings-frequency">Frecuencia</Label>
        <select id="savings-frequency" name="frequency" required value={frequency} onChange={event => setFrequency(event.target.value)} disabled={busy || pending}><option value="monthly">Mensual</option><option value="bi-weekly">Quincenal</option></select>
      </div></div>
      {mode === 1 ? <div className="space-y-2"><Label htmlFor="savings-deadline">Fecha límite</Label><Input id="savings-deadline" name="deadline" type="date" required value={deadline} onChange={event => setDeadline(event.target.value)} disabled={busy || pending} /></div>
        : <div className="space-y-2"><Label htmlFor="savings-capacity">Capacidad de ahorro por período</Label><Input id="savings-capacity" name="periodicCapacity" type="number" min="1" step="0.01" required value={capacity} onChange={event => setCapacity(event.target.value)} disabled={busy || pending} /></div>}
      {state?.error && <p role="alert" className="surface-danger rounded-lg p-3 text-sm">{state.error}</p>}
      <div className="savings-form-actions"><Button type="submit" className="budget-primary-action" disabled={busy || pending}>{pending ? 'Guardando…' : editingGoal ? 'Guardar cambios' : 'Crear meta'}</Button>
        <Button type="button" variant="outline" className="budget-secondary-action" onClick={onCancel} disabled={busy || pending}>Cancelar</Button></div>
    </form>
    <SavingsProjection mode={mode} targetAmount={Number(targetAmount)} calculatedQuota={calculatedQuota} calculatedDate={calculatedDate} periodicCapacity={Number(capacity)} frequency={frequency} currency={currency} decimals={decimals} />
    </div>
  </section>
}
