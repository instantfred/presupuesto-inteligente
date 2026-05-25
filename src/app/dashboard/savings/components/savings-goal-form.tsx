import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CalendarClock, TrendingUp, CheckCircle, X } from 'lucide-react'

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

type SavingsGoalFormProps = {
  editingGoal: Goal | null
  mode: 1 | 2
  formAction: (payload: FormData) => void
  formPending: boolean
  formState: { error?: string; success?: string } | null
  onModeChange: (mode: 1 | 2) => void
  onCancelEdit: () => void
  onTargetAmountChange: (value: number) => void
  onDeadlineChange: (value: string) => void
  onPeriodicCapacityChange: (value: number) => void
  onFrequencyChange: (value: 'monthly' | 'bi-weekly') => void
}

export function SavingsGoalForm({
  editingGoal,
  mode,
  formAction,
  formPending,
  formState,
  onModeChange,
  onCancelEdit,
  onTargetAmountChange,
  onDeadlineChange,
  onPeriodicCapacityChange,
  onFrequencyChange,
}: SavingsGoalFormProps) {
  return (
    <Card className={editingGoal ? 'border-primary/30' : ''}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">
            {editingGoal ? 'Editar Meta' : 'Nueva Meta'}
          </CardTitle>
          {editingGoal && (
            <Button variant="ghost" size="sm" onClick={onCancelEdit}>
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <form
          key={editingGoal ? editingGoal.id : 'new'}
          action={formAction}
          className="space-y-4"
        >
          {editingGoal && <input type="hidden" name="id" value={editingGoal.id} />}
          <input type="hidden" name="mode" value={editingGoal?.mode ?? mode} />

          {!editingGoal && (
            <div className="flex bg-secondary p-1 rounded-lg">
              <button type="button" onClick={() => onModeChange(1)}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-all ${mode === 1 ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}>
                Calcular Cuota
              </button>
              <button type="button" onClick={() => onModeChange(2)}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-all ${mode === 2 ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}>
                Calcular Tiempo
              </button>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="name">Nombre de la meta</Label>
            <Input id="name" name="name" required placeholder="Ej: Vacaciones" defaultValue={editingGoal?.name || ''} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="targetAmount">Monto objetivo</Label>
              <Input
                id="targetAmount" name="targetAmount" type="number" min="1" required
                placeholder="50000"
                defaultValue={editingGoal?.target_amount || ''}
                onChange={(e) => onTargetAmountChange(Number(e.target.value))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="frequency">Frecuencia</Label>
              <select
                id="frequency" name="frequency" required
                defaultValue={editingGoal?.frequency || 'monthly'}
                onChange={(e) => onFrequencyChange(e.target.value as 'monthly' | 'bi-weekly')}
              >
                <option value="monthly">Mensual</option>
                <option value="bi-weekly">Quincenal</option>
              </select>
            </div>
          </div>

          {(editingGoal ? editingGoal.mode === 1 : mode === 1) ? (
            <div className="space-y-2 p-3 bg-secondary/50 rounded-xl">
              <Label htmlFor="deadline" className="flex items-center gap-1.5 text-xs">
                <CalendarClock className="w-3.5 h-3.5" /> Fecha límite
              </Label>
              <Input
                id="deadline" name="deadline" type="date"
                required={editingGoal ? editingGoal.mode === 1 : mode === 1}
                defaultValue={editingGoal?.deadline || ''}
                onChange={(e) => onDeadlineChange(e.target.value)}
              />
            </div>
          ) : (
            <div className="space-y-2 p-3 bg-secondary/50 rounded-xl">
              <Label htmlFor="periodicCapacity" className="flex items-center gap-1.5 text-xs">
                <TrendingUp className="w-3.5 h-3.5" /> Capacidad de ahorro por período
              </Label>
              <Input
                id="periodicCapacity" name="periodicCapacity" type="number" min="1"
                required={editingGoal ? editingGoal.mode === 2 : mode === 2}
                placeholder="Ej: 2000"
                defaultValue={editingGoal?.periodic_capacity || ''}
                onChange={(e) => onPeriodicCapacityChange(Number(e.target.value))}
              />
            </div>
          )}

          {formState?.error && (
            <p className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{formState.error}</p>
          )}
          {formState?.success && (
            <p className="text-sm text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg flex items-center gap-2">
              <CheckCircle className="w-4 h-4" /> {formState.success}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={formPending}>
            {formPending ? 'Guardando...' : editingGoal ? 'Guardar Cambios' : 'Crear Meta'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
