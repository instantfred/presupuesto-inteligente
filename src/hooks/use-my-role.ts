'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { canEdit, isGroupAdmin, type Role } from '@/utils/roles'

type Membership = { groupId: string | null; role: Role | null; groupName: string | null }

// Resolver al montar cada consumidor evita reutilizar el rol de una cuenta
// anterior después de cerrar sesión e iniciar con otra en el mismo documento.
async function fetchMembership(): Promise<Membership> {
  const supabase = createClient()
  const { data, error } = await supabase.rpc('ensure_user_membership')
  if (error) throw error
  const membership = Array.isArray(data) ? data[0] : data
  return {
    groupId: membership?.group_id ?? null,
    role: (membership?.role ?? null) as Role | null,
    groupName: membership?.group_name ?? null,
  }
}

/**
 * Rol del usuario en su grupo. Mientras carga devuelve `loading: true` y
 * permisos en false, para no parpadear botones que después se esconden.
 */
export function useMyRole() {
  const [membership, setMembership] = useState<Membership | null>(null)

  useEffect(() => {
    let active = true
    fetchMembership().then(result => {
      if (active) setMembership(result)
    }).catch(() => {
      if (active) setMembership({ groupId: null, role: null, groupName: null })
    })
    return () => { active = false }
  }, [])

  const role = membership?.role ?? null

  return {
    role,
    groupId: membership?.groupId ?? null,
    groupName: membership?.groupName ?? null,
    canEdit: canEdit(role),
    isAdmin: isGroupAdmin(role),
    loading: membership === null,
  }
}
