import { createClient } from '@/utils/supabase/server'
import {
  canEdit,
  isGroupAdmin,
  NO_ADMIN_PERMISSION,
  NO_EDIT_PERMISSION,
  type Role,
} from '@/utils/roles'

/**
 * Grupo y rol del usuario para las server actions. Sólo para el servidor:
 * importa el cliente de Supabase con cookies.
 */
export async function getGroupContext() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('No autenticado')

  const { data, error } = await supabase.rpc('ensure_user_membership')
  const membership = Array.isArray(data) ? data[0] : data

  if (error || !membership?.group_id) {
    throw new Error('No se pudo inicializar tu espacio personal.')
  }

  return {
    groupId: membership.group_id as string,
    role: (membership.role ?? null) as Role | null,
    supabase,
  }
}

/** Contexto para escribir datos financieros; falla si el rol es de lectura. */
export async function requireEditor() {
  const context = await getGroupContext()
  if (!canEdit(context.role)) throw new Error(NO_EDIT_PERMISSION)
  return context
}

/** Contexto para administrar el grupo (ajustes, miembros). */
export async function requireAdmin() {
  const context = await getGroupContext()
  if (!isGroupAdmin(context.role)) throw new Error(NO_ADMIN_PERMISSION)
  return context
}
