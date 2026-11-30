'use client'

import type { Row } from '@/types/database'
import { serializeCSV } from '@/utils/csv'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { PlusCircle, Edit2, Trash2, Filter, AlertTriangle, Download, Search, X, ChevronDown, MoreHorizontal, ArrowDownLeft, ArrowUpRight, CalendarDays } from 'lucide-react'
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
  const { canEdit, groupName } = useMyRole()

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
    <div className="budget-workspace editorial-workspace transactions-workspace">
      <header className="budget-page-header">
        <div>
          <p className="budget-eyebrow">{groupName || 'Tu presupuesto'}</p>
          <h1>Movimientos</h1>
        </div>
        <div className="budget-header-actions">
          {summary.count > 0 && (
            <Button variant="outline" className="budget-secondary-action gap-2" onClick={exportCSV} disabled={exporting || refreshing}>
              <Download className="size-4" aria-hidden="true" />
              {exporting ? 'Exportando…' : 'Exportar CSV'}
            </Button>
          )}
          {canEdit && <Link href="/dashboard/transactions/new" className="budget-primary-action inline-flex items-center gap-2">
            <PlusCircle className="size-4" aria-hidden="true" /> Nuevo movimiento
          </Link>}
        </div>
      </header>

      <section className="transactions-controls" aria-label="Filtrar movimientos">
        <div className="transactions-toolbar">
          <div className="transactions-search">
            <Search className="size-4" aria-hidden="true" />
            <Input aria-label="Buscar movimientos" placeholder="Buscar por detalle o categoría…" value={filterSearch}
              onChange={e => setFilterSearch(e.target.value)} />
          </div>
          <button className="transactions-filter-toggle" aria-expanded={showFilters} aria-controls="transaction-filters"
            data-active={Boolean(hasActiveFilters)} onClick={() => setShowFilters(!showFilters)}>
            <Filter className="size-4" aria-hidden="true" /> Filtros
            {hasActiveFilters && <span className="transactions-filter-dot" aria-label="Filtros activos" />}
            <ChevronDown className={`size-3 transition-transform ${showFilters ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          <div className="transactions-period">
            <label htmlFor="transaction-budget" className="budget-caption">Período</label>
            <select id="transaction-budget" value={filterBudgetId} onChange={e => setFilterBudgetId(e.target.value)}>
              <option value="all">Todos los presupuestos</option>
              {budgets.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
        </div>
        {showFilters && <div id="transaction-filters" className="transactions-filter-fields animate-fade-in">
          <div><label htmlFor="transaction-type">Tipo</label>
            <select id="transaction-type" value={filterType} onChange={e => setFilterType(e.target.value)}>
              <option value="all">Todos</option><option value="expense">Gastos</option><option value="income">Ingresos</option>
            </select>
          </div>
          <div><label htmlFor="transaction-category">Categoría</label>
            <select id="transaction-category" value={filterCategoryId} onChange={e => setFilterCategoryId(e.target.value)}>
              <option value="all">Todas</option>
              {filteredCategories.map(c => <option key={c.id} value={c.id}>{c.parent_id ? `↳ ${c.name}` : c.name}</option>)}
            </select>
          </div>
          <div><label htmlFor="transaction-from">Desde</label>
            <Input id="transaction-from" type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} />
          </div>
          <div><label htmlFor="transaction-to">Hasta</label>
            <Input id="transaction-to" type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} />
          </div>
        </div>}
        {hasActiveFilters && <button onClick={clearFilters} className="budget-text-link gap-1.5">
          <X className="size-3.5" aria-hidden="true" /> Limpiar filtros
        </button>}
      </section>

      {loading ? <TransactionsSkeleton /> : <>
        <section className="budget-balance transactions-summary" aria-label="Totales de movimientos" aria-busy={refreshing}>
          <div className="transactions-net">
            <p className="budget-caption">Balance</p>
            <p className={`amount budget-balance-value ${summary.income < summary.expense ? 'text-danger-foreground' : ''}`}>
              {formatCurrency(summary.income - summary.expense, currency, decimals)}
            </p>
          </div>
          <dl className="transactions-summary-stats">
            <div><dt><ArrowDownLeft className="size-3.5" aria-hidden="true" /> Ingresos</dt>
              <dd className="amount text-emerald-700 dark:text-emerald-400">+{formatCurrency(summary.income, currency, decimals)}</dd></div>
            <div><dt><ArrowUpRight className="size-3.5" aria-hidden="true" /> Gastos</dt>
              <dd className="amount">−{formatCurrency(summary.expense, currency, decimals)}</dd></div>
          </dl>
          <p className="budget-balance-note">Ingresos menos gastos · según los filtros seleccionados</p>
        </section>

        <section className="budget-section" aria-labelledby="transaction-history-title" aria-busy={refreshing}>
          <div className="budget-section-heading">
            <h2 id="transaction-history-title">Historial</h2>
            <p className="budget-caption" role="status">{refreshing ? 'Actualizando…' : `${summary.count} movimiento${summary.count !== 1 ? 's' : ''}`}</p>
          </div>
          {filtered.length === 0 ? <div className="transactions-ledger">
            <EmptyState art="movimientos" title={hasActiveFilters ? 'Ningún movimiento coincide' : 'Todavía no hay movimientos'}
              description={hasActiveFilters ? 'Probá con otros filtros o limpialos para ver todo el período.'
                : filterBudgetId !== 'all' ? 'Este presupuesto no tiene movimientos registrados.'
                  : 'Cada gasto o ingreso que registres va a aparecer acá, agrupado por día.'}
              action={hasActiveFilters ? <Button variant="outline" className="budget-secondary-action" onClick={clearFilters}>Limpiar filtros</Button>
                : canEdit && <Link href="/dashboard/transactions/new" className="budget-text-link">Registrar primer movimiento</Link>} />
          </div> : <div className={`transactions-ledger transition-opacity ${refreshing ? 'opacity-60' : ''}`}>
            <div className="transactions-column-head" aria-hidden="true"><span>Movimiento</span><span>Categoría / período</span><span>Monto</span><span /></div>
            {dates.map(date => <section key={date} aria-label={formatDate(date)}>
              <div className="transactions-date">
                <h3><CalendarDays aria-hidden="true" className="size-4 shrink-0" /><time dateTime={date}>{formatDate(date)}</time></h3>
                <span>{grouped[date].length} movimiento{grouped[date].length !== 1 ? 's' : ''}</span>
              </div>
              <ul>
                {grouped[date].map(t => {
                  const isIncome = t.type === 'income'
                  return <li key={t.id} className={`transactions-row ${deletingIds.has(t.id) ? 'animate-fade-out' : 'animate-fade-in'}`}>
                    <CategoryChip icon={t.categories?.icon ?? null} color={getParentColor(t.categories)} name={t.categories?.name ?? null} />
                    <div className="transactions-detail">
                      {canEdit ? <Link href={`/dashboard/transactions/${t.id}/edit`} className="transactions-edit-link">{t.detail || t.categories?.name || 'Sin detalle'}</Link>
                        : <p>{t.detail || t.categories?.name || 'Sin detalle'}</p>}
                      <p className="transactions-mobile-meta">{t.categories?.name || 'Sin categoría'}{t.budgets?.name ? ` · ${t.budgets.name}` : ''}</p>
                    </div>
                    <div className="transactions-desktop-meta"><p>{t.categories?.name || 'Sin categoría'}</p><span>{t.budgets?.name || 'Sin presupuesto'}</span></div>
                    <div className={`transactions-amount amount ${isIncome ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
                      <span className="sr-only">{isIncome ? 'Ingreso: ' : 'Gasto: '}</span>{isIncome ? '+' : '−'}{formatCurrency(parseAmount(t.amount), currency, decimals)}
                    </div>
                    {canEdit ? <button className="transactions-row-action" onClick={() => setActionsFor(t)} aria-haspopup="dialog" aria-expanded={actionsFor?.id === t.id} aria-label={`Acciones de ${t.detail || t.categories?.name || 'movimiento'}`}>
                      <MoreHorizontal className="size-4" aria-hidden="true" />
                    </button> : <span />}
                  </li>
                })}
              </ul>
            </section>)}
            <footer className="transactions-list-footer">
              <p>{hasMore ? `${filtered.length} de ${summary.count} movimientos` : 'Todos los movimientos cargados'}</p>
              {hasMore && <Button variant="outline" className="budget-secondary-action" onClick={loadMore} disabled={loadingMore || refreshing}>
                {loadingMore ? 'Cargando…' : `Cargar más (${summary.count - filtered.length} restantes)`}
              </Button>}
            </footer>
          </div>}
        </section>
      </>}
      {actionsFor && canEdit && <TransactionActions transaction={actionsFor} currency={currency} decimals={decimals}
        onClose={() => setActionsFor(null)} onDelete={() => { const transaction = actionsFor; setActionsFor(null); void handleDelete(transaction) }} />}
    </div>
  )
}

