/**
 * Roles del grupo familiar. La fuente de verdad son las policies de RLS
 * (ver supabase/migrations/010_role_permissions.sql); esto es para que la UI
 * y las server actions den un mensaje decente en vez de un error de Postgres.
 */
export type Role = 'admin' | 'editor' | 'viewer'

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrador',
  editor: 'Editor',
  viewer: 'Lector',
}

/** admin y editor pueden escribir movimientos, presupuestos, sobres y metas. */
export function canEdit(role: Role | null | undefined): boolean {
  return role === 'admin' || role === 'editor'
}

/** Sólo el admin administra el grupo: ajustes y miembros. */
export function isGroupAdmin(role: Role | null | undefined): boolean {
  return role === 'admin'
}

export const NO_EDIT_PERMISSION =
  'Tu rol es de solo lectura. Pídele a un administrador del grupo que te dé permisos de editor.'

export const NO_ADMIN_PERMISSION =
  'Solo un administrador del grupo puede cambiar esto.'
