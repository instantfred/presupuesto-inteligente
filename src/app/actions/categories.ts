'use server'

import { revalidatePath } from 'next/cache'
import { requireEditor } from '@/utils/group-context'

export async function createCategory(prevState: any, formData: FormData) {
  const name = formData.get('name') as string
  const color = formData.get('color') as string
  const type = formData.get('type') as string
  const parentId = formData.get('parentId') as string
  const icon = formData.get('icon') as string

  if (!name || !type) {
    return { error: 'Nombre y tipo son requeridos.' }
  }

  try {
    const { groupId, supabase } = await requireEditor()

    const { error } = await supabase.from('categories').insert([
      {
        group_id: groupId,
        name,
        color: color || '#000000',
        type,
        parent_id: parentId || null,
        icon: icon || null
      }
    ])

    if (error) {
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/dashboard/categories')
    return { success: `Categoría "${name}" creada exitosamente.` }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function updateCategory(prevState: any, formData: FormData) {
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
    const { groupId, supabase } = await requireEditor()

    const { error } = await supabase
      .from('categories')
      .update({
        name,
        color: color || '#000000',
        type,
        parent_id: parentId || null,
        icon: icon || null
      })
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) {
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/dashboard/categories')
    return { success: `Categoría "${name}" actualizada exitosamente.` }
  } catch (error: any) {
    return { error: error.message }
  }
}

export async function deleteCategory(id: string) {
  try {
    const { groupId, supabase } = await requireEditor()

    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', id)
      .eq('group_id', groupId)

    if (error) {
      return { error: `Error al eliminar: ${error.message}` }
    }

    revalidatePath('/dashboard/categories')
    return { success: true }
  } catch (error: any) {
    return { error: error.message }
  }
}
