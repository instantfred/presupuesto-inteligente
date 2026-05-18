'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { PlusCircle, ArrowUpRight, ArrowDownRight, Edit2, Trash2 } from 'lucide-react'
import { formatCurrency } from '@/utils/currency'

import { deleteTransaction } from '@/app/actions/transactions'

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [currency, setCurrency] = useState('USD')
  const [decimals, setDecimals] = useState(2)

  const handleDelete = async (id: string) => {
    if (confirm('¿Estás seguro de eliminar este movimiento?')) {
      await deleteTransaction(id)
      setTransactions(transactions.filter(t => t.id !== id))
    }
  }

  useEffect(() => {
    async function loadTransactions() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: groupId } = await supabase.rpc('ensure_user_group')

      if (!groupId) { setLoading(false); return }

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
        .from('transactions')
        .select('*, categories(name, color, type), budgets(name)')
        .eq('group_id', groupId)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
      
      setTransactions(data || [])
      setLoading(false)
    }
    loadTransactions()
  }, [])

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-bold">Movimientos</h2>
        <Link href="/dashboard/transactions/new">
          <Button className="flex items-center gap-2">
            <PlusCircle className="w-4 h-4" />
            Nuevo
          </Button>
        </Link>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>Historial</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-zinc-500 text-center py-4">Cargando...</p>
          ) : transactions.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-zinc-500 mb-4">No hay movimientos registrados.</p>
              <Link href="/dashboard/transactions/new">
                <Button variant="outline">Registrar primer movimiento</Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {transactions.map(t => {
                const amount = typeof t.amount === 'string' ? parseFloat(t.amount) : t.amount
                return (
                  <div key={t.id} className="group flex items-center justify-between p-3 hover:bg-zinc-50 rounded-lg border transition-colors">
                    <div className="flex items-center space-x-4">
                      <div className={`p-2 rounded-full flex-shrink-0 ${t.type === 'income' ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                        {t.type === 'income' ? <ArrowUpRight className="w-5 h-5" /> : <ArrowDownRight className="w-5 h-5" />}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{t.categories?.icon && `${t.categories.icon} `}{t.categories?.name || 'Sin categoría'}</p>
                        <p className="text-xs text-zinc-500">{t.date} • {t.detail || 'Sin detalle'}</p>
                        <p className="text-[10px] text-zinc-400">Presupuesto: {t.budgets?.name || '-'}</p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-4">
                      <div className={`font-bold text-right whitespace-nowrap ${t.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                        {t.type === 'income' ? '+' : '-'}{formatCurrency(amount, currency, decimals)}
                      </div>
                      <div className="flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Link href={`/dashboard/transactions/${t.id}/edit`}>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-zinc-500 hover:text-indigo-600">
                            <Edit2 className="w-4 h-4" />
                          </Button>
                        </Link>
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-8 w-8 p-0 text-zinc-500 hover:text-red-600"
                          onClick={() => handleDelete(t.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
