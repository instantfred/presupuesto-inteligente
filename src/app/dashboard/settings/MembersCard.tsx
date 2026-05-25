'use client'

import { useActionState, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { inviteUser, updateMemberRole, removeMember } from '@/app/actions/family'
import { useConfirm } from '@/components/confirm-dialog'
import {
  UserPlus,
  Crown,
  Pencil,
  Eye,
  UserMinus,
  CheckCircle,
  ChevronDown,
} from 'lucide-react'

type Member = {
  member_id: string
  user_id: string
  role: string
  full_name: string
  email: string
  joined_at: string
}

const roleLabels: Record<string, string> = {
  admin: 'Administrador',
  editor: 'Editor',
  viewer: 'Lector',
}

const roleIcons: Record<string, typeof Crown> = {
  admin: Crown,
  editor: Pencil,
  viewer: Eye,
}

const roleColors: Record<string, string> = {
  admin: 'bg-amber-100 text-amber-800',
  editor: 'bg-blue-100 text-blue-800',
  viewer: 'bg-zinc-100 text-zinc-600',
}

export function MembersCard({
  groupId,
  groupName,
  currentUserId,
  currentUserRole,
  members,
}: {
  groupId: string
  groupName: string
  currentUserId: string
  currentUserRole: string
  members: Member[]
}) {
  const isAdmin = currentUserRole === 'admin'
  const confirm = useConfirm()

  const [inviteState, inviteAction, invitePending] = useActionState(inviteUser, null)
  const [roleState, roleAction, rolePending] = useActionState(updateMemberRole, null)
  const [removeState, removeAction, removePending] = useActionState(removeMember, null)
  const [editingRole, setEditingRole] = useState<string | null>(null)

  async function handleRemove(member: Member) {
    const ok = await confirm({
      title: 'Remover miembro',
      description: `¿Estás seguro de que quieres remover a ${member.full_name || member.email} del grupo? Perderá acceso a todos los datos compartidos.`,
      confirmLabel: 'Remover',
      variant: 'danger',
    })
    if (!ok) return

    const fd = new FormData()
    fd.set('groupId', groupId)
    fd.set('userId', member.user_id)
    removeAction(fd)
  }

  async function handleRoleChange(member: Member, newRole: string) {
    setEditingRole(null)
    if (newRole === member.role) return

    const fd = new FormData()
    fd.set('groupId', groupId)
    fd.set('userId', member.user_id)
    fd.set('role', newRole)
    roleAction(fd)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Grupo Familiar</CardTitle>
        <CardDescription>{groupName} &middot; {members.length} {members.length === 1 ? 'miembro' : 'miembros'}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Members list */}
        <div className="space-y-2">
          {members.map((member) => {
            const isMe = member.user_id === currentUserId
            const RoleIcon = roleIcons[member.role] || Eye

            return (
              <div
                key={member.user_id}
                className="flex items-center gap-3 p-3 rounded-xl bg-secondary/50 group"
              >
                {/* Avatar */}
                <div className="h-9 w-9 rounded-full bg-zinc-200 flex items-center justify-center text-sm font-semibold text-zinc-600 shrink-0">
                  {(member.full_name || member.email || '?').charAt(0).toUpperCase()}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium truncate">
                      {member.full_name || 'Sin nombre'}
                    </span>
                    {isMe && (
                      <span className="text-[10px] font-medium text-muted-foreground bg-zinc-200 px-1.5 py-0.5 rounded-full shrink-0">
                        Tú
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                </div>

                {/* Role badge / selector */}
                <div className="relative shrink-0">
                  {isAdmin && !isMe ? (
                    <>
                      <button
                        onClick={() => setEditingRole(editingRole === member.user_id ? null : member.user_id)}
                        className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full cursor-pointer transition-colors hover:ring-2 hover:ring-zinc-300 ${roleColors[member.role]}`}
                      >
                        <RoleIcon className="h-3 w-3" />
                        {roleLabels[member.role]}
                        <ChevronDown className="h-3 w-3" />
                      </button>

                      {editingRole === member.user_id && (
                        <div className="absolute right-0 top-full mt-1 bg-white border border-border rounded-xl shadow-lg p-1 z-10 min-w-[160px]">
                          {(['admin', 'editor', 'viewer'] as const).map((r) => {
                            const Icon = roleIcons[r]
                            return (
                              <button
                                key={r}
                                onClick={() => handleRoleChange(member, r)}
                                disabled={rolePending}
                                className={`flex items-center gap-2 w-full text-left text-sm px-3 py-2 rounded-lg transition-colors ${
                                  member.role === r
                                    ? 'bg-secondary font-medium'
                                    : 'hover:bg-secondary/50'
                                }`}
                              >
                                <Icon className="h-3.5 w-3.5" />
                                {roleLabels[r]}
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <span className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full ${roleColors[member.role]}`}>
                      <RoleIcon className="h-3 w-3" />
                      {roleLabels[member.role]}
                    </span>
                  )}
                </div>

                {/* Remove button (admin only, not self) */}
                {isAdmin && !isMe && (
                  <button
                    onClick={() => handleRemove(member)}
                    disabled={removePending}
                    className="text-muted-foreground/40 hover:text-destructive transition-colors p-1 rounded-lg hover:bg-destructive/10 shrink-0 md:opacity-0 md:group-hover:opacity-100"
                    title="Remover miembro"
                  >
                    <UserMinus className="h-4 w-4" />
                  </button>
                )}
              </div>
            )
          })}
        </div>

        {/* Status messages */}
        {(roleState?.success || removeState?.success) && (
          <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            {roleState?.success || removeState?.success}
          </div>
        )}
        {(roleState?.error || removeState?.error) && (
          <p className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
            {roleState?.error || removeState?.error}
          </p>
        )}

        {/* Invite form (admin only) */}
        {isAdmin && groupId && (
          <div className="border-t border-border/50 pt-5">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              Invitar nuevo miembro
            </h3>
            <form action={inviteAction} className="space-y-3">
              <input type="hidden" name="groupId" value={groupId} />
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  name="email"
                  type="email"
                  placeholder="correo@ejemplo.com"
                  required
                  className="h-10 flex-1"
                />
                <select name="role" defaultValue="editor" className="h-10 sm:w-36">
                  <option value="editor">Editor</option>
                  <option value="viewer">Lector</option>
                </select>
                <Button type="submit" disabled={invitePending} className="h-10 sm:w-auto">
                  {invitePending ? 'Invitando...' : 'Invitar'}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                El usuario debe estar registrado previamente en la aplicación.
              </p>
            </form>

            {inviteState?.success && (
              <div className="mt-3 p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                {inviteState.success}
              </div>
            )}
            {inviteState?.error && (
              <p className="mt-3 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
                {inviteState.error}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
