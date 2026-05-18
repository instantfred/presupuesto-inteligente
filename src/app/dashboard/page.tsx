'use client'

import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import Link from 'next/link'
import { Wallet, TrendingUp, TrendingDown, ArrowRight, Calendar, AlertTriangle, CheckCircle2, Trash2, ChevronDown } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts'
import { formatCurrency } from '@/utils/currency'
import { upsertEnvelope, deleteEnvelope } from '@/app/actions/envelopes'

type Category = {
  id: string
  name: string
  color: string
  icon: string | null
  type: string
  parent_id: string | null
}

type Envelope = {
  id: string
  category_id: string
  assigned_amount: number
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true)
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)
  const [activeBudget, setActiveBudget] = useState<any>(null)
  const [budgets, setBudgets] = useState<any[]>([])
  const [transactions, setTransactions] = useState<any[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [envelopes, setEnvelopes] = useState<Envelope[]>([])
  const [editingAmounts, setEditingAmounts] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [budgetSelectorOpen, setBudgetSelectorOpen] = useState(false)

  async function loadData(budgetId?: string) {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data: groupId } = await supabase.rpc('ensure_user_group')

    if (!groupId) {
      setLoading(false)
      return
    }

    const { data: groupData } = await supabase
      .from('family_groups')
      .select('currency, decimals')
      .eq('id', groupId)
      .single()

    if (groupData) {
      setCurrency(groupData.currency || 'USD')
      setDecimals(groupData.decimals ?? 2)
    }

    const { data: allBudgets } = await supabase
      .from('budgets')
      .select('*')
      .eq('group_id', groupId)
      .order('start_date', { ascending: false })

    setBudgets(allBudgets || [])

    const budget = budgetId
      ? allBudgets?.find(b => b.id === budgetId)
      : allBudgets?.[0]

    setActiveBudget(budget ?? null)

    if (budget) {
      const [txsResult, catsResult, envsResult] = await Promise.all([
        supabase
          .from('transactions')
          .select('*, categories(name, color, type, icon)')
          .eq('budget_id', budget.id),
        supabase
          .from('categories')
          .select('*')
          .eq('group_id', groupId)
          .order('name'),
        supabase
          .from('budget_envelopes')
          .select('*')
          .eq('budget_id', budget.id),
      ])

      setTransactions(txsResult.data || [])
      setCategories(catsResult.data || [])
      setEnvelopes(envsResult.data || [])
    } else {
      setTransactions([])
      setCategories([])
      setEnvelopes([])
    }

    setLoading(false)
  }

  useEffect(() => { loadData() }, [])

  function switchBudget(budgetId: string) {
    setLoading(true)
    setBudgetSelectorOpen(false)
    loadData(budgetId)
  }

  async function handleSaveEnvelope(categoryId: string) {
    const amount = editingAmounts[categoryId]
    if (amount === undefined || amount === '' || !activeBudget) return

    setSavingId(categoryId)
    const formData = new FormData()
    formData.set('budgetId', activeBudget.id)
    formData.set('categoryId', categoryId)
    formData.set('assignedAmount', amount)

    const result = await upsertEnvelope(null, formData)
    if (result.success) {
      await loadData(activeBudget.id)
      setEditingAmounts(prev => {
        const next = { ...prev }
        delete next[categoryId]
        return next
      })
    }
    setSavingId(null)
  }

  async function handleDeleteEnvelope(envelopeId: string) {
    if (!activeBudget) return
    if (!window.confirm('¿Eliminar este sobre? El monto asignado se liberará.')) return
    await deleteEnvelope(envelopeId, activeBudget.id)
    await loadData(activeBudget.id)
  }

  if (loading) {
    return <div className="p-8 text-center text-zinc-500">Cargando tu presupuesto...</div>
  }

  // Calculations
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
    remainingDays = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 3600 * 24))
    if (remainingDays < 1) remainingDays = 1
    safeToSpend = availableBalance / remainingDays
  }

  // Envelope calculations
  const expenseSubcategories = categories.filter(c => c.type === 'expense' && c.parent_id !== null)
  const expenseParents = categories.filter(c => c.type === 'expense' && c.parent_id === null)
  const envelopeMap = new Map(envelopes.map(e => [e.category_id, e]))

  function getSpent(categoryId: string) {
    return transactions
      .filter(t => t.type === 'expense' && t.category_id === categoryId)
      .reduce((sum, t) => sum + (typeof t.amount === 'string' ? parseFloat(t.amount) : t.amount), 0)
  }

  const totalAssigned = envelopes.reduce((sum, e) => {
    const amt = typeof e.assigned_amount === 'string' ? parseFloat(e.assigned_amount as any) : e.assigned_amount
    return sum + amt
  }, 0)
  const unassigned = totalIncome - totalAssigned

  // Chart data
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

  return (
    <div className="space-y-6">
      {/* Budget period selector */}
      {!activeBudget ? (
        <Card className="bg-zinc-900 text-white border-0">
          <CardHeader>
            <CardTitle>Sin Presupuesto Activo</CardTitle>
            <CardDescription className="text-zinc-400">Crea un período para empezar a asignar sobres.</CardDescription>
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
          {/* Period header with switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="relative">
              <button
                onClick={() => setBudgetSelectorOpen(!budgetSelectorOpen)}
                className="flex items-center gap-2 hover:opacity-80 transition-opacity"
              >
                <h1 className="text-2xl font-bold">{activeBudget.name}</h1>
                {budgets.length > 1 && <ChevronDown className="w-5 h-5 text-zinc-400" />}
              </button>
              <p className="text-sm text-zinc-500 flex items-center gap-1 mt-0.5">
                <Calendar className="w-3 h-3" />
                {activeBudget.start_date} a {activeBudget.end_date}
                <span className="ml-2 text-xs bg-zinc-200 px-2 py-0.5 rounded">
                  {remainingDays} días restantes
                </span>
              </p>

              {budgetSelectorOpen && budgets.length > 1 && (
                <div
                  className="absolute top-full left-0 mt-2 bg-white border rounded-lg shadow-lg z-20 w-64"
                >
                  {budgets.map(b => (
                    <button
                      key={b.id}
                      onClick={() => switchBudget(b.id)}
                      className={`w-full text-left px-4 py-3 hover:bg-zinc-50 first:rounded-t-lg last:rounded-b-lg transition-colors ${
                        b.id === activeBudget.id ? 'bg-zinc-100 font-medium' : ''
                      }`}
                    >
                      <span className="text-sm">{b.name}</span>
                      <span className="block text-xs text-zinc-400">{b.start_date} a {b.end_date}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Link href="/dashboard/budgets">
              <Button variant="outline" size="sm">Gestionar períodos</Button>
            </Link>
          </div>

          {/* Close dropdown on outside click */}
          {budgetSelectorOpen && (
            <div className="fixed inset-0 z-10" onClick={() => setBudgetSelectorOpen(false)} />
          )}

          {/* Safe-to-Spend + Summary */}
          <Card className="bg-gradient-to-br from-zinc-900 to-black text-white shadow-xl border-0 overflow-hidden relative">
            <div className="absolute top-0 right-0 p-6 opacity-10">
              <Wallet className="w-32 h-32" />
            </div>
            <CardContent className="p-6">
              <div className="space-y-1">
                <p className="text-sm text-zinc-400 font-medium uppercase tracking-wider">Límite Diario Seguro</p>
                <div className="flex items-end space-x-2">
                  <h2 className="text-5xl font-bold">{formatCurrency(safeToSpend, currency, decimals)}</h2>
                  <span className="mb-2 text-zinc-400">/ día</span>
                </div>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-zinc-400">Balance</p>
                  <p className="text-lg font-semibold">{formatCurrency(availableBalance, currency, decimals)}</p>
                </div>
                <div>
                  <p className="text-xs text-green-400">Ingresos</p>
                  <p className="text-lg font-semibold">{formatCurrency(totalIncome, currency, decimals)}</p>
                </div>
                <div>
                  <p className="text-xs text-red-400">Gastos</p>
                  <p className="text-lg font-semibold">{formatCurrency(totalExpense, currency, decimals)}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Envelopes Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Sobres</h2>
              {envelopes.length > 0 && (
                <span className={`text-sm font-medium px-3 py-1 rounded-full ${
                  unassigned < 0 ? 'bg-red-100 text-red-700'
                  : unassigned === 0 ? 'bg-green-100 text-green-700'
                  : 'bg-amber-100 text-amber-700'
                }`}>
                  {unassigned === 0 ? 'Todo asignado' : `${formatCurrency(unassigned, currency, decimals)} sin asignar`}
                </span>
              )}
            </div>

            {totalIncome === 0 && (
              <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 text-amber-700 text-sm rounded-lg">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                <span>Registra un ingreso para empezar a asignar sobres. <Link href="/dashboard/transactions/new" className="underline font-medium">Agregar ingreso</Link></span>
              </div>
            )}

            {expenseSubcategories.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-center">
                  <Wallet className="w-10 h-10 mx-auto text-zinc-300 mb-2" />
                  <p className="text-sm text-zinc-500 mb-3">Crea subcategorías de gasto para asignar sobres.</p>
                  <Link href="/dashboard/categories">
                    <Button variant="outline" size="sm">Ir a categorías</Button>
                  </Link>
                </CardContent>
              </Card>
            ) : (
              expenseParents.map(parent => {
                const children = expenseSubcategories.filter(c => c.parent_id === parent.id)
                if (children.length === 0) return null

                const parentAssigned = children.reduce((sum, c) => {
                  const env = envelopeMap.get(c.id)
                  if (!env) return sum
                  return sum + (typeof env.assigned_amount === 'string' ? parseFloat(env.assigned_amount as any) : env.assigned_amount)
                }, 0)
                const parentSpent = children.reduce((sum, c) => sum + getSpent(c.id), 0)

                return (
                  <Card key={parent.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: parent.color }} />
                          {parent.icon && <span>{parent.icon}</span>}
                          {parent.name}
                        </CardTitle>
                        <span className="text-xs text-zinc-400">
                          {formatCurrency(parentSpent, currency, decimals)} / {formatCurrency(parentAssigned, currency, decimals)}
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {children.map(sub => {
                        const envelope = envelopeMap.get(sub.id)
                        const assigned = envelope
                          ? (typeof envelope.assigned_amount === 'string' ? parseFloat(envelope.assigned_amount as any) : envelope.assigned_amount)
                          : 0
                        const spent = getSpent(sub.id)
                        const available = assigned - spent
                        const percentage = assigned > 0 ? Math.min((spent / assigned) * 100, 100) : 0
                        const isEditing = editingAmounts[sub.id] !== undefined
                        const isOver = available < 0

                        let barColor = 'bg-green-500'
                        if (percentage >= 100) barColor = 'bg-red-500'
                        else if (percentage >= 80) barColor = 'bg-amber-500'

                        return (
                          <div key={sub.id} className="border rounded-lg p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                {sub.icon && <span className="text-sm">{sub.icon}</span>}
                                <span className="text-sm font-medium">{sub.name}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                {envelope ? (
                                  <>
                                    <span className={`text-sm font-semibold ${isOver ? 'text-red-600' : 'text-zinc-700'}`}>
                                      {formatCurrency(available, currency, decimals)}
                                    </span>
                                    <span className="text-xs text-zinc-400">disponible</span>
                                  </>
                                ) : (
                                  <span className="text-xs text-zinc-400">Sin sobre</span>
                                )}
                              </div>
                            </div>

                            {envelope && assigned > 0 && (
                              <div className="space-y-1">
                                <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${barColor}`}
                                    style={{ width: `${Math.min(percentage, 100)}%` }}
                                  />
                                </div>
                                <div className="flex justify-between text-xs text-zinc-500">
                                  <span>Gastado: {formatCurrency(spent, currency, decimals)}</span>
                                  <span>Asignado: {formatCurrency(assigned, currency, decimals)}</span>
                                </div>
                              </div>
                            )}

                            <div className="flex items-center gap-2">
                              {isEditing ? (
                                <>
                                  <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={editingAmounts[sub.id]}
                                    onChange={e => setEditingAmounts(prev => ({ ...prev, [sub.id]: e.target.value }))}
                                    className="h-8 w-32 text-sm"
                                    placeholder="0.00"
                                    autoFocus
                                    onKeyDown={e => {
                                      if (e.key === 'Enter') { e.preventDefault(); handleSaveEnvelope(sub.id) }
                                      if (e.key === 'Escape') setEditingAmounts(prev => { const n = { ...prev }; delete n[sub.id]; return n })
                                    }}
                                  />
                                  <Button
                                    size="sm"
                                    className="h-8"
                                    onClick={() => handleSaveEnvelope(sub.id)}
                                    disabled={savingId === sub.id}
                                  >
                                    {savingId === sub.id ? '...' : <CheckCircle2 className="w-4 h-4" />}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 text-xs"
                                    onClick={() => setEditingAmounts(prev => { const n = { ...prev }; delete n[sub.id]; return n })}
                                  >
                                    Cancelar
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 text-xs"
                                    onClick={() => setEditingAmounts(prev => ({ ...prev, [sub.id]: envelope ? String(assigned) : '' }))}
                                  >
                                    {envelope ? 'Editar' : 'Asignar'}
                                  </Button>
                                  {envelope && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                                      onClick={() => handleDeleteEnvelope(envelope.id)}
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </Button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </CardContent>
                  </Card>
                )
              })
            )}
          </div>

          {/* Charts */}
          {pieData.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Distribución de Gastos</CardTitle>
              </CardHeader>
              <CardContent className="h-[220px]">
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
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
