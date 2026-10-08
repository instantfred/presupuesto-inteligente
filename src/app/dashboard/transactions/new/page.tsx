'use client'

import { useActionState, useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createTransaction } from '@/app/actions/transactions'
import Link from 'next/link'
import { PageSkeleton } from '@/components/skeletons'
import { ReadOnlyNotice } from '@/components/read-only-notice'
import { useMyRole } from '@/hooks/use-my-role'
import { todayLocal } from '@/utils/date'
import { useRouter } from 'next/navigation'
import { useToast } from '@/components/toast'
import { EnvelopePreview } from '@/components/envelope-preview'
import { notifyTransactionsChanged } from '@/hooks/use-transactions-changed'

export default function NewTransactionPage() {
  const [state, formAction, isPending] = useActionState(createTransaction, null)
  const router = useRouter()
  const { toast } = useToast()
  const [selectedBudgetId, setSelectedBudgetId] = useState('')
  const [amount, setAmount] = useState('')
  const [budgets, setBudgets] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [clientError, setClientError] = useState<string | null>(null)
  const { canEdit, loading: roleLoading } = useMyRole()

  const [selectedType, setSelectedType] = useState('expense')
  const [selectedMainCategory, setSelectedMainCategory] = useState('')
  const [selectedSubCategory, setSelectedSubCategory] = useState('')

  useEffect(() => {
    async function loadData() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: groupId } = await supabase.rpc('ensure_user_group')
      if (!groupId) { setLoading(false); return }

      const [budgetsRes, categoriesRes] = await Promise.all([
        supabase.from('budgets').select('*').eq('group_id', groupId).eq('archived', false).order('start_date', { ascending: false }),
        supabase.from('categories').select('*').eq('group_id', groupId).order('name')
      ])

      setBudgets(budgetsRes.data || [])
      setSelectedBudgetId(budgetsRes.data?.[0]?.id || '')
      setCategories(categoriesRes.data || [])
      setLoading(false)
    }
    loadData()
  }, [])

  useEffect(() => {
    if (!state?.success) return
    toast(state.feedback.message, state.feedback.type)
    notifyTransactionsChanged()
    router.push('/dashboard/transactions')
  }, [state, toast, router])

  const filteredMainCategories = categories.filter(c => c.type === selectedType && !c.parent_id)
  const filteredSubCategories = categories.filter(c => c.parent_id === selectedMainCategory)

  // Ensure selected categories are valid when lists change
  useEffect(() => {
    if (filteredMainCategories.length > 0 && !filteredMainCategories.find(c => c.id === selectedMainCategory)) {
      setSelectedMainCategory(filteredMainCategories[0].id)
    } else if (filteredMainCategories.length === 0) {
      setSelectedMainCategory('')
    }
  }, [selectedType, categories])

  useEffect(() => {
    if (filteredSubCategories.length > 0 && !filteredSubCategories.find(c => c.id === selectedSubCategory)) {
      setSelectedSubCategory('') // Default to 'ninguna'
    } else if (filteredSubCategories.length === 0) {
      setSelectedSubCategory('')
    }
  }, [selectedMainCategory, categories])

  if (loading || roleLoading) {
    return <PageSkeleton />
  }

  if (!canEdit) {
    return <ReadOnlyNotice backHref="/dashboard/transactions" backLabel="Volver a movimientos" />
  }

  if (budgets.length === 0) {
    return (
      <div className="text-center py-20">
        <h2 className="text-2xl font-bold mb-4">No hay presupuestos activos</h2>
        <p className="text-muted-foreground mb-6">Necesitas crear un presupuesto antes de registrar movimientos.</p>
        <Link href="/dashboard/budgets">
          <Button>Crear mi primer presupuesto</Button>
        </Link>
      </div>
    )
  }

  if (categories.length === 0) {
    return (
      <div className="text-center py-20">
        <h2 className="text-2xl font-bold mb-4">No hay categorías</h2>
        <p className="text-muted-foreground mb-6">Necesitas crear al menos una categoría (ej. Sueldo, Supermercado).</p>
        <Link href="/dashboard/categories">
          <Button>Crear mi primera categoría</Button>
        </Link>
      </div>
    )
  }

  const today = todayLocal()

  const finalCategoryId = selectedSubCategory || selectedMainCategory

  return (
    <div className="max-w-md mx-auto space-y-6">
      <h2 className="text-3xl font-bold">Nuevo Movimiento</h2>
      
      <Card>
        <CardHeader>
          <CardTitle>Registrar Ingreso / Gasto</CardTitle>
          <CardDescription>Asigna el movimiento a una categoría</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            action={(formData) => {
              setClientError(null)
              const amount = parseFloat(formData.get('amount') as string)
              if (!amount || amount <= 0) {
                setClientError('El monto debe ser mayor a 0.')
                return
              }
              if (!formData.get('categoryId')) {
                setClientError('Selecciona una categoría.')
                return
              }
              formAction(formData)
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="type">Tipo</Label>
                <select 
                  id="type" 
                  name="type" 
                  
                  required
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                >
                  <option value="expense">Gasto</option>
                  <option value="income">Ingreso</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="amount">Monto</Label>
                <Input id="amount" name="amount" type="number" step="0.01" min="0" required placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="budgetId">Presupuesto</Label>
              <select id="budgetId" name="budgetId" required value={selectedBudgetId} onChange={e => setSelectedBudgetId(e.target.value)}>
                {budgets.map((b: any) => (
                  <option key={b.id} value={b.id}>{b.name} ({b.start_date} → {b.end_date})</option>
                ))}
              </select>
            </div>

            <input type="hidden" name="categoryId" value={finalCategoryId} />

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="mainCategory">Categoría Principal</Label>
                <select 
                  id="mainCategory" 
                  
                  required
                  value={selectedMainCategory}
                  onChange={(e) => setSelectedMainCategory(e.target.value)}
                  disabled={filteredMainCategories.length === 0}
                >
                  {filteredMainCategories.length === 0 && <option value="">Sin categorías</option>}
                  {filteredMainCategories.map((c: any) => (
                    <option key={c.id} value={c.id}>{c.icon && `${c.icon} `}{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="subCategory">Subcategoría</Label>
                <select
                  id="subCategory"
                  value={selectedSubCategory}
                  onChange={(e) => setSelectedSubCategory(e.target.value)}
                  disabled={filteredSubCategories.length === 0}
                >
                  <option value="">Ninguna</option>
                  {filteredSubCategories.map((c: any) => (
                    <option key={c.id} value={c.id}>{c.icon && `${c.icon} `}{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {selectedType === 'expense' && <EnvelopePreview budgetId={selectedBudgetId} categoryId={finalCategoryId} amount={amount} />}

            <div className="space-y-2">
              <Label htmlFor="date">Fecha</Label>
              <Input id="date" name="date" type="date" required defaultValue={today} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="detail">Detalle (Opcional)</Label>
              <Input id="detail" name="detail" placeholder="Ej: Compra en Walmart" />
            </div>

            {(clientError || state?.error) && (
              <div className="p-3 border surface-danger text-sm rounded-lg">{clientError || state?.error}</div>
            )}

            <Button type="submit" className="w-full" disabled={isPending || !!state?.success}>
              {isPending ? 'Guardando...' : 'Guardar Movimiento'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