/** El diálogo nativo mantiene el foco dentro y permite cerrar con Escape. */
function TransactionActions({ transaction, currency, decimals, onClose, onDelete }: {
  transaction: ListedTransaction; currency: string; decimals: number; onClose: () => void; onDelete: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const trigger = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (trigger instanceof HTMLElement) trigger.focus()
    }
  }, [])
  return <dialog ref={ref} className="transactions-action-dialog" aria-labelledby="transaction-action-title" onCancel={onClose}
    onClose={() => {
      // Strict Mode cierra y reabre al repetir el efecto. El evento close
      // pendiente del primer cierre no debe desmontar un diálogo ya abierto.
      if (!ref.current?.open) onClose()
    }}
    onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="transactions-action-content">
      <div className="transactions-action-heading">
        <div className="min-w-0"><p className="budget-caption">Movimiento</p><h2 id="transaction-action-title">{transaction.detail || transaction.categories?.name || 'Sin detalle'}</h2></div>
        <button onClick={onClose} className="transactions-row-action" aria-label="Cerrar acciones"><X className="size-4" /></button>
      </div>
      <p className="amount mb-5 text-xl">{transaction.type === 'income' ? '+' : '−'}{formatCurrency(parseAmount(transaction.amount), currency, decimals)}</p>
      <Link href={`/dashboard/transactions/${transaction.id}/edit`} onClick={onClose} className="transactions-action-option">
        <span><Edit2 className="size-4" /></span><div><strong>Editar movimiento</strong><p>Actualizar el monto, detalle o categoría</p></div>
      </Link>
      <button onClick={onDelete} className="transactions-action-option transactions-action-danger">
        <span><Trash2 className="size-4" /></span><div><strong>Eliminar movimiento</strong><p>Se pedirá confirmación antes de eliminar</p></div>
      </button>
    </div>
  </dialog>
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
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base leading-none select-none ${color ? '' : 'surface-neutral'}`}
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
