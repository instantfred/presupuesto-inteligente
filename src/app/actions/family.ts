'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/utils/group-context'
import { INVALID_INVITE_ROLE, isInvitableRole } from '@/utils/roles'

export async function inviteUser(prevState: any, formData: FormData) {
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
    const context = await requireAdmin()
    if (context.groupId !== groupId) {
      return { error: 'Ese grupo no es el tuyo.' }
    }
    supabase = context.supabase
  } catch (error: any) {
    return { error: error.message }
  }

  const { error } = await supabase.rpc('invite_user_by_email', {
    invitee_email: email,
    target_group_id: groupId,
    new_role: role,
  })

  if (error) {
    return { error: error.message || 'No se pudo invitar al usuario.' }
  }

  revalidatePath('/dashboard/settings')
  return { success: 'Miembro agregado exitosamente.' }
}

export async function updateMemberRole(prevState: any, formData: FormData) {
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
    const context = await requireAdmin()
    if (context.groupId !== groupId) {
      return { error: 'Ese grupo no es el tuyo.' }
    }
    supabase = context.supabase
  } catch (error: any) {
    return { error: error.message }
  }

  const { error } = await supabase.rpc('update_member_role', {
    target_group_id: groupId,
    target_user_id: userId,
    new_role: newRole,
  })

  if (error) {
    return { error: error.message || 'No se pudo cambiar el rol.' }
  }

  revalidatePath('/dashboard/settings')
  return { success: 'Rol actualizado.' }
}

export async function removeMember(prevState: any, formData: FormData) {
  const groupId = formData.get('groupId') as string
  const userId = formData.get('userId') as string

  if (!groupId || !userId) {
    return { error: 'Datos incompletos.' }
  }

  let supabase
  try {
    const context = await requireAdmin()
    if (context.groupId !== groupId) {
      return { error: 'Ese grupo no es el tuyo.' }
    }
    supabase = context.supabase
  } catch (error: any) {
    return { error: error.message }
  }

  const { error } = await supabase.rpc('remove_group_member', {
    target_group_id: groupId,
    target_user_id: userId,
  })

  if (error) {
    return { error: error.message || 'No se pudo remover al miembro.' }
  }

  revalidatePath('/dashboard/settings')
  return { success: 'Miembro removido.' }
}
