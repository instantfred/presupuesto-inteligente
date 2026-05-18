'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'

export async function inviteUser(formData: FormData) {
  const email = formData.get('email') as string
  const groupId = formData.get('groupId') as string

  if (!email || !groupId) return

  const supabase = await createClient()

  // We call a Postgres RPC function securely to link the user by email
  const { error } = await supabase.rpc('invite_user_by_email', {
    invitee_email: email,
    target_group_id: groupId,
    new_role: 'editor' // default role for invited members
  })

  if (error) {
    console.error('Error inviting user:', error)
    // Could return a proper error state here
  }

  revalidatePath('/dashboard/settings')
}
