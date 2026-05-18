'use client'

import { useState, useEffect, useActionState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createSavingsGoal } from '@/app/actions/savings'
import { Target, Calculator, CalendarClock, TrendingUp, CheckCircle } from 'lucide-react'
import { formatCurrency } from '@/utils/currency'

export default function SavingsPage() {
  const [state, formAction, isPending] = useActionState(createSavingsGoal, null)
  const [mode, setMode] = useState<1 | 2>(1)
  const [targetAmount, setTargetAmount] = useState<number>(0)
  const [frequency, setFrequency] = useState<'monthly' | 'bi-weekly'>('monthly')
  const [deadline, setDeadline] = useState<string>('')
  const [periodicCapacity, setPeriodicCapacity] = useState<number>(0)
  const [calculatedQuota, setCalculatedQuota] = useState<number>(0)
  const [calculatedDate, setCalculatedDate] = useState<string>('')
  const [goals, setGoals] = useState<any[]>([])
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)

  async function loadGoals() {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: groupId } = await supabase.rpc('ensure_user_group')
      if (groupId) {
        const { data: groupData } = await supabase
          .from('family_groups')
          .select('currency, decimals')
          .eq('id', groupId)
          .single()
        
        if (groupData) {
          setCurrency(groupData.currency || 'USD')
          setDecimals(groupData.decimals ?? 2)
        }

        const { data } = await supabase
          .from('savings_goals')
          .select('*')
          .eq('group_id', groupId)
          .order('created_at', { ascending: false })
        setGoals(data || [])
      }
    }

  useEffect(() => { loadGoals() }, [])
  useEffect(() => { if (state?.success) loadGoals() }, [state])

  // Live Math Calculation
  useEffect(() => {
    if (mode === 1 && targetAmount > 0 && deadline) {
      const today = new Date()
      const targetDate = new Date(deadline)
      if (targetDate > today) {
        const diffTime = Math.abs(targetDate.getTime() - today.getTime())
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
        let periods = frequency === 'monthly' ? diffDays / 30 : diffDays / 15
        if (periods < 1) periods = 1
        setCalculatedQuota(targetAmount / periods)
      } else {
        setCalculatedQuota(0)
      }
    } else if (mode === 2 && targetAmount > 0 && periodicCapacity > 0) {
      const periodsRequired = targetAmount / periodicCapacity
      const daysRequired = frequency === 'monthly' ? periodsRequired * 30 : periodsRequired * 15
      const targetDate = new Date()
      targetDate.setDate(targetDate.getDate() + daysRequired)
      setCalculatedDate(targetDate.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' }))
    }
  }, [mode, targetAmount, deadline, periodicCapacity, frequency])

  return (
    <div className="space-y-6">
      <h2 className="text-3xl font-bold flex items-center gap-2"><Target className="w-8 h-8 text-black" /> Planificador de Ahorros</h2>
      
      <div className="grid md:grid-cols-2 gap-6">
        <Card className="shadow-lg border-0 bg-white">
          <CardHeader>
            <CardTitle>Nueva Meta Inteligente</CardTitle>
            <CardDescription>Usa nuestras calculadoras para planear tus ahorros</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={formAction} className="space-y-6">
              <input type="hidden" name="mode" value={mode} />
              
              <div className="flex bg-zinc-100 p-1 rounded-lg">
                <button type="button" onClick={() => setMode(1)}
                  className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${mode === 1 ? 'bg-white shadow-sm text-black' : 'text-zinc-500 hover:text-black'}`}>
                  Modo 1: Calcular Cuota
                </button>
                <button type="button" onClick={() => setMode(2)}
                  className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${mode === 2 ? 'bg-white shadow-sm text-black' : 'text-zinc-500 hover:text-black'}`}>
                  Modo 2: Calcular Tiempo
                </button>
              </div>

              <div className="space-y-2">
                <Label htmlFor="name">Motivo / Nombre de la Meta</Label>
                <Input id="name" name="name" required placeholder="Ej: Vacaciones a Cancún" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="targetAmount">Monto Objetivo ($)</Label>
                  <Input id="targetAmount" name="targetAmount" type="number" min="1" required placeholder="50000"
                    onChange={(e) => setTargetAmount(Number(e.target.value))} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="frequency">Ahorro de forma...</Label>
                  <select id="frequency" name="frequency" className="flex h-10 w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm" required
                    onChange={(e) => setFrequency(e.target.value as any)}>
                    <option value="monthly">Mensual</option>
                    <option value="bi-weekly">Quincenal</option>
                  </select>
                </div>
              </div>

              {mode === 1 ? (
                <div className="space-y-2 p-4 bg-zinc-50 border rounded-lg">
                  <Label htmlFor="deadline" className="flex items-center gap-1"><CalendarClock className="w-4 h-4"/> Fecha Límite</Label>
                  <Input id="deadline" name="deadline" type="date" required={mode === 1}
                    onChange={(e) => setDeadline(e.target.value)} />
                  <p className="text-xs text-zinc-500 mt-2">Dinos cuándo necesitas el dinero y calcularemos cuánto debes separar por período.</p>
                </div>
              ) : (
                <div className="space-y-2 p-4 bg-zinc-50 border rounded-lg">
                  <Label htmlFor="periodicCapacity" className="flex items-center gap-1"><TrendingUp className="w-4 h-4"/> Capacidad de Ahorro ($)</Label>
                  <Input id="periodicCapacity" name="periodicCapacity" type="number" min="1" required={mode === 2} placeholder="Ej: 2000"
                    onChange={(e) => setPeriodicCapacity(Number(e.target.value))} />
                  <p className="text-xs text-zinc-500 mt-2">Dinos cuánto puedes ahorrar por período y calcularemos cuándo alcanzarás tu meta.</p>
                </div>
              )}

              {state?.error && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{state.error}</div>
              )}
              {state?.success && (
                <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" /> {state.success}
                </div>
              )}

              <Button type="submit" className="w-full bg-black text-white hover:bg-zinc-800" disabled={isPending}>
                {isPending ? 'Guardando...' : 'Guardar Meta'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="bg-gradient-to-br from-indigo-900 to-black text-white border-0 shadow-xl relative overflow-hidden">
            <Calculator className="absolute right-[-20px] bottom-[-20px] w-48 h-48 opacity-10" />
            <CardHeader>
              <CardTitle className="text-xl">Proyección en Vivo</CardTitle>
            </CardHeader>
            <CardContent>
              {targetAmount === 0 ? (
                <p className="text-indigo-200">Llena los datos a la izquierda para ver la proyección matemática.</p>
              ) : mode === 1 ? (
                <div className="space-y-4">
                  <p className="text-indigo-200">Para alcanzar {formatCurrency(targetAmount, currency, decimals)} antes de tu fecha límite, deberás ahorrar exactamente:</p>
                  <div className="flex items-end gap-2">
                    <span className="text-5xl font-black text-green-400">
                      {formatCurrency(calculatedQuota, currency, decimals)}
                    </span>
                    <span className="mb-2 text-indigo-300">/ {frequency === 'monthly' ? 'mes' : 'quincena'}</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-indigo-200">Ahorrando {formatCurrency(periodicCapacity, currency, decimals)} cada {frequency === 'monthly' ? 'mes' : 'quincena'}, alcanzarás tu meta de {formatCurrency(targetAmount, currency, decimals)} aproximadamente el:</p>
                  <div className="text-4xl font-black text-amber-400">
                    {calculatedDate || '...'}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader>
              <CardTitle>Mis Metas Guardadas</CardTitle>
            </CardHeader>
            <CardContent>
              {goals.length === 0 ? (
                <p className="text-sm text-zinc-500">Aún no has guardado metas de ahorro.</p>
              ) : (
                <ul className="space-y-3">
                  {goals.map(g => {
                    const target = typeof g.target_amount === 'string' ? parseFloat(g.target_amount) : g.target_amount
                    return (
                      <li key={g.id} className="p-3 bg-zinc-50 border rounded-lg">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold">{g.name}</span>
                          <span className="text-xs bg-indigo-100 text-indigo-700 px-2 py-1 rounded">
                            Modo {g.mode}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-500 mt-1">
                          Objetivo: {formatCurrency(target, currency, decimals)} •{' '}
                          {g.frequency === 'monthly' ? 'Mensual' : 'Quincenal'}
                          {g.deadline && ` • Fecha límite: ${g.deadline}`}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
