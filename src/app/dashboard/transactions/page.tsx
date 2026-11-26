'use client'

import type { Row } from '@/types/database'
import { serializeCSV } from '@/utils/csv'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { PlusCircle, Edit2, Trash2, Filter, AlertTriangle, Download, Search, X, ChevronDown, ChevronUp, MoreHorizontal } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { formatCurrency, parseAmount } from '@/utils/currency'
import { requireAuth } from '@/utils/auth-guard'
import { deleteTransaction } from '@/app/actions/transactions'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'
import { TransactionsSkeleton } from '@/components/skeletons'
import { EmptyState } from '@/components/empty-state'
import { todayLocal } from '@/utils/date'
import { useMyRole } from '@/hooks/use-my-role'
import { useTransactionsChanged } from '@/hooks/use-transactions-changed'
import {
  fetchTransactions,
  TRANSACTIONS_PAGE_SIZE,
  type TransactionFilters,
  type TransactionRow,
} from '@/utils/transactions-query'

type Category = {
  id: string
  name: string
  color: string | null
  icon: string | null
  type: string
  parent_id: string | null
}

/** Fila del RPC con la categoría y el presupuesto ya pegados; ver `filtered`. */
type ListedTransaction = TransactionRow & {
  categories: Category | null
  budgets: { name: string } | null
}

export default function TransactionsPage() {
  return <Suspense fallback={<TransactionsSkeleton />}><TransactionsRoute /></Suspense>
}

function TransactionsRoute() {
  const params = useSearchParams()
  const budget = params.get('budget') || ''
  const category = params.get('category') || 'all'
  const type = params.get('type') || 'all'
  return <TransactionsView key={JSON.stringify([budget, category, type])}
    initialBudget={budget} initialCategory={category} initialType={type} />
}

