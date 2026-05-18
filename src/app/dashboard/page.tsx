'use client'

import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { logout } from '@/app/actions/auth'
import Link from 'next/link'
import { Wallet, TrendingUp, TrendingDown, ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { formatCurrency } from '@/utils/currency'

export default function DashboardPage() {
  const [loading, setLoading] = useState(true)
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)
  const [user, setUser] = useState<any>(null)
  const [activeBudget, setActiveBudget] = useState<any>(null)
  const [transactions, setTransactions] = useState<any[]>([])
  
  useEffect(() => {
    async function loadData() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUser(user)

      const { data: groupId } = await supabase.rpc('ensure_user_group')
      
      if (!groupId) {
        setLoading(false)
        return
      }

      // Fetch group settings
      const { data: groupData } = await supabase
        .from('family_groups')
        .select('currency, decimals')
        .eq('id', groupId)
        .single()
        
      if (groupData) {
        setCurrency(groupData.currency || 'USD')
        setDecimals(groupData.decimals ?? 2)
      }

      // Find active budget or latest budget
      const today = new Date().toISOString().split('T')[0]
      const { data: budgets } = await supabase
        .from('budgets')
        .select('*')
        .eq('group_id', groupId)
        .order('start_date', { ascending: false })
        .limit(1)

      const budget = budgets?.[0]
      setActiveBudget(budget)

      if (budget) {
        const { data: txs } = await supabase
          .from('transactions')
          .select('*, categories(name, color, type)')
          .eq('budget_id', budget.id)
        
        setTransactions(txs || [])
      }
      setLoading(false)
    }
    loadData()
  }, [])

  if (loading) {
    return <div className="p-8 text-center text-zinc-500">Cargando tu presupuesto...</div>
  }

  // Safe to Spend Calculation
  let totalIncome = 0
  let totalExpense = 0
  
  transactions.forEach(t => {
    const amt = typeof t.amount === 'string' ? parseFloat(t.amount) : t.amount
    if (t.type === 'income') totalIncome += amt
    if (t.type === 'expense') totalExpense += amt
  })

  const availableBalance = totalIncome - totalExpense

  let safeToSpend = 0
  let remainingDays = 0

  if (activeBudget) {
    const today = new Date()
    const endDate = new Date(activeBudget.end_date)
    // Add 1 to include today
    remainingDays = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 3600 * 24))
    if (remainingDays < 1) remainingDays = 1
    
    safeToSpend = availableBalance / remainingDays
  }

  // Chart Data Preparation
  const expensesByCategory = transactions
    .filter(t => t.type === 'expense')
    .reduce((acc, t) => {
      const catName = t.categories?.name || 'Sin categoría'
      const color = t.categories?.color || '#888888'
      const amt = typeof t.amount === 'string' ? parseFloat(t.amount) : t.amount
      if (!acc[catName]) {
        acc[catName] = { name: catName, value: 0, color }
      }
      acc[catName].value += amt
      return acc
    }, {} as Record<string, any>)

  const pieData: { name: string; value: number; color: string }[] = Object.values(expensesByCategory)

  const barData = [
    { name: 'Ingresos', amount: totalIncome, fill: '#10b981' },
    { name: 'Gastos', amount: totalExpense, fill: '#ef4444' }
  ]

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-zinc-100">
        <div>
          <h1 className="text-xl font-bold">¡Hola de nuevo!</h1>
          <p className="text-xs text-zinc-500">{user?.email}</p>
        </div>
        <div className="flex space-x-2">
          <Link href="/dashboard/budgets">
            <Button variant="outline" size="sm">Mis Presupuestos</Button>
          </Link>
          <form action={logout}>
            <Button variant="ghost" size="sm" type="submit">Salir</Button>
          </form>
        </div>
      </div>

      {!activeBudget ? (
        <Card className="bg-zinc-900 text-white border-0">
          <CardHeader>
            <CardTitle>Sin Presupuesto Activo</CardTitle>
            <CardDescription className="text-zinc-400">No hay un período configurado para la fecha actual.</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/dashboard/budgets">
              <Button className="bg-white text-black hover:bg-zinc-200">
                Crear Presupuesto <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Safe-to-Spend Widget */}
          <Card className="bg-gradient-to-br from-zinc-900 to-black text-white shadow-xl border-0 overflow-hidden relative">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Wallet className="w-32 h-32" />
            </div>
            <CardContent className="p-6">
              <div className="space-y-1">
                <p className="text-sm text-zinc-400 font-medium uppercase tracking-wider">Límite Diario Seguro (Safe-to-Spend)</p>
                <div className="flex items-end space-x-2">
                  <h2 className="text-5xl font-bold">{formatCurrency(safeToSpend, currency, decimals)}</h2>
                  <span className="mb-2 text-zinc-400">/ día</span>
                </div>
              </div>
              <div className="mt-8 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-zinc-400">Balance Disponible</p>
                  <p className="text-lg font-semibold">{formatCurrency(availableBalance, currency, decimals)}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Días Restantes</p>
                  <p className="text-lg font-semibold">{remainingDays} días</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 gap-4">
            <Card>
              <CardContent className="p-4 flex items-center space-x-4">
                <div className="p-3 bg-green-100 text-green-600 rounded-full">
                  <TrendingUp className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-zinc-500 font-medium">Ingresos</p>
                  <p className="text-lg font-bold">{formatCurrency(totalIncome, currency, decimals)}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4 flex items-center space-x-4">
                <div className="p-3 bg-red-100 text-red-600 rounded-full">
                  <TrendingDown className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-zinc-500 font-medium">Gastos</p>
                  <p className="text-lg font-bold">{formatCurrency(totalExpense, currency, decimals)}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Flujo de Caja</CardTitle>
              </CardHeader>
              <CardContent className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} />
                    <Tooltip cursor={{fill: 'transparent'}} formatter={(value: any) => formatCurrency(value, currency, decimals)} />
                    <Bar dataKey="amount" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Distribución de Gastos</CardTitle>
              </CardHeader>
              <CardContent className="h-[250px]">
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: any) => formatCurrency(value, currency, decimals)} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-zinc-500 text-sm">
                    No hay gastos para graficar
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
