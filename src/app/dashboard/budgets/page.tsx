'use client'

import type { Row } from '@/types/database'

import { useActionState, useEffect, useState, useCallback } from 'react'
import { requireAuth } from '@/utils/auth-guard'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createBudget, updateBudget, archiveBudget, unarchiveBudget, deleteBudget, cloneBudget } from '@/app/actions/budgets'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'
import { withTimeout, TimeoutError } from '@/utils/with-timeout'
import {
  Calendar,
  CheckCircle,
  ChevronRight,
  Archive,
  ArchiveRestore,
  Trash2,
  ChevronDown,
  Copy,
  FileText,
  Pencil,
} from 'lucide-react'
import Link from 'next/link'
import { BudgetsSkeleton } from '@/components/skeletons'
import { EmptyState } from '@/components/empty-state'
import { useMyRole } from '@/hooks/use-my-role'

export default function BudgetsPage() {

  const { canEdit } = useMyRole()
  const [budgets, setBudgets] = useState<Row<'budgets'>[]>([])
  const [loading, setLoading] = useState(true)
  const [archivedOpen, setArchivedOpen] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const confirm = useConfirm()
  const { toast } = useToast()

  const [loadError, setLoadError] = useState<string | null>(null)
  const [clientError, setClientError] = useState<string | null>(null)
  const [cloningFrom, setCloningFrom] = useState<Row<'budgets'> | null>(null)
  const [cloneLoading, setCloneLoading] = useState(false)
  const [editingBudget, setEditingBudget] = useState<Row<'budgets'> | null>(null)
  const [editLoading, setEditLoading] = useState(false)

  const loadBudgets = useCallback(() => requireAuth().then(async (user) => {
    if (!user) return
    try {
      await withTimeout((async () => {
        const supabase = createClient()
        setLoadError(null)

        const { data: groupId, error: groupError } = await supabase.rpc('ensure_user_group')
        if (groupError || !groupId) throw new Error('No se pudo cargar el presupuesto')
        const { data } = await fetchAllRows((from, to) => supabase.from('budgets').select('*').eq('group_id', groupId).order('start_date', { ascending: false }).order('id').range(from, to))
        setBudgets(data)
      })())
    } catch (e) {
      setLoadError(e instanceof TimeoutError
        ? 'La conexión está tardando demasiado. Revisa tu internet e intenta de nuevo.'
        : 'Error al cargar los presupuestos.')
    } finally {
      setLoading(false)
    }
  }), [])

  const [state, formAction, isPending] = useActionState(async (previous: unknown, form: FormData) => {
    const result = await createBudget(previous, form)
    if (result.success) await loadBudgets()
    return result
  }, null)

  useEffect(() => {
    loadBudgets()
  }, [loadBudgets])

  const activeBudgets = budgets.filter(b => !b.archived)
  const archivedBudgets = budgets.filter(b => b.archived)

  async function handleArchive(budget: Row<'budgets'>) {
    const ok = await confirm({
      title: 'Archivar presupuesto',
      description: `¿Archivar "${budget.name}"? No aparecerá en el dashboard ni en los selectores, pero podrás restaurarlo después.`,
      confirmLabel: 'Archivar',
    })
    if (!ok) return

    setActionLoading(budget.id)
    const prev = budgets
    setBudgets(p => p.map(b => b.id === budget.id ? { ...b, archived: true } : b))
    const result = await archiveBudget(budget.id)
    if (result.error) { setBudgets(prev); toast(result.error, 'error') }
    else toast('Presupuesto archivado')
    setActionLoading(null)
  }

  async function handleUnarchive(budget: Row<'budgets'>) {
    setActionLoading(budget.id)
    const prev = budgets
    setBudgets(p => p.map(b => b.id === budget.id ? { ...b, archived: false } : b))
    const result = await unarchiveBudget(budget.id)
    if (result.error) { setBudgets(prev); toast(result.error, 'error') }
    else toast('Presupuesto restaurado')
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
    const prev = budgets
    setBudgets(p => p.filter(b => b.id !== budget.id))
    const result = await deleteBudget(budget.id)
    if (result.error) { setBudgets(prev); toast(result.error, 'error') }
    else toast('Presupuesto eliminado')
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

  function BudgetItem({ budget, archived = false }: { budget: Row<'budgets'>; archived?: boolean }) {
    const isLoading = actionLoading === budget.id
    return (
      <li className={`group animate-fade-in ${archived ? 'opacity-60' : ''}`}>
        <div className="flex items-center gap-2 p-3.5 rounded-xl border border-border/60 hover:border-border hover:bg-secondary/50 pressable">
          <Link href={`/dashboard/envelopes?budget=${budget.id}`} className="flex-1 min-w-0">
            <span className="font-medium text-sm">{budget.name}</span>
            <span className="flex items-center text-xs text-muted-foreground mt-0.5">
              <Calendar className="w-3 h-3 mr-1.5" />
              {budget.start_date} — {budget.end_date}
            </span>
          </Link>
          <span className="text-[11px] font-medium uppercase text-muted-foreground bg-secondary px-2 py-0.5 rounded-md shrink-0 hidden sm:block">
            {budget.frequency === 'monthly' ? 'Mensual' : 'Quincenal'}
          </span>

          {/* Actions */}
          <div className="flex items-center gap-1 shrink-0">
            {archived ? (
              <>
                {canEdit && (<>
                <button
                  onClick={() => handleUnarchive(budget)}
                  disabled={isLoading}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                  title="Restaurar"
                >
                  <ArchiveRestore className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleDelete(budget)}
                  disabled={isLoading}
                  className="p-1.5 rounded-lg text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition-colors"
                  title="Eliminar permanentemente"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                </>)}
              </>
            ) : (
              <>
                <Link
                  href={`/dashboard/budgets/${budget.id}/report`}
                  className="p-1.5 rounded-lg text-muted-foreground/40 hover:text-foreground hover:bg-secondary transition-colors md:opacity-0 md:group-hover:opacity-100"
                  title="Ver reporte"
                >
                  <FileText className="h-4 w-4" />
                </Link>
                {canEdit && (<>
                <button
                  onClick={() => setEditingBudget(budget)}
                  disabled={isLoading}
                  className="p-1.5 rounded-lg text-muted-foreground/40 hover:text-foreground hover:bg-secondary transition-colors md:opacity-0 md:group-hover:opacity-100"
                  title="Editar"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setCloningFrom(budget)}
                  disabled={isLoading}
                  className="p-1.5 rounded-lg text-muted-foreground/40 hover:text-foreground hover:bg-secondary transition-colors md:opacity-0 md:group-hover:opacity-100"
                  title="Duplicar"
                >
                  <Copy className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleArchive(budget)}
                  disabled={isLoading}
                  className="p-1.5 rounded-lg text-muted-foreground/40 hover:text-foreground hover:bg-secondary transition-colors md:opacity-0 md:group-hover:opacity-100"
                  title="Archivar"
                >
                  <Archive className="h-4 w-4" />
                </button>
                </>)}
                <Link href={`/dashboard/envelopes?budget=${budget.id}`}>
                  <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-foreground transition-colors" />
                </Link>
              </>
            )}
          </div>
        </div>
      </li>
    )
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <Calendar className="h-6 w-6 text-destructive" />
        </div>
        <p className="text-sm text-muted-foreground mb-4">{loadError}</p>
        <button onClick={() => { setLoading(true); loadBudgets() }} className="text-sm font-medium text-brand-foreground underline underline-offset-4 transition-colors">
          Intentar de nuevo
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">Mis Presupuestos</h2>

      <div className={`grid gap-6 ${canEdit ? 'md:grid-cols-2' : ''}`}>
        {canEdit && (
        <Card>
          <CardHeader>
            <CardTitle>Crear Presupuesto</CardTitle>
            <CardDescription>Define el período de tu presupuesto</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              action={(formData) => {
                setClientError(null)
                const start = formData.get('startDate') as string
                const end = formData.get('endDate') as string
                if (start && end && end <= start) {
                  setClientError('La fecha fin debe ser posterior a la fecha inicio.')
                  return
                }
                formAction(formData)
              }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="name">Nombre (Ej: Mayo 2026)</Label>
                <Input id="name" name="name" required />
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
                <p className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{clientError || state?.error}</p>
              )}
              {state?.success && (
                <p className="text-sm surface-positive px-3 py-2 rounded-lg flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" /> {state.success}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={isPending}>
                {isPending ? 'Creando...' : 'Crear Período'}
              </Button>
            </form>
          </CardContent>
        </Card>
        )}

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Presupuestos Activos</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <BudgetsSkeleton />
              ) : activeBudgets.length === 0 ? (
                <EmptyState
                  art="presupuesto"
                  className="py-4"
                  title="No hay períodos activos"
                  description={canEdit
                    ? 'Creá uno arriba y empezá a repartirlo en sobres.'
                    : 'Cuando un editor del grupo cree un período, lo verás acá.'}
                />
              ) : (
                <ul className="space-y-2">
                  {activeBudgets.map(b => (
                    <BudgetItem key={b.id} budget={b} />
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Archived section */}
          {archivedBudgets.length > 0 && (
            <Card>
              <CardHeader className="cursor-pointer" onClick={() => setArchivedOpen(!archivedOpen)}>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Archive className="h-4 w-4 text-muted-foreground" />
                    Archivados
                    <span className="text-xs font-normal text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                      {archivedBudgets.length}
                    </span>
                  </CardTitle>
                  <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${archivedOpen ? 'rotate-180' : ''}`} />
                </div>
              </CardHeader>
              {archivedOpen && (
                <CardContent className="pt-0">
                  <ul className="space-y-2">
                    {archivedBudgets.map(b => (
                      <BudgetItem key={b.id} budget={b} archived />
                    ))}
                  </ul>
                </CardContent>
              )}
            </Card>
          )}
        </div>
      </div>

      {/* Edit modal */}
      {editingBudget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setEditingBudget(null)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <Card className="relative z-10 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Pencil className="w-4 h-4" /> Editar presupuesto
              </CardTitle>
              <CardDescription>
                Cambia el nombre, las fechas o la frecuencia. Los sobres y transacciones no se modifican.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={handleUpdate} className="space-y-4">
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
        </div>
      )}

      {/* Clone modal */}
      {cloningFrom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setCloningFrom(null)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <Card className="relative z-10 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Copy className="w-4 h-4" /> Duplicar presupuesto
              </CardTitle>
              <CardDescription>
                Se copiarán los {cloningFrom.frequency === 'monthly' ? 'sobres mensuales' : 'sobres quincenales'} de &quot;{cloningFrom.name}&quot;
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={handleClone} className="space-y-4">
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
        </div>
      )}
    </div>
  )
}
