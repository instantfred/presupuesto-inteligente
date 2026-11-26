'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/group-context'
import { oneOf, uuid, text } from '@/utils/validation'
import { actionError } from '@/utils/action-errors'

type ActionState = { error?: string; success?: string } | null

export async function updateGroupSettings(_prevState: unknown, formData: FormData): Promise<ActionState> {
  try {
    const currency = oneOf(formData.get('currency'), ['USD', 'CRC'], 'Moneda')
    const decimals = Number(oneOf(formData.get('decimals'), ['0', '2'], 'Decimales'))
    const { groupId, supabase } = await requireAdmin()

    const { error } = await supabase
      .from('family_groups')
      .update({
        currency,
        decimals
      })
      .eq('id', groupId)

    if (error) {
      return actionError(error)
    }

    revalidatePath('/', 'layout')
    return { success: 'Ajustes actualizados exitosamente.' }
  } catch (error) {
    return actionError(error)
  }
}

/**
 * Cambia el presupuesto que la persona está viendo. No pide rol de admin: un
 * lector también tiene que poder moverse entre los suyos. Quién puede elegir
 * qué lo verifica `set_active_group` contra family_members.
 */
export async function setActiveGroup(_prevState: ActionState, formData: FormData): Promise<ActionState> {
  const groupId = formData.get('groupId') as string

  if (!groupId) {
    return { error: 'Falta el presupuesto.' }
  }

  try {
    uuid(groupId)
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return { error: 'No autenticado.' }
    }

    const { error } = await supabase.rpc('set_active_group', {
      target_group_id: groupId,
    })

    if (error) {
      return actionError(error)
    }

    revalidatePath('/', 'layout')
    return { success: 'Presupuesto cambiado.' }
  } catch (error) { return actionError(error) }
}

/** Renombra el presupuesto activo. Sólo su administrador. */
export async function renameGroup(_prevState: ActionState, formData: FormData): Promise<ActionState> {
  const rawName = formData.get('name')
  const name = typeof rawName === 'string' ? rawName.trim() : ''

  if (!name) {
    return { error: 'El nombre no puede quedar vacío.' }
  }
  if (name.length > 60) {
    return { error: 'El nombre no puede pasar de 60 caracteres.' }
  }

  try {
    const safeName = text(name, 'Nombre', 60)
    const { groupId, supabase } = await requireAdmin()

    const { error } = await supabase
      .from('family_groups')
      .update({ name: safeName })
      .eq('id', groupId)

    if (error) {
      return actionError(error)
    }

    revalidatePath('/', 'layout')
    return { success: 'Nombre actualizado.' }
  } catch (error: unknown) {
    return actionError(error)
  }
}
