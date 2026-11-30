'use client'

import type { Row } from '@/types/database'
import { useEffect, useState, useCallback } from 'react'
import { Plus, Tag, AlertTriangle } from 'lucide-react'
import { requireAuth } from '@/utils/auth-guard'
import { fetchAllRows } from '@/utils/fetch-all-rows'
import { createClient } from '@/utils/supabase/client'
import { withTimeout, TimeoutError } from '@/utils/with-timeout'
import { deleteCategory } from '@/app/actions/categories'
import { useMyRole } from '@/hooks/use-my-role'
import { useConfirm } from '@/components/confirm-dialog'
import { useToast } from '@/components/toast'
import { CategoriesSkeleton } from '@/components/skeletons'
import { CategoryEditor } from '@/components/category-editor'
import { CategoryTreeRow } from '@/components/category-tree-row'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'

type Category = Row<'categories'>

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const { canEdit, groupName } = useMyRole()
  const confirm = useConfirm()
  const { toast } = useToast()

  const loadCategories = useCallback(() => withTimeout(requireAuth().then(async user => {
    if (!user) return
    setLoadError(null)
    const supabase = createClient()
    const { data: groupId, error: groupError } = await supabase.rpc('ensure_user_group')
    if (groupError || !groupId) throw new Error('No se pudo cargar el grupo')
    const { data } = await fetchAllRows((from, to) => supabase.from('categories').select('*').eq('group_id', groupId).order('name').order('id').range(from, to))
    setCategories(data)
  })).catch(error => setLoadError(error instanceof TimeoutError
    ? 'La conexión está tardando demasiado. Intentá de nuevo.'
    : 'No se pudieron cargar las categorías. Intentá de nuevo.')).finally(() => setLoading(false)), [])

  useEffect(() => { void loadCategories() }, [loadCategories])
  useEffect(() => {
    // El foco lleva al formulario también cuando está debajo de la lista en móvil.
    if (editingCategory) document.getElementById('category-name')?.focus()
  }, [editingCategory])

  const mainCategories = categories.filter(category => !category.parent_id)
  const childrenByParent = new Map<string, Category[]>()
  for (const category of categories) {
    if (category.parent_id) {
      const children = childrenByParent.get(category.parent_id) || []
      children.push(category)
      childrenByParent.set(category.parent_id, children)
    }
  }

  async function handleDelete(category: Category) {
    const hasChildren = categories.some(child => child.parent_id === category.id)
    if (!await confirm({ title: `¿Eliminar "${category.name}"?`,
      description: `${hasChildren ? 'También se eliminarán sus subcategorías. ' : ''}Se perderá la referencia en las transacciones asociadas.`,
      confirmLabel: 'Eliminar', variant: 'danger' })) return
    setDeleteError(null)
    setDeletingId(category.id)
    try {
      const result = await deleteCategory(category.id)
      if (result.error) setDeleteError(result.error)
      else {
        setEditingCategory(previous => previous?.id === category.id || previous?.parent_id === category.id ? null : previous)
        toast('Categoría eliminada')
        await loadCategories()
      }
    } catch {
      setDeleteError('No se pudo eliminar la categoría. Intentá de nuevo.')
    } finally { setDeletingId(null) }
  }

  const renderRow = (category: Category, child = false) => <CategoryTreeRow category={category} child={child} canEdit={canEdit}
    disabled={deletingId !== null} deleting={deletingId === category.id} onEdit={setEditingCategory} onDelete={handleDelete} />
  const categoryGroups = [
    { title: 'Gastos', categories: mainCategories.filter(category => category.type === 'expense') },
    { title: 'Ingresos', categories: mainCategories.filter(category => category.type === 'income') },
    { title: 'Transferencias', categories: mainCategories.filter(category => category.type !== 'expense' && category.type !== 'income') },
  ]

  return <div className="budget-workspace editorial-workspace categories-workspace">
    <header className="budget-page-header">
      <div><p className="budget-eyebrow">{groupName || 'Tu presupuesto'}</p><h1>Categorías</h1>
      </div>
      {canEdit && <a href="#category-editor" onClick={() => setEditingCategory(null)} className="budget-primary-action inline-flex items-center gap-2"><Plus className="size-4" aria-hidden="true" /> Nueva categoría</a>}
    </header>
    <div className="categories-layout" data-editor={canEdit}>
      <section aria-labelledby="category-list-title" className="category-list-section">
        <div className="budget-section-heading"><h2 id="category-list-title">Tus categorías</h2>
          {!loading && !loadError && <p className="budget-caption">{mainCategories.length} {mainCategories.length === 1 ? 'principal' : 'principales'} · {categories.length - mainCategories.length} {categories.length - mainCategories.length === 1 ? 'subcategoría' : 'subcategorías'}</p>}
        </div>
        {deleteError && <p role="alert" className="surface-danger mb-3 rounded-lg p-3 text-sm">{deleteError}</p>}
        {loading ? <CategoriesSkeleton /> : loadError ? <div className="category-load-error">
          <AlertTriangle className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden="true" /><p role="alert">{loadError}</p>
          <Button variant="outline" className="budget-secondary-action mt-4" onClick={() => { setLoading(true); void loadCategories() }}>Intentar de nuevo</Button>
        </div> : mainCategories.length === 0 ? <div className="category-empty">
          <EmptyState art="presupuesto" title="Todavía no hay categorías" description={canEdit
            ? 'Creá una categoría principal y agregá subcategorías para organizar tus movimientos.'
            : 'Cuando un editor del grupo cree categorías, las verás acá.'} />
        </div> : categoryGroups.filter(group => group.categories.length > 0).map(group => (
          <div key={group.title} className="category-type-group">
            <h3>{group.title}</h3>
            <ul className="category-groups" aria-label={group.title}>
              {group.categories.map(category => <li key={category.id} className="category-group">
                {renderRow(category)}
                {!!childrenByParent.get(category.id)?.length && <ul className="category-children" aria-label={`Subcategorías de ${category.name}`}>
                  {childrenByParent.get(category.id)!.map(child => <li key={child.id}>{renderRow(child, true)}</li>)}
                </ul>}
              </li>)}
            </ul>
          </div>
        ))}
        <p className="category-list-note"><Tag className="size-3.5 shrink-0" aria-hidden="true" /> Los iconos y colores te ayudan a reconocer tus categorías en toda la app.</p>
      </section>
      {canEdit && <section id="category-editor" className="category-editor" aria-labelledby="category-editor-title" tabIndex={-1}>
        <CategoryEditor key={editingCategory?.id || 'new-category'} category={editingCategory} parents={mainCategories}
          onCancel={() => setEditingCategory(null)} onSaved={async id => {
            setEditingCategory(previous => previous?.id === id ? null : previous)
            if (id) toast('Categoría actualizada')
            await loadCategories()
          }} />
      </section>}
    </div>
  </div>
}
