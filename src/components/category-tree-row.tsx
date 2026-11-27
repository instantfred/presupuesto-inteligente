'use client'

import { Edit2, Trash2 } from 'lucide-react'
import type { Row } from '@/types/database'

type Category = Row<'categories'>
export function CategoryTreeRow({ category, child = false, canEdit, disabled, deleting, onEdit, onDelete }: {
  category: Category; child?: boolean; canEdit: boolean; disabled: boolean; deleting: boolean
  onEdit: (category: Category) => void; onDelete: (category: Category) => void
}) {
  const label = category.type === 'income' ? 'Ingreso' : category.type === 'expense' ? 'Gasto' : 'Transferencia'
  return <div className="category-tree-row" data-child={child} aria-busy={deleting}>
    {child && <span className="category-tree-branch" aria-hidden="true">↳</span>}
    <span className="category-swatch" style={category.color ? { backgroundColor: `${category.color}20`, color: category.color, borderColor: `${category.color}60` } : undefined} aria-hidden="true">
      {category.icon || category.name.charAt(0).toLocaleUpperCase('es')}
    </span>
    <div className="category-tree-name"><span>{category.name}</span><span className="category-mobile-type">{label}</span></div>
    <span className="category-type" data-type={category.type}>{label}</span>
    {canEdit && <div className="category-row-actions">
      <button type="button" className="category-icon-action" disabled={disabled} onClick={() => onEdit(category)} aria-label={`Editar ${category.name}`} title="Editar"><Edit2 className="size-4" aria-hidden="true" /></button>
      <button type="button" className="category-icon-action category-delete" disabled={disabled} onClick={() => onDelete(category)} aria-label={`Eliminar ${category.name}`} title="Eliminar"><Trash2 className="size-4" aria-hidden="true" /></button>
    </div>}
  </div>
}
