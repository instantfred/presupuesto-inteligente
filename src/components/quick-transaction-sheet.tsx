'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { X, Check, Loader2, Wallet, Zap, Sparkles, TrendingUp } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { quickAddTransaction } from '@/app/actions/transactions'
import { useToast } from '@/components/toast'
import { todayLocal, parseDateString } from '@/utils/date'
import {
  pickQuickCategories,
  withSuggestedFirst,
  type QuickCategory,
} from '@/utils/quick-categories'
import {
  suggestCategory,
  MIN_SUGGEST_LENGTH,
  type CategorySuggestion,
} from '@/utils/suggest-category'
import { notifyTransactionsChanged } from '@/hooks/use-transactions-changed'
import { EnvelopePreview } from '@/components/envelope-preview'

type Budget = {
  id: string
  name: string
  start_date: string
  end_date: string
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function formatToday(): string {
  const today = parseDateString(todayLocal())
  return `${today.getDate()} ${MONTHS[today.getMonth()]}`
}

/**
 * Captura rápida de un movimiento: monto + categoría y listo. El
 * presupuesto (el del período actual) y la fecha (hoy) se infieren; para
 * cualquier otra cosa está el formulario completo.
 */
export function QuickTransactionSheet({ type, onClose }: { type: 'expense' | 'income'; onClose: () => void }) {
  const isIncome = type === 'income'
  const label = isIncome ? 'ingreso' : 'gasto'
  const { toast } = useToast()
  const [loading, setLoading] = useState(true)
  const [groupId, setGroupId] = useState<string | null>(null)
  const [budget, setBudget] = useState<Budget | null>(null)
  const [frequentChips, setFrequentChips] = useState<QuickCategory[]>([])
  const [allCategories, setAllCategories] = useState<QuickCategory[]>([])
  const [suggestion, setSuggestion] = useState<CategorySuggestion | null>(null)
  // Si eligen una categoría a mano, el detalle ya no la cambia
  const manualPick = useRef(false)
  const [amount, setAmount] = useState('')
  const [detail, setDetail] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // La hoja se monta al abrirse, así que cargar aquí también deja el
  // formulario en blanco y las categorías frecuentes al día.
  useEffect(() => {
    let active = true

    async function load() {
      try {
        const supabase = createClient()
        const { data: groupId } = await supabase.rpc('ensure_user_group')
        if (!groupId) throw new Error('Sin grupo')

        const [budgetsRes, catsRes, frequentRes] = await Promise.all([
          supabase.from('budgets').select('id, name, start_date, end_date').eq('group_id', groupId).eq('archived', false).order('start_date', { ascending: false }),
          supabase.from('categories').select('id, name, color, icon, type, parent_id').eq('group_id', groupId).eq('type', type),
          isIncome
            ? Promise.resolve({ data: [] })
            : supabase.rpc('frequent_expense_categories', { p_group_id: groupId, p_limit: 8 }),
        ])

        if (!active) return
        if (budgetsRes.error || catsRes.error) throw new Error('Error al cargar')

        const budgets = (budgetsRes.data || []) as Budget[]
        const today = todayLocal()
        // El del período actual; si no hay ninguno vigente, el más reciente.
        const current = budgets.find(b => b.start_date <= today && b.end_date >= today) || budgets[0] || null

        const availableCategories = (catsRes.data || []) as QuickCategory[]
        const frequentIds = ((frequentRes.data || []) as { category_id: string }[]).map(r => r.category_id)
        const chips = pickQuickCategories(frequentIds, availableCategories, isIncome ? availableCategories.length : 8)

        setGroupId(groupId as string)
        setBudget(current)
        setAllCategories(availableCategories)
        setFrequentChips(chips)
        setCategoryId(chips[0]?.id || '')
      } catch {
        if (active) setError('No se pudo preparar la captura rápida.')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()

    return () => { active = false }
  }, [type, isIncome])

  // El historial hace de regla: lo que escriben en el detalle elige la
  // categoría, mientras no la hayan tocado a mano.
  useEffect(() => {
    if (!groupId || detail.trim().length < MIN_SUGGEST_LENGTH) return

    let active = true
    const timer = setTimeout(async () => {
      const found = await suggestCategory(groupId, detail, type)
      if (!active) return
      setSuggestion(found)
      if (found && allCategories.some(c => c.id === found.categoryId) && !manualPick.current) setCategoryId(found.categoryId)
    }, 350)

    return () => { active = false; clearTimeout(timer) }
  }, [groupId, detail, type, allCategories])

  // Al borrar el detalle la sugerencia deja de aplicar, sin tener que limpiarla
  const activeSuggestion = detail.trim().length >= MIN_SUGGEST_LENGTH ? suggestion : null

  const categories = useMemo(
    () => withSuggestedFirst(frequentChips, allCategories, activeSuggestion?.categoryId ?? null),
    [frequentChips, allCategories, activeSuggestion]
  )

  // Si eligieron otra categoría, el aviso se esconde solo
  const suggestedName = activeSuggestion && activeSuggestion.categoryId === categoryId
    ? allCategories.find(c => c.id === activeSuggestion.categoryId)?.name
    : null

  // Cerrar con Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function handleSave() {
    if (saving) return
    const value = parseFloat(amount)
    if (isNaN(value) || value <= 0) {
      setError('El monto debe ser mayor a 0.')
      return
    }
    if (!categoryId) {
      setError('Elegí una categoría.')
      return
    }
    if (!budget) {
      setError('Necesitás un presupuesto activo.')
      return
    }

    setSaving(true)
    setError(null)

    const formData = new FormData()
    formData.set('amount', amount)
    formData.set('categoryId', categoryId)
    formData.set('budgetId', budget.id)
    formData.set('date', todayLocal())
    formData.set('type', type)
    if (detail) formData.set('detail', detail)

    const result = await quickAddTransaction(null, formData)
    setSaving(false)

    if (result?.error) {
      setError(result.error)
      return
    }

    notifyTransactionsChanged()
    toast(result.feedback?.message ?? (isIncome ? 'Ingreso registrado' : 'Gasto registrado'), result.feedback?.type ?? 'success')
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-transaction-title"
        className="absolute bottom-0 left-0 right-0 max-h-[90dvh] overflow-y-auto bg-card rounded-t-3xl p-5 pb-8 space-y-4 animate-in slide-in-from-bottom duration-200 sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-full sm:max-w-md sm:rounded-3xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="quick-transaction-title" className="font-bold text-lg tracking-tight flex items-center gap-2">
            <span className={`flex items-center justify-center h-7 w-7 rounded-lg ${isIncome ? 'bg-emerald-500 text-white' : 'bg-gradient-to-br from-amber-400 to-orange-500 text-zinc-950'}`}>
              {isIncome ? <TrendingUp className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
            </span>
            {isIncome ? 'Ingreso rápido' : 'Gasto rápido'}
          </h2>
          <button aria-label="Cerrar registro rápido" onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:bg-secondary transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : error && !budget ? (
          <p role="alert" className="text-sm text-destructive py-6">{error}</p>
        ) : !budget ? (
          <div className="text-center py-6 space-y-3">
            <Wallet className="w-9 h-9 mx-auto text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">Necesitás un presupuesto activo para registrar {isIncome ? 'ingresos' : 'gastos'}.</p>
            <Link href="/dashboard/budgets" onClick={onClose}>
              <Button variant="outline" size="sm">Crear presupuesto</Button>
            </Link>
          </div>
        ) : categories.length === 0 ? (
          <div className="text-center py-6 space-y-3">
            <p className="text-sm text-muted-foreground">No hay categorías de {label} todavía.</p>
            <Link href="/dashboard/categories" onClick={onClose}>
              <Button variant="outline" size="sm">Crear categorías</Button>
            </Link>
          </div>
        ) : (
          <>
            <Input
              aria-label="Monto"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              autoFocus
              placeholder="0.00"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSave() }}
              className="h-14 text-2xl font-semibold text-center tabular-nums"
            />

            <div className="flex flex-wrap gap-2">
              {categories.map(category => {
                const selected = category.id === categoryId
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => { setCategoryId(category.id); manualPick.current = true }}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm transition-all ${
                      selected
                        ? 'border-transparent bg-foreground text-background font-medium'
                        : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground'
                    }`}
                    style={!selected && category.color ? { backgroundColor: `${category.color}18` } : undefined}
                  >
                    {category.icon && <span>{category.icon}</span>}
                    {category.name}
                  </button>
                )
              })}
            </div>

            {!isIncome && <EnvelopePreview budgetId={budget.id} categoryId={categoryId} amount={amount} />}

            <Input
              aria-label="Detalle (opcional)"
              placeholder="Detalle (opcional)"
              value={detail}
              onChange={e => setDetail(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSave() }}
              className="h-10 text-sm"
            />

            {suggestedName && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">
                  {activeSuggestion?.sample
                    ? <>Como «{activeSuggestion.sample}» → {suggestedName}</>
                    : <>Categoría sugerida: {suggestedName}</>}
                </span>
              </p>
            )}

            {error && (
              <p className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</p>
            )}

            <Button className="w-full h-12 gap-2" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {saving ? 'Guardando...' : `Guardar ${label}`}
            </Button>

            <p className="text-xs text-muted-foreground text-center">
              Va a «{budget.name}» con fecha de hoy ({formatToday()}).{' '}
              <Link href="/dashboard/transactions/new" onClick={onClose} className="underline hover:text-foreground">
                Movimiento completo
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
