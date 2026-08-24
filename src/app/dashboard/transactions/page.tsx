'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { PlusCircle, Edit2, Trash2, Filter, AlertTriangle, Download, Search, X, ChevronDown, ChevronUp } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { requireAuth } from '@/utils/auth-guard'
import { deleteTransaction } from '@/app/actions/transactions'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'
import { TransactionsSkeleton } from '@/components/skeletons'
import { todayLocal } from '@/utils/date'
import { useMyRole } from '@/hooks/use-my-role'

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
  const [filterType, setFilterType] = useState<string>('all')
  const [filterCategoryId, setFilterCategoryId] = useState<string>('all')
  const [filterSearch, setFilterSearch] = useState('')
  const [filterDateFrom, setFilterDateFrom] = useState('')
  const [filterDateTo, setFilterDateTo] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set())
  const confirm = useConfirm()
  const { toast } = useToast()
  const { canEdit } = useMyRole()

  const handleDelete = async (t: any) => {
    const ok = await confirm({
      title: 'Eliminar movimiento',
      description: `¿Eliminar "${t.categories?.name || 'movimiento'}" por ${formatCurrency(Math.abs(t.amount), currency, decimals)}?`,
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return
    // Animate out, then remove
    setDeletingIds(prev => new Set(prev).add(t.id))
    const result = await deleteTransaction(t.id)
    // Wait for animation to finish
    await new Promise(r => setTimeout(r, 300))
    setDeletingIds(prev => { const next = new Set(prev); next.delete(t.id); return next })
    if (result.error) {
      toast(result.error, 'error')
    } else {
      setTransactions(prev => prev.filter(tx => tx.id !== t.id))
      toast('Movimiento eliminado')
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
      const today = todayLocal()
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



  // Categories filtered by selected type, grouped as parent → children
  const filteredCategories = (() => {
    const typeCats = filterType === 'all'
      ? categories
      : categories.filter(c => c.type === filterType)
    const parents = typeCats.filter(c => !c.parent_id)
    const result: { id: string; name: string; parent_id: string | null }[] = []
    parents.forEach(p => {
      result.push(p)
      typeCats.filter(c => c.parent_id === p.id).forEach(sub => result.push(sub))
    })
    return result
  })()

  // Reset category filter when type changes and selected category no longer matches
  const validCategoryIds = new Set(filteredCategories.map(c => c.id))
  if (filterCategoryId !== 'all' && !validCategoryIds.has(filterCategoryId)) {
    setFilterCategoryId('all')
  }

  // Build set of category IDs that match the filter (including children of a selected parent)
  const matchingCategoryIds = (() => {
    if (filterCategoryId === 'all') return null
    const selected = categories.find(c => c.id === filterCategoryId)
    if (!selected) return new Set([filterCategoryId])
    // If it's a parent, include all its children
    if (!selected.parent_id) {
      const childIds = categories.filter(c => c.parent_id === selected.id).map(c => c.id)
      return new Set([selected.id, ...childIds])
    }
    return new Set([selected.id])
  })()

  const filtered = transactions.filter(t => {
    // Budget filter
    if (filterBudgetId === 'all') {
      if (t.budgets?.archived) return false
    } else {
      if (t.budget_id !== filterBudgetId) return false
    }
    // Type filter
    if (filterType !== 'all' && t.type !== filterType) return false
    // Category filter (includes subcategories of selected parent)
    if (matchingCategoryIds && !matchingCategoryIds.has(t.category_id)) return false
    // Date range filter
    if (filterDateFrom && t.date < filterDateFrom) return false
    if (filterDateTo && t.date > filterDateTo) return false
    // Text search
    if (filterSearch) {
      const q = filterSearch.toLowerCase()
      const matchDetail = t.detail?.toLowerCase().includes(q)
      const matchCategory = t.categories?.name?.toLowerCase().includes(q)
      if (!matchDetail && !matchCategory) return false
    }
    return true
  })

  const hasActiveFilters = filterType !== 'all' || filterCategoryId !== 'all' || filterSearch || filterDateFrom || filterDateTo

  function clearFilters() {
    setFilterType('all')
    setFilterCategoryId('all')
    setFilterSearch('')
    setFilterDateFrom('')
    setFilterDateTo('')
  }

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
    link.download = `movimientos-${todayLocal()}.csv`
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
          {canEdit && (
            <Link href="/dashboard/transactions/new">
              <Button size="sm" className="gap-1.5">
                <PlusCircle className="w-4 h-4" />
                Nuevo
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        {/* Primary row: budget + search + toggle */}
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
          <select
            value={filterBudgetId}
            onChange={e => setFilterBudgetId(e.target.value)}
            className="h-9 text-sm flex-1 sm:flex-none sm:w-52"
          >
            <option value="all">Todos los presupuestos</option>
            {budgets.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          <div className="relative flex-1 hidden sm:block">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              placeholder="Buscar..."
              value={filterSearch}
              onChange={e => setFilterSearch(e.target.value)}
              className="h-9 pl-8 text-sm"
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-1 h-9 px-3 rounded-md border text-xs font-medium transition-colors ${
              hasActiveFilters ? 'border-primary bg-primary/5 text-primary' : 'border-input text-muted-foreground hover:text-foreground'
            }`}
          >
            {showFilters ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            Filtros
            {hasActiveFilters && <span className="bg-primary text-primary-foreground rounded-full w-4 h-4 flex items-center justify-center text-[10px]">!</span>}
          </button>
        </div>

        {/* Mobile search */}
        <div className="relative sm:hidden">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            placeholder="Buscar por detalle o categoría..."
            value={filterSearch}
            onChange={e => setFilterSearch(e.target.value)}
            className="h-9 pl-8 text-sm"
          />
        </div>

        {/* Advanced filters row */}
        {showFilters && (
          <div className="animate-fade-in grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-secondary rounded-lg border border-border/60">
            <div>
              <label className="text-[11px] font-medium text-muted-foreground mb-1 block">Tipo</label>
              <select value={filterType} onChange={e => setFilterType(e.target.value)} className="h-8 text-xs w-full">
                <option value="all">Todos</option>
                <option value="expense">Gastos</option>
                <option value="income">Ingresos</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground mb-1 block">Categoría</label>
              <select value={filterCategoryId} onChange={e => setFilterCategoryId(e.target.value)} className="h-8 text-xs w-full">
                <option value="all">Todas</option>
                {filteredCategories.map(c => (
                  <option key={c.id} value={c.id}>{c.parent_id ? `  ↳ ${c.name}` : c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground mb-1 block">Desde</label>
              <Input type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} className="h-8 text-xs" />
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground mb-1 block">Hasta</label>
              <Input type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} className="h-8 text-xs" />
            </div>
            {hasActiveFilters && (
              <button onClick={clearFilters} className="col-span-2 sm:col-span-4 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 justify-center pt-1">
                <X className="w-3 h-3" /> Limpiar filtros
              </button>
            )}
          </div>
        )}
      </div>

      {/* Table */}
      {loading ? (
        <TransactionsSkeleton />
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 bg-card rounded-xl border border-border/60">
          <p className="text-muted-foreground mb-4">
            {filterBudgetId !== 'all' ? 'No hay movimientos en este presupuesto.' : 'No hay movimientos registrados.'}
          </p>
          {canEdit && (
            <Link href="/dashboard/transactions/new">
              <Button variant="outline" size="sm">Registrar primer movimiento</Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
          {/* Table header */}
          <div className="hidden sm:grid sm:grid-cols-[1fr_120px_100px_80px] gap-2 px-4 py-2.5 bg-secondary border-b border-border/60 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Detalle</span>
            <span>Categoria</span>
            <span className="text-right">Monto</span>
            <span className="text-right">Acciones</span>
          </div>

          {dates.map(date => (
            <div key={date}>
              {/* Date separator */}
              <div className="px-4 py-2 bg-secondary/80 border-b border-border/40">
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
                    className={`group grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_120px_100px_80px] gap-2 items-center px-4 py-2.5 border-b border-border/30 hover:brightness-95 transition-all ${deletingIds.has(t.id) ? 'animate-fade-out' : 'animate-fade-in'}`}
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
                    <div className={`text-sm font-semibold tabular-nums text-right whitespace-nowrap ${isIncome ? 'text-emerald-700 dark:text-emerald-400' : 'text-foreground'}`}>
                      {isIncome ? '+' : '-'}{formatCurrency(amount, currency, decimals)}
                    </div>

                    {/* Actions */}
                    <div className="hidden sm:flex items-center justify-end gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {canEdit && (
                      <>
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
                      </>
                      )}
                    </div>

                    {/* Mobile: amount already shown, add swipe actions via tap */}
                    <div className="flex sm:hidden items-center gap-1">
                      {canEdit && (
                      <>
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
                      </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}

          {/* Summary footer */}
          <div className="px-4 py-3 bg-secondary border-t border-border/60 flex justify-between items-center">
            <span className="text-xs text-muted-foreground">
              {filtered.length} movimiento{filtered.length !== 1 ? 's' : ''}
            </span>
            <div className="flex gap-4 text-xs font-medium tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400">
                +{formatCurrency(
                  filtered.filter(t => t.type === 'income').reduce((sum, t) => sum + (parseAmount(t.amount)), 0),
                  currency, decimals
                )}
              </span>
              <span className="text-foreground">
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
