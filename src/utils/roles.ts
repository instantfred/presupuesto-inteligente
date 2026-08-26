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

/**
 * Los roles que se le pueden dar a alguien invitado. Administrador no está: es
 * de quien crea el presupuesto y no se reparte. La base lo hace cumplir con un
 * trigger sobre family_members (016_active_group.sql); esto es para que la UI
 * no ofrezca algo que después va a fallar.
 */
export const INVITABLE_ROLES: Role[] = ['editor', 'viewer']

export function isInvitableRole(role: string | null | undefined): role is Role {
  return INVITABLE_ROLES.includes(role as Role)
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

export const INVALID_INVITE_ROLE =
  'A un invitado sólo se le puede dar editor o lector.'
