'use client'

import type { Row } from '@/types/database'

import { useActionState, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createBudget, updateBudget, archiveBudget, unarchiveBudget, deleteBudget, cloneBudget } from '@/app/actions/budgets'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'
import {
  Calendar,
  CheckCircle,
  Archive,
  ChevronDown,
  Copy,
  Pencil,
  Plus,
} from 'lucide-react'
import { BudgetsSkeleton } from '@/components/skeletons'
import { EmptyState } from '@/components/empty-state'
import { BudgetPeriodRow } from '@/components/budget-period-row'
import { BudgetPeriodDialog } from '@/components/budget-period-dialog'
import { todayLocal } from '@/utils/date'
import { useBudgetPeriods } from '@/hooks/use-budget-periods'
import { useMyRole } from '@/hooks/use-my-role'

export default function BudgetsPage() {

  const { canEdit, groupName } = useMyRole()
  const { active, archived, currentCount, loading, refreshing, loadError, refresh: loadBudgets, loadMore } = useBudgetPeriods()
  const activeBudgets = active.rows
  const archivedBudgets = archived.rows
  const [archivedOpen, setArchivedOpen] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const confirm = useConfirm()
  const { toast } = useToast()

  const [clientError, setClientError] = useState<string | null>(null)
  const [cloningFrom, setCloningFrom] = useState<Row<'budgets'> | null>(null)
  const [cloneLoading, setCloneLoading] = useState(false)
  const [editingBudget, setEditingBudget] = useState<Row<'budgets'> | null>(null)
  const [editLoading, setEditLoading] = useState(false)

  const [state, formAction, isPending] = useActionState(async (previous: unknown, form: FormData) => {
    const result = await createBudget(previous, form)
    if (result.success) await loadBudgets()
    return result
  }, null)

  async function handleArchive(budget: Row<'budgets'>) {
    const ok = await confirm({
      title: 'Archivar presupuesto',
      description: `¿Archivar "${budget.name}"? No aparecerá en el dashboard ni en los selectores, pero podrás restaurarlo después.`,
      confirmLabel: 'Archivar',
    })
    if (!ok) return

    setActionLoading(budget.id)
    const result = await archiveBudget(budget.id)
    if (result.error) toast(result.error, 'error')
    else { toast('Presupuesto archivado'); await loadBudgets() }
    setActionLoading(null)
  }

  async function handleUnarchive(budget: Row<'budgets'>) {
    setActionLoading(budget.id)
    const result = await unarchiveBudget(budget.id)
    if (result.error) toast(result.error, 'error')
    else { toast('Presupuesto restaurado'); await loadBudgets() }
    setActionLoading(null)
  }

  async function handleDelete(budget: Row<'budgets'>) {
    const ok = await confirm({
      title: 'Eliminar presupuesto',
      description: `¿Eliminar "${budget.name}" permanentemente? Se borrarán todos los sobres asignados. Las transacciones asociadas quedarán sin presupuesto.`,
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return

    setActionLoading(budget.id)
    const result = await deleteBudget(budget.id)
    if (result.error) toast(result.error, 'error')
    else { toast('Presupuesto eliminado'); await loadBudgets() }
    setActionLoading(null)
  }

  async function handleUpdate(formData: FormData) {
    if (!editingBudget) return
    const name = formData.get('editName') as string
    const frequency = formData.get('editFrequency') as string
    const start = formData.get('editStart') as string
    const end = formData.get('editEnd') as string
    if (start && end && end < start) {
      toast('La fecha fin no puede ser anterior a la fecha inicio.', 'error')
      return
    }
    setEditLoading(true)
    const result = await updateBudget(editingBudget.id, name, frequency, start, end)
    if (result.error) {
      toast(result.error, 'error')
    } else {
      toast('Presupuesto actualizado')
      setEditingBudget(null)
      await loadBudgets()
    }
    setEditLoading(false)
  }

  async function handleClone(formData: FormData) {
    if (!cloningFrom) return
    setCloneLoading(true)
    const name = formData.get('cloneName') as string
    const start = formData.get('cloneStart') as string
    const end = formData.get('cloneEnd') as string
    if (start && end && end <= start) {
      toast('La fecha fin debe ser posterior a la fecha inicio.', 'error')
      setCloneLoading(false)
      return
    }
    const result = await cloneBudget(cloningFrom.id, name, start, end)
    if (result.error) {
      toast(result.error, 'error')
    } else {
      toast(`Presupuesto creado con ${result.envelopeCount} sobre${result.envelopeCount !== 1 ? 's' : ''} copiados`)
      setCloningFrom(null)
      await loadBudgets()
    }
    setCloneLoading(false)
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <Calendar className="h-6 w-6 text-destructive" />
        </div>
        <p className="text-sm text-muted-foreground mb-4">{loadError}</p>
        <button onClick={() => void loadBudgets()} className="text-sm font-medium text-brand-foreground underline underline-offset-4 transition-colors">
          Intentar de nuevo
        </button>
      </div>
    )
  }

  const today = todayLocal()
  const renderBudget = (budget: Row<'budgets'>) => <BudgetPeriodRow key={budget.id} budget={budget} today={today}
    canEdit={canEdit} busy={actionLoading !== null || refreshing || active.loading || archived.loading} onEdit={setEditingBudget} onClone={setCloningFrom}
    onArchive={handleArchive} onRestore={handleUnarchive} onDelete={handleDelete} />

  return (
    <div className="budget-workspace periods-workspace">
      <header className="budget-page-header">
        <div><p className="budget-eyebrow">{groupName || 'Tu presupuesto'}</p><h1>Presupuestos</h1>
          <p className="budget-date-range mt-2">Organizá tus períodos y dale continuidad a tu presupuesto.</p>
        </div>
        {canEdit && <a href="#budget-create" className="budget-primary-action inline-flex items-center gap-2"><Plus className="size-4" aria-hidden="true" /> Nuevo período</a>}
      </header>
      {!loading && <dl className="periods-overview" aria-label="Resumen de períodos">
        <div><dt>Sin archivar</dt><dd className="amount">{active.total}</dd></div>
        <div><dt>En curso</dt><dd className="amount">{currentCount}</dd></div>
        <div><dt>Archivados</dt><dd className="amount">{archived.total}</dd></div>
      </dl>}
      <div className="periods-layout" data-editor={canEdit}>
        <div className="periods-lists">
          <section aria-labelledby="active-periods-title">
            <div className="budget-section-heading"><h2 id="active-periods-title">Tus períodos</h2><p className="budget-caption">Sin archivar</p></div>
            {loading ? <BudgetsSkeleton /> : activeBudgets.length === 0 ? <div className="periods-empty">
              <EmptyState art="presupuesto" title="No hay períodos activos" description={canEdit
                ? 'Creá un período para empezar a repartir tu presupuesto en sobres.'
                : 'Cuando un editor del grupo cree un período, lo verás acá.'} />
            </div> : <ul className="periods-list">{activeBudgets.map(renderBudget)}</ul>}
            {!loading && <PeriodPagination page={active} label="períodos" onLoad={() => void loadMore(false)} disabled={refreshing || actionLoading !== null} />}
          </section>
          {archived.total > 0 && <section className="periods-archive" aria-label="Períodos archivados">
            <button type="button" className="periods-archive-toggle" aria-expanded={archivedOpen} aria-controls="archived-periods" onClick={() => { setArchivedOpen(!archivedOpen); if (!archivedOpen && !archived.loaded) void loadMore(true) }}>
              <Archive className="size-4" aria-hidden="true" /><span>Archivados</span><span className="periods-count">{archived.total}</span>
              <ChevronDown className={`ml-auto size-4 transition-transform ${archivedOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <p className="budget-caption">Conservá tu historial y restaurá un período cuando lo necesités.</p>
            {archivedOpen && <div id="archived-periods" className="mt-4">
              {!archived.loaded && archived.loading ? <BudgetsSkeleton /> : <ul className="periods-list">{archivedBudgets.map(renderBudget)}</ul>}
              <PeriodPagination page={archived} label="archivados" onLoad={() => void loadMore(true)} disabled={refreshing || actionLoading !== null} />
            </div>}
          </section>}
        </div>
        {canEdit && <section id="budget-create" className="period-create" aria-labelledby="create-period-title" tabIndex={-1}>
          <div className="period-create-heading"><span className="budget-eyebrow">Un nuevo comienzo</span><h2 id="create-period-title">Crear período</h2>
            <p className="budget-caption">Definí las fechas y la frecuencia de tu presupuesto.</p>
          </div>
          <div className="period-create-content">
            <form
              action={formAction}
              onSubmit={event => {
                setClientError(null)
                const formData = new FormData(event.currentTarget)
                const start = formData.get('startDate') as string
                const end = formData.get('endDate') as string
                if (start && end && end <= start) {
                  event.preventDefault()
                  setClientError('La fecha fin debe ser posterior a la fecha inicio.')
                }
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="name">Nombre del período</Label>
                <Input id="name" name="name" placeholder="Ej: Diciembre 2026" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="frequency">Frecuencia</Label>
                <select id="frequency" name="frequency" required>
                  <option value="monthly">Mensual</option>
                  <option value="bi-weekly">Quincenal (Días 1 y 15)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="startDate">Fecha Inicio</Label>
                  <Input id="startDate" name="startDate" type="date" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="endDate">Fecha Fin</Label>
                  <Input id="endDate" name="endDate" type="date" required />
                </div>
              </div>

              {(clientError || state?.error) && (
                <p role="alert" className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{clientError || state?.error}</p>
              )}
              {state?.success && (
                <p role="status" className="text-sm surface-positive px-3 py-2 rounded-lg flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" /> {state.success}
                </p>
              )}

              <Button type="submit" className="budget-primary-action w-full" disabled={isPending}>
                {isPending ? 'Creando...' : 'Crear Período'}
              </Button>
            </form>
          </div>
          <p className="period-create-note"><Copy className="size-3.5" aria-hidden="true" /> También podés duplicar un período existente para copiar sus sobres.</p>
        </section>}
      </div>

      {/* Edit modal */}
      {editingBudget && (
        <BudgetPeriodDialog labelId="edit-budget-title" onDismiss={() => setEditingBudget(null)}>
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Pencil className="w-4 h-4" aria-hidden="true" /> <h2 id="edit-budget-title">Editar presupuesto</h2>
              </CardTitle>
              <CardDescription>
                Cambia el nombre, las fechas o la frecuencia. Los sobres y transacciones no se modifican.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={event => { event.preventDefault(); void handleUpdate(new FormData(event.currentTarget)) }} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="editName">Nombre</Label>
                  <Input id="editName" name="editName" required defaultValue={editingBudget.name} placeholder="Ej: Junio 2026" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="editStart">Inicio</Label>
                    <Input id="editStart" name="editStart" type="date" required defaultValue={editingBudget.start_date} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="editEnd">Fin</Label>
                    <Input id="editEnd" name="editEnd" type="date" required defaultValue={editingBudget.end_date} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="editFrequency">Frecuencia</Label>
                  <select id="editFrequency" name="editFrequency" required defaultValue={editingBudget.frequency} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm focus:border-ring focus:ring-3 focus:ring-ring/50 focus:outline-none">
                    <option value="monthly">Mensual</option>
                    <option value="bi-weekly">Quincenal (Días 1 y 15)</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1" disabled={editLoading}>
                    {editLoading ? 'Guardando...' : 'Guardar cambios'}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEditingBudget(null)}>
                    Cancelar
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </BudgetPeriodDialog>
      )}

      {/* Clone modal */}
      {cloningFrom && (
        <BudgetPeriodDialog labelId="clone-budget-title" onDismiss={() => setCloningFrom(null)}>
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Copy className="w-4 h-4" aria-hidden="true" /> <h2 id="clone-budget-title">Duplicar presupuesto</h2>
              </CardTitle>
              <CardDescription>
                Se copiarán los {cloningFrom.frequency === 'monthly' ? 'sobres mensuales' : 'sobres quincenales'} de &quot;{cloningFrom.name}&quot;
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={event => { event.preventDefault(); void handleClone(new FormData(event.currentTarget)) }} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="cloneName">Nombre del nuevo presupuesto</Label>
                  <Input id="cloneName" name="cloneName" required placeholder="Ej: Junio 2026" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="cloneStart">Inicio</Label>
                    <Input id="cloneStart" name="cloneStart" type="date" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cloneEnd">Fin</Label>
                    <Input id="cloneEnd" name="cloneEnd" type="date" required />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1" disabled={cloneLoading}>
                    {cloneLoading ? 'Creando...' : 'Crear con sobres'}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setCloningFrom(null)}>
                    Cancelar
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </BudgetPeriodDialog>
      )}
    </div>
  )
}


function PeriodPagination({ page, label, onLoad, disabled }: {
  page: { rows: unknown[]; total: number; loading: boolean; error: string | null }
  label: string; onLoad: () => void; disabled: boolean
}) {
  if (!page.total && !page.error) return null
  return <div className="periods-pagination">
    <p className="budget-caption" aria-live="polite">Mostrando {page.rows.length} de {page.total} {label}</p>
    {page.error && <p className="text-xs text-danger-foreground" role="alert">{page.error}</p>}
    {(page.rows.length < page.total || page.error) && <Button variant="outline" className="budget-secondary-action" onClick={onLoad} disabled={disabled || page.loading}>
      {page.loading ? 'Cargando…' : page.error ? `Reintentar cargar ${label}` : `Cargar más ${label}`}
    </Button>}
  </div>
}