function TransactionsView({ initialBudget, initialCategory, initialType }: {
  initialBudget: string; initialCategory: string; initialType: string
}) {
  const [groupId, setGroupId] = useState<string | null>(null)
  const [rows, setRows] = useState<TransactionRow[]>([])
  const [summary, setSummary] = useState({ count: 0, income: 0, expense: 0 })
  const [loadingMore, setLoadingMore] = useState(false)
  // Al cambiar un filtro se deja la lista anterior a la vista, atenuada, en vez
  // de volver al skeleton: filtrar ya no es instantáneo (va al servidor).
  const [completedRequest, setCompletedRequest] = useState<{ filters: TransactionFilters; reloadKey: number } | null>(null)
  // Se incrementa para volver a pedir la primera página (p. ej. tras un gasto
  // registrado desde la captura rápida)
  const [reloadKey, setReloadKey] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [budgets, setBudgets] = useState<Pick<Row<'budgets'>, 'id' | 'name' | 'start_date' | 'end_date' | 'archived'>[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [filterBudgetId, setFilterBudgetId] = useState(initialBudget || 'all')
  const [filterType, setFilterType] = useState(['income', 'expense'].includes(initialType) ? initialType : 'all')
  const [filterCategoryId, setFilterCategoryId] = useState(initialCategory)
  const [filterSearch, setFilterSearch] = useState('')
  // El texto se manda al servidor con retardo para no consultar por tecla
  const [searchTerm, setSearchTerm] = useState('')
  const [filterDateFrom, setFilterDateFrom] = useState('')
  const [filterDateTo, setFilterDateTo] = useState('')
  const [showFilters, setShowFilters] = useState(initialCategory !== 'all' || initialType !== 'all')
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set())
  // El movimiento cuya hoja de acciones está abierta (sólo celular)
  const [actionsFor, setActionsFor] = useState<ListedTransaction | null>(null)
  const confirm = useConfirm()
  const { toast } = useToast()
  const { canEdit } = useMyRole()

  const handleDelete = async (t: ListedTransaction) => {
    const ok = await confirm({
      title: 'Eliminar movimiento',
      description: `¿Eliminar "${t.categories?.name || 'movimiento'}" por ${formatCurrency(Math.abs(parseAmount(t.amount)), currency, decimals)}?`,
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
      setRows(prev => prev.filter(tx => tx.id !== t.id))
      const amount = parseAmount(t.amount)
      setSummary(prev => ({
        count: Math.max(0, prev.count - 1),
        income: t.type === 'income' ? prev.income - amount : prev.income,
        expense: t.type === 'expense' ? prev.expense - amount : prev.expense,
      }))
      toast('Movimiento eliminado')
    }
  }

  // Metadatos: grupo, presupuestos y categorías. Los movimientos los trae el
  // efecto de abajo, ya filtrados y paginados por el servidor.
  useEffect(() => {
    async function loadMetadata() {
      try {
        const user = await requireAuth()
        if (!user) return
        const supabase = createClient()

        const { data: group } = await supabase.rpc('ensure_user_group')
        if (!group) { setLoading(false); return }

        const [groupRes, budgetsRes, catsRes] = await Promise.all([
          supabase.from('family_groups').select('currency, decimals').eq('id', group).single(),
          supabase.from('budgets').select('id, name, start_date, end_date, archived').eq('group_id', group).order('start_date', { ascending: false }),
          supabase.from('categories').select('id, name, color, icon, type, parent_id').eq('group_id', group),
        ])

        if (groupRes.data) {
          setCurrency(groupRes.data.currency || 'USD')
          setDecimals(groupRes.data.decimals ?? 2)
        }

        const allBudgets = (budgetsRes.data || []).filter(b => !b.archived || b.id === initialBudget)
        setBudgets(allBudgets)
        setCategories(catsRes.data || [])

        // Auto-select the current period budget
        const today = todayLocal()
        const currentBudget = allBudgets.find(
          (b) => b.start_date <= today && b.end_date >= today
        )
        if (!initialBudget && currentBudget) {
          setFilterBudgetId(currentBudget.id)
        }
        // Se setea al final: dispara la primera consulta ya con el
        // presupuesto del período elegido, sin una consulta de más.
        setGroupId(group)
      } catch {
        setLoadError('Error al cargar los movimientos. Intenta recargar la página.')
        setLoading(false)
      }
    }
    loadMetadata()
  }, [initialBudget])

  // Retardo del texto de búsqueda
  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(filterSearch), 350)
    return () => clearTimeout(timer)
  }, [filterSearch])

  // Build a map from category id -> parent color
  function getParentColor(cat: Category | null): string | null {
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
  if (groupId && filterCategoryId !== 'all' && !validCategoryIds.has(filterCategoryId)) {
    setFilterCategoryId('all')
  }

  // Categorías que manda el filtro: si se elige una padre, van sus hijas
  const filterCategoryIds = useMemo(() => {
    if (filterCategoryId === 'all') return null
    const selected = categories.find(c => c.id === filterCategoryId)
    if (!selected) return [filterCategoryId]
    if (!selected.parent_id) {
      return [selected.id, ...categories.filter(c => c.parent_id === selected.id).map(c => c.id)]
    }
    return [selected.id]
  }, [filterCategoryId, categories])

  const filters = useMemo<TransactionFilters | null>(() => (
    groupId
      ? {
          groupId,
          budgetId: filterBudgetId,
          type: filterType,
          categoryIds: filterCategoryIds,
          dateFrom: filterDateFrom,
          dateTo: filterDateTo,
          search: searchTerm,
        }
      : null
  ), [groupId, filterBudgetId, filterType, filterCategoryIds, filterDateFrom, filterDateTo, searchTerm])

  const refreshing = filters !== null && (completedRequest?.filters !== filters || completedRequest?.reloadKey !== reloadKey)

  // Primera página cada vez que cambia un filtro
  useEffect(() => {
    if (!filters) return
    let active = true
    fetchTransactions(filters, { limit: TRANSACTIONS_PAGE_SIZE })
      .then(page => {
        if (!active) return
        setRows(page.rows)
        setSummary({ count: page.count, income: page.income, expense: page.expense })
        setLoadError(null)
      })
      .catch(() => {
        if (active) setLoadError('Error al cargar los movimientos. Intenta recargar la página.')
      })
      .finally(() => {
        if (!active) return
        setCompletedRequest({ filters, reloadKey })
        setLoading(false)
      })
    return () => { active = false }
  }, [filters, reloadKey])

  useTransactionsChanged(() => setReloadKey(key => key + 1))

  async function loadMore() {
    if (!filters || loadingMore) return
    setLoadingMore(true)
    try {
      const page = await fetchTransactions(filters, {
        limit: TRANSACTIONS_PAGE_SIZE,
        offset: rows.length,
      })
      setRows(prev => [...prev, ...page.rows])
      setSummary({ count: page.count, income: page.income, expense: page.expense })
    } catch {
      toast('No se pudieron cargar más movimientos.', 'error')
    }
    setLoadingMore(false)
  }

  const categoryById = useMemo(
    () => new Map(categories.map(c => [c.id, c])),
    [categories]
  )

  // Las filas vienen planas del RPC; se les vuelve a pegar la categoría (que ya
  // está cargada en el cliente) para que el render y el CSV no cambien.
  const filtered = useMemo(
    () => rows.map(row => ({
      ...row,
      categories: categoryById.get(row.category_id) ?? null,
      budgets: row.budget_name ? { name: row.budget_name } : null,
    })),
    [rows, categoryById]
  )

  const hasMore = filtered.length < summary.count

  const hasActiveFilters = filterType !== 'all' || filterCategoryId !== 'all' || filterSearch || filterDateFrom || filterDateTo

  function clearFilters() {
    setFilterType('all')
    setFilterCategoryId('all')
    setFilterSearch('')
    setFilterDateFrom('')
    setFilterDateTo('')
  }

  // Group transactions by date
  const grouped = filtered.reduce<Record<string, ListedTransaction[]>>((acc, t) => {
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

  // Exporta todo lo que coincide con los filtros, no sólo las páginas cargadas
  async function exportCSV() {
    if (!filters || summary.count === 0 || exporting) return
    setExporting(true)
    try {
      const all = await fetchTransactions(filters, { limit: null })

      const headers = ['Fecha', 'Tipo', 'Categoría', 'Detalle', 'Monto', 'Presupuesto']
      const csvRows = all.rows.map(t => [
        t.date,
        t.type === 'income' ? 'Ingreso' : 'Gasto',
        categoryById.get(t.category_id)?.name || 'Sin categoría',
        t.detail || '',
        parseAmount(t.amount).toFixed(decimals),
        t.budget_name || '',
      ])

      const csvContent = serializeCSV([headers, ...csvRows])
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `movimientos-${todayLocal()}.csv`
      link.click()
      URL.revokeObjectURL(url)
    } catch {
      toast('No se pudo exportar el CSV.', 'error')
    }
    setExporting(false)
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
          {summary.count > 0 && (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={exportCSV} disabled={exporting}>
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">{exporting ? 'Exportando...' : 'CSV'}</span>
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
        <div className="bg-card rounded-xl border border-border/60">
          <EmptyState
            art="movimientos"
            title={hasActiveFilters ? 'Ningún movimiento coincide' : 'Todavía no hay movimientos'}
            description={hasActiveFilters
              ? 'Probá con otros filtros o limpialos para ver todo el período.'
              : filterBudgetId !== 'all'
                ? 'Este presupuesto no tiene movimientos registrados.'
                : 'Cada gasto o ingreso que registres va a aparecer acá, agrupado por día.'}
            action={hasActiveFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>Limpiar filtros</Button>
            ) : canEdit && (
              <Link href="/dashboard/transactions/new">
                <Button variant="outline" size="sm">Registrar primer movimiento</Button>
              </Link>
            )}
          />
        </div>
      ) : (
        <div className={`bg-card rounded-xl border border-border/60 overflow-clip transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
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
              <div className="sticky top-[calc(3rem+env(safe-area-inset-top))] md:top-0 z-10 px-4 py-2 bg-secondary/95 backdrop-blur-sm border-b border-border/40">
                <span className="text-xs font-semibold text-muted-foreground">{formatDate(date)}</span>
              </div>

              {/* Rows */}
              {grouped[date].map((t: ListedTransaction) => {
                const amount = parseAmount(t.amount)
                const isIncome = t.type === 'income'
                const parentColor = getParentColor(t.categories)

                return (
                  <div
                    key={t.id}
                    className={`group relative grid grid-cols-[auto_1fr_auto_auto] gap-2 sm:grid-cols-[auto_1fr_120px_100px_80px] sm:gap-3 items-center px-4 py-2.5 border-b border-border/30 hover:bg-secondary/60 pressable ${deletingIds.has(t.id) ? 'animate-fade-out' : 'animate-fade-in'}`}
                  >
                    {/*
                      En celular la fila entera lleva a editar. Va como link
                      estirado y no como onClick en el div para que siga siendo
                      un enlace de verdad: se puede enfocar con teclado, abrir
                      en otra pestaña y el lector de pantalla lo anuncia. El
                      botón de acciones se pone por encima con z-10.
                    */}
                    {canEdit && (
                      <Link
                        href={`/dashboard/transactions/${t.id}/edit`}
                        className="absolute inset-0 sm:hidden"
                        aria-label={`Editar ${t.detail || t.categories?.name || 'movimiento'}`}
                      />
                    )}
                    <CategoryChip
                      icon={t.categories?.icon ?? null}
                      color={parentColor}
                      name={t.categories?.name ?? null}
                    />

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
                    <div className="hidden sm:flex items-center min-w-0">
                      <span className="text-xs text-muted-foreground truncate">
                        {t.categories?.name || 'Sin cat.'}
                      </span>
                    </div>

                    {/* Amount */}
                    <div className={`text-sm font-semibold amount text-right whitespace-nowrap ${isIncome ? 'text-emerald-700 dark:text-emerald-400' : 'text-foreground'}`}>
                      {isIncome ? '+' : '-'}{formatCurrency(amount, currency, decimals)}
                    </div>

                    {/* Actions */}
                    <div className="hidden sm:flex items-center justify-end gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {canEdit && (
                      <>
                      <Link href={`/dashboard/transactions/${t.id}/edit`}>
                        <button className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors">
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

                    {/*
                      Antes acá iban lápiz y basurero: cuatro elementos en una
                      grilla de tres columnas, así que los iconos se caían a un
                      segundo renglón. Ahora es un solo botón —el borrar vive en
                      la hoja, a un paso de distancia— y el detalle gana el
                      ancho que ocupaban.
                    */}
                    {canEdit && (
                      <button
                        className="relative z-10 flex sm:hidden items-center justify-center -mr-1.5 p-1.5 rounded-md text-muted-foreground"
                        onClick={() => setActionsFor(t)}
                        aria-label="Acciones del movimiento"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          ))}

          {/* Cargar más */}
          {hasMore && (
            <div className="px-4 py-3 border-b border-border/30 text-center">
              <Button variant="outline" size="sm" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Cargando...' : `Cargar más (${summary.count - filtered.length} restantes)`}
              </Button>
            </div>
          )}

          {/* Summary footer — conteo y totales de todo el set filtrado */}
          <div className="px-4 py-3 bg-secondary border-t border-border/60 flex justify-between items-center">
            <span className="text-xs text-muted-foreground">
              {hasMore
                ? `${filtered.length} de ${summary.count} movimientos`
                : `${summary.count} movimiento${summary.count !== 1 ? 's' : ''}`}
            </span>
            <div className="flex gap-4 text-xs font-medium tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400">
                +{formatCurrency(summary.income, currency, decimals)}
              </span>
              <span className="text-foreground">
                -{formatCurrency(summary.expense, currency, decimals)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/*
        Hoja de acciones del movimiento (sólo celular). Mismo idioma que la
        hoja de "Más" del nav: fondo oscurecido que cierra al toque, panel
        pegado abajo con el tirador. Editar también está en el tap de la fila,
        pero repetirlo acá evita que quien abra la hoja tenga que cerrarla para
        llegar a lo más común.
      */}
      {actionsFor && (
        <div className="fixed inset-0 z-[60] sm:hidden" onClick={() => setActionsFor(null)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div
            className="absolute bottom-0 left-0 right-0 bg-card rounded-t-3xl p-5 pb-10 space-y-1 animate-in slide-in-from-bottom duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-border rounded-full mx-auto mb-4" />

            <div className="px-3.5 pb-3 mb-2 border-b border-border/50">
              <p className="text-sm font-medium truncate">
                {actionsFor.detail || actionsFor.categories?.name || 'Sin detalle'}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {actionsFor.categories?.name}
                {' · '}
                <span className="amount">
                  {actionsFor.type === 'income' ? '+' : '-'}
                  {formatCurrency(parseAmount(actionsFor.amount), currency, decimals)}
                </span>
              </p>
            </div>

            <Link
              href={`/dashboard/transactions/${actionsFor.id}/edit`}
              onClick={() => setActionsFor(null)}
              className="flex items-center gap-3 p-3.5 rounded-xl text-muted-foreground hover:bg-secondary/50 pressable"
            >
              <Edit2 className="h-5 w-5" />
              Editar
            </Link>
            <button
              className="flex items-center gap-3 p-3.5 rounded-xl text-danger-foreground hover:bg-danger-soft w-full pressable"
              onClick={() => {
                const t = actionsFor
                setActionsFor(null)
                handleDelete(t)
              }}
            >
              <Trash2 className="h-5 w-5" />
              Eliminar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * El emoji de la categoría dentro de un círculo de su color. Antes el color
 * sólo aparecía como un borde de 3px y un tinte de fondo casi imperceptible
 * en la fila entera; acá se ve de un vistazo de qué categoría es cada
 * movimiento, y la fila queda libre para el hover.
 */
function CategoryChip({
  icon,
  color,
  name,
}: {
  icon: string | null
  color: string | null
  name: string | null
}) {
  const fallback = (name || '?').charAt(0).toUpperCase()

  return (
    <span
      aria-hidden="true"
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base leading-none select-none ${color ? '' : 'surface-neutral'}`}
      style={color ? {
        backgroundColor: `${color}22`,
        boxShadow: `inset 0 0 0 1px ${color}59`,
        color,
      } : undefined}
    >
      {icon || <span className="text-xs font-semibold">{fallback}</span>}
    </span>
  )
}
