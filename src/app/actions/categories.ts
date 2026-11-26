'use server'

import type { ActionResult } from '@/utils/action-result'

import { revalidatePath } from 'next/cache'
import { requireEditor } from '@/utils/group-context'
import { text, uuid, oneOf, InputError } from '@/utils/validation'
import { requireGroupResource } from '@/utils/group-resources'
import { actionError } from '@/utils/action-errors'

export async function createCategory(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const name = formData.get('name') as string
  const color = formData.get('color') as string
  const type = formData.get('type') as string
  const parentId = formData.get('parentId') as string
  const icon = formData.get('icon') as string

  if (!name || !type) {
    return { error: 'Nombre y tipo son requeridos.' }
  }

  try {
    const context = await requireEditor()
    const { groupId, supabase } = context
    text(name, 'Nombre')
    oneOf(type, ['income', 'expense', 'transfer'], 'Tipo')
    if (color && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))) throw new InputError('Color inválido.')
    text(icon, 'Icono', 50, true)
    if (parentId) {
      uuid(parentId, 'Categoría padre')
      await requireGroupResource(context, 'categories', parentId)
    }

    const { error } = await supabase.from('categories').insert([
      {
        group_id: groupId,
        name: name.trim(),
        color: color || '#000000',
        type,
        parent_id: parentId || null,
        icon: icon || null
      }
    ])

    if (error) {
      return actionError(error)
    }

    revalidatePath('/dashboard/categories')
    return { success: `Categoría "${name}" creada exitosamente.` }
  } catch (error) {
    return actionError(error)
  }
}

export async function updateCategory(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const id = formData.get('id') as string
  const name = formData.get('name') as string
  const color = formData.get('color') as string
  const type = formData.get('type') as string
  const parentId = formData.get('parentId') as string
  const icon = formData.get('icon') as string

  if (!id || !name || !type) {
    return { error: 'ID, Nombre y tipo son requeridos.' }
  }

  try {
    const context = await requireEditor()
    const { groupId, supabase } = context
    text(name, 'Nombre')
    oneOf(type, ['income', 'expense', 'transfer'], 'Tipo')
    if (color && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))) throw new InputError('Color inválido.')
    text(icon, 'Icono', 50, true)
    if (parentId) {
      uuid(parentId, 'Categoría padre')
      await requireGroupResource(context, 'categories', parentId)
    }

    uuid(id)
    if (id === parentId) throw new InputError('Una categoría no puede ser su propio padre.')
    const { data: affected, error } = await supabase
      .from('categories')
      .update({
        name: name.trim(),
        color: color || '#000000',
        type,
        parent_id: parentId || null,
        icon: icon || null
      })
      .eq('id', id)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) {
      return actionError(error)
    }

    revalidatePath('/dashboard/categories')
    return { success: `Categoría "${name}" actualizada exitosamente.` }
  } catch (error) {
    return actionError(error)
  }
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  try {
    uuid(id)
    const context = await requireEditor()
    const { groupId, supabase } = context

    const { data: affected, error } = await supabase
      .from('categories')
      .delete()
      .eq('id', id)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) {
      return actionError(error)
    }

    revalidatePath('/dashboard/categories')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}
