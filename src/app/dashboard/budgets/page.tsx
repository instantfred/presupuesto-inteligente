'use client'

import { useActionState, useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createBudget } from '@/app/actions/budgets'
import { Calendar, CheckCircle, ChevronRight } from 'lucide-react'
import Link from 'next/link'

export default function BudgetsPage() {
  const [state, formAction, isPending] = useActionState(createBudget, null)
  const [budgets, setBudgets] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  async function loadBudgets() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: groupId } = await supabase.rpc('ensure_user_group')

    if (groupId) {
      const { data } = await supabase
        .from('budgets')
        .select('*')
        .eq('group_id', groupId)
        .order('start_date', { ascending: false })
      setBudgets(data || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    loadBudgets()
  }, [])

  // Reload list when action succeeds
  useEffect(() => {
    if (state?.success) {
      loadBudgets()
    }
  }, [state])

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">Mis Presupuestos</h2>
      
      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Crear Presupuesto</CardTitle>
            <CardDescription>Define el período de tu presupuesto</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={formAction} className="space-y-4">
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

              {state?.error && (
                <p className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{state.error}</p>
              )}
              {state?.success && (
                <p className="text-sm text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" /> {state.success}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={isPending}>
                {isPending ? 'Creando...' : 'Crear Período'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Historial de Presupuestos</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-zinc-500 text-center py-4">Cargando...</p>
            ) : budgets.length === 0 ? (
              <p className="text-sm text-zinc-500 text-center py-4">No tienes presupuestos activos.</p>
            ) : (
              <ul className="space-y-3">
                {budgets.map(b => (
                  <li key={b.id}>
                    <Link href={`/dashboard/budgets/${b.id}`} className="flex items-center justify-between p-3.5 rounded-xl border border-border/60 hover:border-border hover:bg-secondary/50 transition-all group">
                      <div>
                        <span className="font-medium text-sm">{b.name}</span>
                        <span className="flex items-center text-xs text-muted-foreground mt-0.5">
                          <Calendar className="w-3 h-3 mr-1.5" />
                          {b.start_date} — {b.end_date}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[11px] font-medium uppercase text-muted-foreground bg-secondary px-2 py-0.5 rounded-md">{b.frequency === 'monthly' ? 'Mensual' : 'Quincenal'}</span>
                        <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-foreground transition-colors" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
