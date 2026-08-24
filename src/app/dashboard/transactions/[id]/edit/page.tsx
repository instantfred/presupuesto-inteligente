'use client'

import { useActionState, useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { updateTransaction } from '@/app/actions/transactions'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { PageSkeleton } from '@/components/skeletons'
import { ReadOnlyNotice } from '@/components/read-only-notice'
import { useMyRole } from '@/hooks/use-my-role'

export default function EditTransactionPage() {
  const params = useParams()
  const router = useRouter()
  const transactionId = params.id as string

  const [state, formAction, isPending] = useActionState(updateTransaction, null)
  const [budgets, setBudgets] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [transaction, setTransaction] = useState<any>(null)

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

      const [budgetsRes, categoriesRes, txRes] = await Promise.all([
        supabase.from('budgets').select('*').eq('group_id', groupId).eq('archived', false).order('start_date', { ascending: false }),
        supabase.from('categories').select('*').eq('group_id', groupId).order('name'),
        supabase.from('transactions').select('*').eq('id', transactionId).eq('group_id', groupId).single()
      ])

      const cats = categoriesRes.data || []
      setBudgets(budgetsRes.data || [])
      setCategories(cats)
      
      const tx = txRes.data
      if (tx) {
        setTransaction(tx)
        setSelectedType(tx.type)
        
        // Find if its category is a sub or main
        const cat = cats.find(c => c.id === tx.category_id)
        if (cat) {
          if (cat.parent_id) {
            setSelectedMainCategory(cat.parent_id)
            setSelectedSubCategory(cat.id)
          } else {
            setSelectedMainCategory(cat.id)
            setSelectedSubCategory('')
          }
        }
      } else {
        router.push('/dashboard/transactions')
      }
      
      setLoading(false)
    }
    loadData()
  }, [transactionId, router])

  if (loading || roleLoading) {
    return <PageSkeleton />
  }

  if (!canEdit) {
    return <ReadOnlyNotice backHref="/dashboard/transactions" backLabel="Volver a movimientos" />
  }

  if (!transaction) return null

  const filteredMainCategories = categories.filter(c => c.type === selectedType && !c.parent_id)
  const filteredSubCategories = categories.filter(c => c.parent_id === selectedMainCategory)
  const finalCategoryId = selectedSubCategory || selectedMainCategory

  return (
    <div className="max-w-md mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-bold">Editar Movimiento</h2>
        <Link href="/dashboard/transactions">
          <Button variant="outline" size="sm">Cancelar</Button>
        </Link>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>Modificar Ingreso / Gasto</CardTitle>
          <CardDescription>Actualiza los detalles de este movimiento</CardDescription>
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
            <input type="hidden" name="id" value={transaction.id} />
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="type">Tipo</Label>
                <select 
                  id="type" 
                  name="type" 
                  
                  required
                  value={selectedType}
                  onChange={(e) => {
                    setSelectedType(e.target.value)
                    setSelectedMainCategory('')
                    setSelectedSubCategory('')
                  }}
                >
                  <option value="expense">Gasto</option>
                  <option value="income">Ingreso</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="amount">Monto</Label>
                <Input id="amount" name="amount" type="number" step="0.01" min="0" required defaultValue={transaction.amount} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="budgetId">Presupuesto</Label>
              <select id="budgetId" name="budgetId" required defaultValue={transaction.budget_id}>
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
                  onChange={(e) => {
                    setSelectedMainCategory(e.target.value)
                    setSelectedSubCategory('')
                  }}
                  disabled={filteredMainCategories.length === 0}
                >
                  <option value="">Selecciona...</option>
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

            <div className="space-y-2">
              <Label htmlFor="date">Fecha</Label>
              <Input id="date" name="date" type="date" required defaultValue={transaction.date} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="detail">Detalle (Opcional)</Label>
              <Input id="detail" name="detail" defaultValue={transaction.detail || ''} />
            </div>

            {(clientError || state?.error) && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{clientError || state?.error}</div>
            )}

            <Button type="submit" className="w-full" disabled={isPending || !finalCategoryId}>
              {isPending ? 'Guardando...' : 'Guardar Cambios'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
