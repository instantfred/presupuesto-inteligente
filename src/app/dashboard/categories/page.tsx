'use client'

import type { Row } from '@/types/database'

import { useActionState, useEffect, useState, useCallback } from 'react'
import { requireAuth } from '@/utils/auth-guard'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { createClient } from '@/utils/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useMyRole } from '@/hooks/use-my-role'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createCategory, updateCategory, deleteCategory } from '@/app/actions/categories'
import { CheckCircle, Edit2, Trash2, X } from 'lucide-react'
import { useConfirm } from '@/components/confirm-dialog'
import { EmojiPicker } from '@/components/emoji-picker'
import { CategoriesSkeleton } from '@/components/skeletons'

export default function CategoriesPage() {


  const [categories, setCategories] = useState<Row<'categories'>[]>([])
  const [loading, setLoading] = useState(true)
  const [editingCategory, setEditingCategory] = useState<Row<'categories'> | null>(null)
  const { canEdit } = useMyRole()
  const [selectedIcon, setSelectedIcon] = useState('')
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [, setDeletingId] = useState<string | null>(null)
  const confirm = useConfirm()

  const loadCategories = useCallback(() => requireAuth().then(async (user) => {
    if (!user) return

    const supabase = createClient()

    const { data: groupId, error: groupError } = await supabase.rpc('ensure_user_group')
    if (groupError || !groupId) throw new Error('No se pudo cargar el presupuesto')
    const { data } = await fetchAllRows((from, to) => supabase.from('categories').select('*').eq('group_id', groupId).order('name').order('id').range(from, to))
    setCategories(data)
  }).catch(() => setDeleteError('No se pudieron cargar las categorías. Intenta recargar la página.')).finally(() => setLoading(false)), [])

  const [createState, createAction, isCreating] = useActionState(async (previous: unknown, form: FormData) => {
    const result = await createCategory(previous, form)
    if (result.success) { setSelectedIcon(''); await loadCategories() }
    return result
  }, null)
  const [updateState, updateAction, isUpdating] = useActionState(async (previous: unknown, form: FormData) => {
    const result = await updateCategory(previous, form)
    if (result.success) { setSelectedIcon(''); setEditingCategory(null); await loadCategories() }
    return result
  }, null)

  useEffect(() => {
    loadCategories()
  }, [loadCategories])

  const handleDelete = async (id: string, name: string) => {
    const ok = await confirm({
      title: `¿Eliminar "${name}"?`,
      description: 'Se perderá la referencia en las transacciones asociadas.',
      confirmLabel: 'Eliminar',
      variant: 'danger',
    })
    if (!ok) return
    setDeleteError(null)
    setDeletingId(id)
    // Optimistic
    const prev = categories
    setCategories(p => p.filter(c => c.id !== id))
    const res = await deleteCategory(id)
    if (res.error) {
      setCategories(prev)
      setDeleteError(res.error)
    }
    setDeletingId(null)
  }

  const mainCategories = categories.filter(c => !c.parent_id)

  const state = editingCategory ? updateState : createState
  const isPending = editingCategory ? isUpdating : isCreating
  const formAction = editingCategory ? updateAction : createAction

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold tracking-tight">Categorías</h2>

      <div className={`grid gap-6 ${canEdit ? 'md:grid-cols-2' : ''}`}>
        {canEdit && (
        <Card className={editingCategory ? "border-info shadow-md" : ""}>
          <CardHeader>
            <div className="flex justify-between items-center">
              <div>
                <CardTitle>{editingCategory ? 'Editar Categoría' : 'Nueva Categoría'}</CardTitle>
                <CardDescription>
                  {editingCategory ? 'Modifica los detalles del sobre' : 'Crea un sobre para tu presupuesto'}
                </CardDescription>
              </div>
              {editingCategory && (
                <Button variant="ghost" size="sm" onClick={() => { setEditingCategory(null); setSelectedIcon('') }}>
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <form key={editingCategory ? editingCategory.id : 'new-category'} action={formAction} className="space-y-4">
              {editingCategory && <input type="hidden" name="id" value={editingCategory.id} />}

              <div className="space-y-2">
                <Label htmlFor="name">Nombre</Label>
                <Input id="name" name="name" required placeholder="Ej: Supermercado" defaultValue={editingCategory?.name || ''} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="type">Tipo</Label>
                  <select id="type" name="type" required defaultValue={editingCategory?.type || 'expense'}>
                    <option value="expense">Gasto</option>
                    <option value="income">Ingreso</option>
                    <option value="transfer">Transferencia</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Icono</Label>
                  <EmojiPicker
                    value={selectedIcon}
                    onChange={setSelectedIcon}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="color">Color</Label>
                <div className="flex space-x-2 items-center">
                  <Input id="color" name="color" type="color" className="w-16 p-1 h-10 cursor-pointer" defaultValue={editingCategory?.color || '#6366f1'} />
                  <span className="text-sm text-muted-foreground">Selecciona un color para esta categoría</span>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="parentId">Subcategoría de (Opcional)</Label>
                <select id="parentId" name="parentId" defaultValue={editingCategory?.parent_id || ''}>
                  <option value="">Ninguna (Categoría Principal)</option>
                  {mainCategories.filter(c => c.id !== editingCategory?.id).map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              {state?.error && (
                <div className="p-3 border surface-danger text-sm rounded-lg">{state.error}</div>
              )}
              {state?.success && (
                <div className="p-3 border surface-positive text-sm rounded-lg flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" /> {state.success}
                </div>
              )}

              <Button type="submit" className={`w-full ${editingCategory ? 'bg-info text-white hover:bg-info/90' : ''}`} disabled={isPending}>
                {isPending ? 'Guardando...' : editingCategory ? 'Guardar Cambios' : 'Crear Categoría'}
              </Button>
            </form>
          </CardContent>
        </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Tus Categorías</CardTitle>
          </CardHeader>
          <CardContent>
            {deleteError && (
              <p className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg mb-3">{deleteError}</p>
            )}
            {loading ? (
              <CategoriesSkeleton />
            ) : mainCategories.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">{canEdit ? 'No tienes categorías aún. Crea tu primera categoría a la izquierda.' : 'Este grupo no tiene categorías todavía.'}</p>
            ) : (
              <ul className="space-y-3">
                {mainCategories.map(cat => (
                  <li key={cat.id} className="animate-fade-in bg-secondary rounded-lg border overflow-hidden">
                    <div className="flex items-center justify-between p-3 group">
                      <div className="flex items-center space-x-3">
                        <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: cat.color || '#888888' }}></div>
                        <span className="font-medium">{cat.icon && <span className="mr-2">{cat.icon}</span>}{cat.name}</span>
                        <span className="text-xs font-semibold uppercase surface-neutral px-2 py-1 rounded">
                          {cat.type === 'income' ? 'Ingreso' : cat.type === 'expense' ? 'Gasto' : 'Transferencia'}
                        </span>
                      </div>

                      {canEdit && (
                      <div className="flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-info-foreground hover:text-info-foreground hover:bg-info-soft" onClick={() => { setEditingCategory(cat); setSelectedIcon(cat.icon || '') }}>
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-danger-foreground hover:text-danger-foreground hover:bg-danger-soft" onClick={() => handleDelete(cat.id, cat.name)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      )}
                    </div>
                    {/* Subcategories */}
                    {categories.filter(sub => sub.parent_id === cat.id).length > 0 && (
                      <div className="bg-card border-t p-3 pl-8 space-y-2">
                        {categories.filter(sub => sub.parent_id === cat.id).map(sub => (
                          <div key={sub.id} className="flex justify-between items-center text-sm group">
                            <div className="flex items-center space-x-2">
                              <span className="text-muted-foreground">↳ {sub.icon && <span className="mr-1">{sub.icon}</span>}{sub.name}</span>
                              <span className="text-[10px] uppercase text-muted-foreground">
                                {sub.type === 'income' ? 'Ingreso' : sub.type === 'expense' ? 'Gasto' : 'Transferencia'}
                              </span>
                            </div>
                            {canEdit && (
                            <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <Button variant="ghost" size="icon" className="h-6 w-6 text-info-foreground hover:bg-info-soft" onClick={() => { setEditingCategory(sub); setSelectedIcon(sub.icon || '') }}>
                                <Edit2 className="h-3 w-3" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-6 w-6 text-danger-foreground hover:bg-danger-soft" onClick={() => handleDelete(sub.id, sub.name)}>
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
