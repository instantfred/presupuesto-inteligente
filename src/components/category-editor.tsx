'use client'

import { startTransition, useActionState, useState } from 'react'
import { CheckCircle, X } from 'lucide-react'
import type { Row } from '@/types/database'
import { createCategory, updateCategory } from '@/app/actions/categories'
import { EmojiPicker } from '@/components/emoji-picker'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

type Category = Row<'categories'>

export function CategoryEditor({ category, parents, onCancel, onSaved }: {
  category: Category | null
  parents: Category[]
  onCancel: () => void
  onSaved: (id?: string) => Promise<void>
}) {
  // Los campos controlados conservan lo escrito cuando el servidor devuelve un error.
  const [name, setName] = useState(category?.name || '')
  const [type, setType] = useState(category?.type || 'expense')
  const [icon, setIcon] = useState(category?.icon || '')
  const [color, setColor] = useState(category?.color || '#6366f1')
  const [parentId, setParentId] = useState(category?.parent_id || '')
  const [state, formAction, pending] = useActionState(async (previous: unknown, form: FormData) => {
    const result = await (category ? updateCategory(previous, form) : createCategory(previous, form))
    if (result.success) {
      if (!category) { setName(''); setType('expense'); setIcon(''); setColor('#6366f1'); setParentId('') }
      await onSaved(category?.id)
    }
    return result
  }, null)

  return <>
    <div className="category-editor-heading">
      <div><p className="budget-eyebrow">{category ? 'Ajustá tu organización' : 'Todo en su lugar'}</p>
        <h2 id="category-editor-title">{category ? 'Editar categoría' : 'Nueva categoría'}</h2>
        <p className="budget-caption">{category ? 'Actualizá el nombre, tipo, icono o grupo.' : 'Agrupá tus movimientos con un nombre, un icono y un color.'}</p>
      </div>
      {category && <button type="button" className="category-icon-action" onClick={onCancel} aria-label="Cancelar edición" disabled={pending}><X className="size-4" aria-hidden="true" /></button>}
    </div>
    <form onSubmit={event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      // El formulario se limpia sólo al crear con éxito, conservando también
      // los selectores si la acción devuelve un error.
      startTransition(() => formAction(form))
    }} className="category-editor-form space-y-4" aria-busy={pending}>
      {category && <input type="hidden" name="id" value={category.id} />}
      <div className="space-y-2"><Label htmlFor="category-name">Nombre</Label>
        <Input id="category-name" name="name" required placeholder="Ej: Supermercado" value={name} onChange={event => setName(event.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2"><Label htmlFor="category-type">Tipo</Label>
          <select id="category-type" name="type" required value={type} onChange={event => setType(event.target.value)}>
            <option value="expense">Gasto</option><option value="income">Ingreso</option><option value="transfer">Transferencia</option>
          </select>
        </div>
        <div className="space-y-2"><Label htmlFor="category-icon">Icono</Label><EmojiPicker id="category-icon" value={icon} onChange={setIcon} /></div>
      </div>
      <div className="space-y-2"><Label htmlFor="category-color">Color</Label>
        <div className="category-color-field"><Input id="category-color" name="color" type="color" value={color} onChange={event => setColor(event.target.value)} />
          <span className="budget-caption">Identificá esta categoría de un vistazo.</span>
        </div>
      </div>
      <div className="space-y-2"><Label htmlFor="category-parent">Subcategoría de (opcional)</Label>
        <select id="category-parent" name="parentId" value={parentId} onChange={event => setParentId(event.target.value)}>
          <option value="">Ninguna (categoría principal)</option>
          {parents.filter(parent => parent.id !== category?.id).map(parent => <option key={parent.id} value={parent.id}>{parent.name}</option>)}
        </select>
      </div>
      {state?.error && <p role="alert" className="surface-danger rounded-lg p-3 text-sm">{state.error}</p>}
      {state?.success && <p role="status" className="surface-positive flex items-center gap-2 rounded-lg p-3 text-sm"><CheckCircle className="size-4 shrink-0" aria-hidden="true" />{state.success}</p>}
      <Button type="submit" className="budget-primary-action w-full" disabled={pending}>
        {pending ? 'Guardando…' : category ? 'Guardar cambios' : 'Crear categoría'}
      </Button>
      {category && <Button type="button" variant="outline" className="budget-secondary-action w-full" onClick={onCancel} disabled={pending}>Cancelar edición</Button>}
    </form>
    <p className="category-editor-note">Las categorías principales agrupan rubros. Usá subcategorías para darles más detalle.</p>
  </>
}
