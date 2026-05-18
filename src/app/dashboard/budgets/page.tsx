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
      <h2 className="text-3xl font-bold">Mis Presupuestos</h2>
      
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
                <select id="frequency" name="frequency" className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm" required>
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
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{state.error}</div>
              )}
              {state?.success && (
                <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" /> {state.success}
                </div>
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
                    <Link href={`/dashboard/budgets/${b.id}`} className="flex flex-col p-3 bg-zinc-50 rounded-lg border hover:border-zinc-400 hover:bg-zinc-100 transition-colors group">
                      <div className="flex justify-between items-center mb-1">
                        <span className="font-semibold">{b.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-xs uppercase bg-black text-white px-2 py-1 rounded">{b.frequency === 'monthly' ? 'Mensual' : 'Quincenal'}</span>
                          <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-black transition-colors" />
                        </div>
                      </div>
                      <div className="flex items-center text-xs text-zinc-500">
                        <Calendar className="w-3 h-3 mr-1" />
                        {b.start_date} a {b.end_date}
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
