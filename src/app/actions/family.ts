'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

export async function inviteUser(prevState: any, formData: FormData) {
  const email = formData.get('email') as string
  const groupId = formData.get('groupId') as string
  const role = formData.get('role') as string || 'editor'

  if (!email || !groupId) {
    return { error: 'Datos incompletos.' }
  }

  const supabase = await createClient()

  const { error } = await supabase.rpc('invite_user_by_email', {
    invitee_email: email,
    target_group_id: groupId,
    new_role: role,
  })

  if (error) {
    console.error('Error inviting user:', error)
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

  const supabase = await createClient()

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

  const supabase = await createClient()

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
