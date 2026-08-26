import { describe, it, expect, vi, beforeEach } from 'vitest'
import { canEdit, isGroupAdmin, isInvitableRole, INVITABLE_ROLES, ROLE_LABELS } from '@/utils/roles'

describe('canEdit', () => {
  it('deja escribir a admin y editor', () => {
    expect(canEdit('admin')).toBe(true)
    expect(canEdit('editor')).toBe(true)
  })

  it('no deja escribir al lector ni a un rol desconocido', () => {
    expect(canEdit('viewer')).toBe(false)
    expect(canEdit(null)).toBe(false)
    expect(canEdit(undefined)).toBe(false)
  })
})

describe('isGroupAdmin', () => {
  it('solo el admin administra el grupo', () => {
    expect(isGroupAdmin('admin')).toBe(true)
    expect(isGroupAdmin('editor')).toBe(false)
    expect(isGroupAdmin('viewer')).toBe(false)
    expect(isGroupAdmin(null)).toBe(false)
  })
})

describe('ROLE_LABELS', () => {
  it('tiene etiqueta para los tres roles', () => {
    expect(Object.keys(ROLE_LABELS).sort()).toEqual(['admin', 'editor', 'viewer'])
  })
})

describe('roles que se le pueden dar a un invitado', () => {
  it('son editor y lector, nunca administrador', () => {
    expect(INVITABLE_ROLES).toEqual(['editor', 'viewer'])
    expect(isInvitableRole('editor')).toBe(true)
    expect(isInvitableRole('viewer')).toBe(true)
    expect(isInvitableRole('admin')).toBe(false)
  })

  it('rechaza basura', () => {
    expect(isInvitableRole('owner')).toBe(false)
    expect(isInvitableRole('')).toBe(false)
    expect(isInvitableRole(null)).toBe(false)
    expect(isInvitableRole(undefined)).toBe(false)
  })
})

// --- requireEditor / requireAdmin sobre un cliente de Supabase falso ---

const getUser = vi.fn()
const rpc = vi.fn()

vi.mock('@/utils/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser }, rpc }),
}))

const { getGroupContext, requireEditor, requireAdmin } = await import('@/utils/group-context')

function mockMembership(role: string | null, groupId = 'group-1') {
  getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
  rpc.mockResolvedValue({ data: [{ group_id: groupId, role }], error: null })
}

describe('getGroupContext', () => {
  beforeEach(() => {
    getUser.mockReset()
    rpc.mockReset()
  })

  it('devuelve grupo y rol', async () => {
    mockMembership('editor')
    const context = await getGroupContext()
    expect(context.groupId).toBe('group-1')
    expect(context.role).toBe('editor')
  })

  it('falla si no hay sesión', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    await expect(getGroupContext()).rejects.toThrow('No autenticado')
  })

  it('falla si no se pudo resolver el grupo', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } })
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(getGroupContext()).rejects.toThrow('No se pudo inicializar tu espacio personal.')
  })
})

describe('requireEditor', () => {
  beforeEach(() => {
    getUser.mockReset()
    rpc.mockReset()
  })

  it('pasa con rol editor', async () => {
    mockMembership('editor')
    await expect(requireEditor()).resolves.toMatchObject({ role: 'editor' })
  })

  it('pasa con rol admin', async () => {
    mockMembership('admin')
    await expect(requireEditor()).resolves.toMatchObject({ role: 'admin' })
  })

  it('bloquea al lector', async () => {
    mockMembership('viewer')
    await expect(requireEditor()).rejects.toThrow(/solo lectura/i)
  })

  it('bloquea cuando no hay rol', async () => {
    mockMembership(null)
    await expect(requireEditor()).rejects.toThrow(/solo lectura/i)
  })
})

describe('requireAdmin', () => {
  beforeEach(() => {
    getUser.mockReset()
    rpc.mockReset()
  })

  it('pasa con rol admin', async () => {
    mockMembership('admin')
    await expect(requireAdmin()).resolves.toMatchObject({ role: 'admin' })
  })

  it('bloquea al editor', async () => {
    mockMembership('editor')
    await expect(requireAdmin()).rejects.toThrow(/administrador/i)
  })
})
