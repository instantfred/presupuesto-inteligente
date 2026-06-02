'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { PlusCircle, Edit2, Trash2, Filter, AlertTriangle, Download } from 'lucide-react'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { requireAuth } from '@/utils/auth-guard'
import { deleteTransaction } from '@/app/actions/transactions'
import { useConfirm } from '@/components/confirm-dialog'

type Category = {
  id: string
  name: string
  color: string | null
  type: string
  parent_id: string | null
}

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<any[]>([])
  const [budgets, setBudgets] = useState<any[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [filterBudgetId, setFilterBudgetId] = useState<string>('all')
  const confirm = useConfirm()

  const handleDelete = async (t: any) => {
    const ok = await confirm({
      title: 'Eliminar movimiento',
      description: `¿Eliminar "${t.categories?.name || 'movimiento'}" por ${formatCurrency(Math.abs(t.amount), currency, decimals)}?`,
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return
    // Optimistic: remove from UI immediately
    setTransactions(prev => prev.filter(tx => tx.id !== t.id))
    const result = await deleteTransaction(t.id)
    if (result.error) {
      // Rollback: restore the transaction
      setTransactions(prev => [...prev, t].sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)))
    }
  }

  useEffect(() => {
    async function loadData() {
      try {
      const user = await requireAuth()
      if (!user) return
      const supabase = createClient()

      const { data: groupId } = await supabase.rpc('ensure_user_group')
      if (!groupId) { setLoading(false); return }

      const [groupRes, txRes, budgetsRes, catsRes] = await Promise.all([
        supabase.from('family_groups').select('currency, decimals').eq('id', groupId).single(),
        supabase.from('transactions').select('*, categories(id, name, color, type, parent_id), budgets(name, archived)').eq('group_id', groupId).order('date', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('budgets').select('id, name, start_date, end_date, archived').eq('group_id', groupId).eq('archived', false).order('start_date', { ascending: false }),
        supabase.from('categories').select('id, name, color, type, parent_id').eq('group_id', groupId),
      ])

      if (groupRes.data) {
        setCurrency(groupRes.data.currency || 'USD')
        setDecimals(groupRes.data.decimals ?? 2)
      }

      const allBudgets = budgetsRes.data || []
      setTransactions(txRes.data || [])
      setBudgets(allBudgets)
      setCategories(catsRes.data || [])

      // Auto-select the current period budget
      const today = new Date().toISOString().split('T')[0]
      const currentBudget = allBudgets.find(
        (b: any) => b.start_date <= today && b.end_date >= today
      )
      if (currentBudget) {
        setFilterBudgetId(currentBudget.id)
      }
      } catch {
        setLoadError('Error al cargar los movimientos. Intenta recargar la página.')
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [])

  // Build a map from category id -> parent color
  function getParentColor(cat: any): string | null {
    if (!cat) return null
    if (cat.parent_id) {
      const parent = categories.find(c => c.id === cat.parent_id)
      return parent?.color || cat.color
    }
    return cat.color
  }



  const filtered = filterBudgetId === 'all'
    ? transactions.filter(t => !t.budgets?.archived)
    : transactions.filter(t => t.budget_id === filterBudgetId)

  // Group transactions by date
  const grouped = filtered.reduce<Record<string, any[]>>((acc, t) => {
    const date = t.date
    if (!acc[date]) acc[date] = []
    acc[date].push(t)
    return acc
  }, {})

  const dates = Object.keys(grouped)

  function formatDate(dateStr: string) {
    const [y, m, d] = dateStr.split('-')
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
    return `${parseInt(d)} ${months[parseInt(m) - 1]} ${y}`
  }

  function exportCSV() {
    if (filtered.length === 0) return

    const headers = ['Fecha', 'Tipo', 'Categoría', 'Detalle', 'Monto', 'Presupuesto']
    const rows = filtered.map(t => [
      t.date,
      t.type === 'income' ? 'Ingreso' : 'Gasto',
      t.categories?.name || 'Sin categoría',
      (t.detail || '').replace(/"/g, '""'),
      parseAmount(t.amount).toFixed(decimals),
      t.budgets?.name || '',
    ])

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
    ].join('\n')

    const BOM = '﻿'
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `movimientos-${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
          <AlertTriangle className="h-6 w-6 text-destructive" />
        </div>
        <p className="text-sm text-muted-foreground mb-4">{loadError}</p>
        <button onClick={() => window.location.reload()} className="text-sm font-medium underline underline-offset-4 hover:text-foreground transition-colors">
          Intentar de nuevo
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold tracking-tight">Movimientos</h2>
        <div className="flex items-center gap-2">
          {filtered.length > 0 && (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={exportCSV}>
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">CSV</span>
            </Button>
          )}
          <Link href="/dashboard/transactions/new">
            <Button size="sm" className="gap-1.5">
              <PlusCircle className="w-4 h-4" />
              Nuevo
            </Button>
          </Link>
        </div>
      </div>

      {/* Budget filter */}
      <div className="flex items-center gap-2">
        <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
        <select
          value={filterBudgetId}
          onChange={e => setFilterBudgetId(e.target.value)}
          className="h-9 text-sm"
        >
          <option value="all">Todos los presupuestos</option>
          {budgets.map(b => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        {filterBudgetId !== 'all' && (
          <button
            onClick={() => setFilterBudgetId('all')}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2"
          >
            Limpiar
          </button>
        )}
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-6 w-6 border-2 border-zinc-300 border-t-zinc-900 rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-border/60">
          <p className="text-muted-foreground mb-4">
            {filterBudgetId !== 'all' ? 'No hay movimientos en este presupuesto.' : 'No hay movimientos registrados.'}
          </p>
          <Link href="/dashboard/transactions/new">
            <Button variant="outline" size="sm">Registrar primer movimiento</Button>
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-border/60 overflow-hidden">
          {/* Table header */}
          <div className="hidden sm:grid sm:grid-cols-[1fr_120px_100px_80px] gap-2 px-4 py-2.5 bg-zinc-50 border-b border-border/60 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Detalle</span>
            <span>Categoria</span>
            <span className="text-right">Monto</span>
            <span className="text-right">Acciones</span>
          </div>

          {dates.map(date => (
            <div key={date}>
              {/* Date separator */}
              <div className="px-4 py-2 bg-zinc-50/80 border-b border-border/40">
                <span className="text-xs font-semibold text-muted-foreground">{formatDate(date)}</span>
              </div>

              {/* Rows */}
              {grouped[date].map((t: any) => {
                const amount = parseAmount(t.amount)
                const isIncome = t.type === 'income'
                const parentColor = getParentColor(t.categories)

                return (
                  <div
                    key={t.id}
                    className="group grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_120px_100px_80px] gap-2 items-center px-4 py-2.5 border-b border-border/30 hover:brightness-95 transition-all"
                    style={parentColor ? {
                      backgroundColor: `${parentColor}12`,
                      borderLeft: `3px solid ${parentColor}`,
                    } : undefined}
                  >
                    {/* Detail + category (mobile combined) */}
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {t.detail || t.categories?.name || 'Sin detalle'}
                      </p>
                      <p className="text-xs text-muted-foreground truncate sm:hidden">
                        {t.categories?.name}{t.budgets?.name ? ` · ${t.budgets.name}` : ''}
                      </p>
                    </div>

                    {/* Category (desktop) */}
                    <div className="hidden sm:flex items-center gap-1.5 min-w-0">
                      {parentColor && (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: parentColor }}
                        />
                      )}
                      <span className="text-xs text-muted-foreground truncate">
                        {t.categories?.name || 'Sin cat.'}
                      </span>
                    </div>

                    {/* Amount */}
                    <div className={`text-sm font-semibold tabular-nums text-right whitespace-nowrap ${isIncome ? 'text-emerald-700' : 'text-zinc-900'}`}>
                      {isIncome ? '+' : '-'}{formatCurrency(amount, currency, decimals)}
                    </div>

                    {/* Actions */}
                    <div className="hidden sm:flex items-center justify-end gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Link href={`/dashboard/transactions/${t.id}/edit`}>
                        <button className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-zinc-100 transition-colors">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </Link>
                      <button
                        className="p-1.5 rounded-md text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 transition-colors"
                        onClick={() => handleDelete(t)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Mobile: amount already shown, add swipe actions via tap */}
                    <div className="flex sm:hidden items-center gap-1">
                      <Link href={`/dashboard/transactions/${t.id}/edit`}>
                        <button className="p-1.5 rounded-md text-muted-foreground hover:text-foreground">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      </Link>
                      <button
                        className="p-1.5 rounded-md text-muted-foreground/40 hover:text-destructive"
                        onClick={() => handleDelete(t)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ))}

          {/* Summary footer */}
          <div className="px-4 py-3 bg-zinc-50 border-t border-border/60 flex justify-between items-center">
            <span className="text-xs text-muted-foreground">
              {filtered.length} movimiento{filtered.length !== 1 ? 's' : ''}
            </span>
            <div className="flex gap-4 text-xs font-medium tabular-nums">
              <span className="text-emerald-700">
                +{formatCurrency(
                  filtered.filter(t => t.type === 'income').reduce((sum, t) => sum + (parseAmount(t.amount)), 0),
                  currency, decimals
                )}
              </span>
              <span className="text-zinc-900">
                -{formatCurrency(
                  filtered.filter(t => t.type === 'expense').reduce((sum, t) => sum + (parseAmount(t.amount)), 0),
                  currency, decimals
                )}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
