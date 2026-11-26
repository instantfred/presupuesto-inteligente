'use server'

import type { ActionResult } from '@/utils/action-result'

import { revalidatePath } from 'next/cache'
import { actionError } from '@/utils/action-errors'
import { uuid, text } from '@/utils/validation'
import { requireAdmin } from '@/utils/group-context'
import { INVALID_INVITE_ROLE, isInvitableRole } from '@/utils/roles'

export async function inviteUser(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const email = formData.get('email') as string
  const groupId = formData.get('groupId') as string
  const role = formData.get('role') as string || 'editor'

  if (!email || !groupId) {
    return { error: 'Datos incompletos.' }
  }

  // El <select> del formulario sólo ofrece editor y lector, pero la acción es
  // un endpoint: alguien puede mandar 'admin' a mano.
  if (!isInvitableRole(role)) {
    return { error: INVALID_INVITE_ROLE }
  }

  // La UI ya esconde el formulario para quien no es admin, pero la acción es
  // un endpoint: se verifica también acá.
  let supabase
  try {
    uuid(groupId)
    text(email, 'Correo', 254)
    const context = await requireAdmin()
    if (context.groupId !== groupId) {
      return { error: 'Ese grupo no es el tuyo.' }
    }
    supabase = context.supabase
  } catch (error) {
    return actionError(error)
  }

  const { error } = await supabase.rpc('invite_user_by_email', {
    invitee_email: email.trim().toLowerCase(),
    target_group_id: groupId,
    new_role: role,
  })

  if (error) {
    return actionError(error)
  }

  revalidatePath('/dashboard/settings')
  return { success: 'Miembro agregado exitosamente.' }
}

export async function updateMemberRole(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const groupId = formData.get('groupId') as string
  const userId = formData.get('userId') as string
  const newRole = formData.get('role') as string

  if (!groupId || !userId || !newRole) {
    return { error: 'Datos incompletos.' }
  }

  if (!isInvitableRole(newRole)) {
    return { error: INVALID_INVITE_ROLE }
  }

  let supabase
  try {
    uuid(groupId)
    const context = await requireAdmin()
    if (context.groupId !== groupId) {
      return { error: 'Ese grupo no es el tuyo.' }
    }
    supabase = context.supabase
  } catch (error) {
    return actionError(error)
  }

  const { error } = await supabase.rpc('update_member_role', {
    target_group_id: groupId,
    target_user_id: userId,
    new_role: newRole,
  })

  if (error) {
    return actionError(error)
  }

  revalidatePath('/dashboard/settings')
  return { success: 'Rol actualizado.' }
}

export async function removeMember(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  const groupId = formData.get('groupId') as string
  const userId = formData.get('userId') as string

  if (!groupId || !userId) {
    return { error: 'Datos incompletos.' }
  }

  let supabase
  try {
    uuid(groupId)
    const context = await requireAdmin()
    if (context.groupId !== groupId) {
      return { error: 'Ese grupo no es el tuyo.' }
    }
    supabase = context.supabase
  } catch (error) {
    return actionError(error)
  }

  const { error } = await supabase.rpc('remove_group_member', {
    target_group_id: groupId,
    target_user_id: userId,
  })

  if (error) {
    return actionError(error)
  }

  revalidatePath('/dashboard/settings')
  return { success: 'Miembro removido.' }
}
