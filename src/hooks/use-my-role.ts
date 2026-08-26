'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/utils/supabase/client'
import { canEdit, isGroupAdmin, type Role } from '@/utils/roles'

type Membership = { groupId: string | null; role: Role | null; groupName: string | null }

// El rol no cambia durante la navegación, así que se resuelve una vez por carga
// de la app y se comparte entre todas las pantallas.
let cached: Promise<Membership> | null = null

function fetchMembership(): Promise<Membership> {
  if (!cached) {
    cached = (async () => {
      const supabase = createClient()
      const { data } = await supabase.rpc('ensure_user_membership')
      const membership = Array.isArray(data) ? data[0] : data
      return {
        groupId: membership?.group_id ?? null,
        role: (membership?.role ?? null) as Role | null,
        groupName: membership?.group_name ?? null,
      }
    })().catch(() => {
      cached = null
      // Sin respuesta asumimos lectura: es mejor esconder un botón de más que
      // mostrar uno que va a fallar contra RLS.
      return { groupId: null, role: null, groupName: null }
    })
  }
  return cached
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
