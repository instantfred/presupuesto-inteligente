'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { requireAdmin } from '@/utils/group-context'

type ActionState = { error?: string; success?: string } | null

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Algo salió mal.'
}

export async function updateGroupSettings(prevState: any, formData: FormData) {
  const currency = formData.get('currency') as string
  const decimals = parseInt(formData.get('decimals') as string, 10)

  if (!currency || isNaN(decimals)) {
    return { error: 'Valores inválidos.' }
  }

  try {
    const { groupId, supabase } = await requireAdmin()

    const { error } = await supabase
      .from('family_groups')
      .update({
        currency,
        decimals
      })
      .eq('id', groupId)

    if (error) {
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/', 'layout')
    return { success: 'Ajustes actualizados exitosamente.' }
  } catch (error: any) {
    return { error: error.message }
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

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'No autenticado.' }
  }

  const { error } = await supabase.rpc('set_active_group', {
    target_group_id: groupId,
  })

  if (error) {
    return { error: error.message || 'No se pudo cambiar de presupuesto.' }
  }

  revalidatePath('/', 'layout')
  return { success: 'Presupuesto cambiado.' }
}

/** Renombra el presupuesto activo. Sólo su administrador. */
export async function renameGroup(_prevState: ActionState, formData: FormData): Promise<ActionState> {
  const name = (formData.get('name') as string || '').trim()

  if (!name) {
    return { error: 'El nombre no puede quedar vacío.' }
  }
  if (name.length > 60) {
    return { error: 'El nombre no puede pasar de 60 caracteres.' }
  }

  try {
    const { groupId, supabase } = await requireAdmin()

    const { error } = await supabase
      .from('family_groups')
      .update({ name })
      .eq('id', groupId)

    if (error) {
      return { error: `Error de base de datos: ${error.message}` }
    }

    revalidatePath('/', 'layout')
    return { success: 'Nombre actualizado.' }
  } catch (error: unknown) {
    return { error: messageOf(error) }
  }
}
