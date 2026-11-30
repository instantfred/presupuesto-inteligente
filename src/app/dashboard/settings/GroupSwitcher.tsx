'use client'

import { useActionState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { setActiveGroup, renameGroup } from '@/app/actions/settings'
import { ROLE_LABELS, isGroupAdmin, type Role } from '@/utils/roles'
import { Check, CheckCircle, Users } from 'lucide-react'

export type MyGroup = {
  group_id: string
  name: string
  role: Role
  members: number
  is_active: boolean
}

export function GroupSwitcher({ groups }: { groups: MyGroup[] }) {
  const [switchState, switchAction, switchPending] = useActionState(setActiveGroup, null)
  const [renameState, renameAction, renamePending] = useActionState(renameGroup, null)

  // Descartar el documento completo evita conservar formularios y datos
  // financieros del grupo anterior al cambiar de presupuesto.
  useEffect(() => {
    // El cambio de identidad del grupo requiere descartar cachés y estado del documento.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (switchState?.success) window.location.assign('/dashboard')
  }, [switchState])

  const active = groups.find(g => g.is_active)
  const canRename = active ? isGroupAdmin(active.role) : false

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tus presupuestos</CardTitle>
        <CardDescription>
          {groups.length === 1
            ? 'Todo lo que ves en la app pertenece a este presupuesto.'
            : 'Elegí cuál querés usar. La app muestra un presupuesto a la vez.'}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        <ul className="space-y-2">
          {groups.map(group => (
            <li key={group.group_id}>
              <div
                className={`settings-group-row flex items-center gap-3 p-3 rounded-xl border ${
                  group.is_active ? 'bg-brand-soft border-brand-border' : 'border-border/60'
                }`} data-active={group.is_active}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full surface-neutral">
                  {group.is_active
                    ? <Check className="h-4 w-4 text-brand-foreground" />
                    : <Users className="h-4 w-4" />}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{group.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {ROLE_LABELS[group.role]} · {group.members}{' '}
                    {group.members === 1 ? 'miembro' : 'miembros'}
                  </p>
                </div>

                {group.is_active ? (
                  <span className="text-[11px] font-medium uppercase tracking-wide text-brand-foreground shrink-0">
                    En uso
                  </span>
                ) : (
                  <form action={switchAction} className="shrink-0">
                    <input type="hidden" name="groupId" value={group.group_id} />
                    <Button type="submit" variant="outline" size="sm" disabled={switchPending}>
                      {switchPending ? 'Cambiando...' : 'Usar'}
                    </Button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>

        {switchState?.error && (
          <div className="p-3 border surface-danger text-sm rounded-lg">{switchState.error}</div>
        )}

        {canRename && active && (
          <form action={renameAction} className="space-y-2 border-t border-border/50 pt-5">
            <Label htmlFor="group-name">Nombre de este presupuesto</Label>
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                id="group-name"
                name="name"
                defaultValue={active.name}
                maxLength={60}
                required
                className="h-10 flex-1"
              />
              <Button type="submit" disabled={renamePending} className="settings-primary h-10 sm:w-auto">
                {renamePending ? 'Guardando...' : 'Guardar'}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Todos los que comparten este presupuesto van a ver el nombre nuevo.
            </p>

            {renameState?.error && (
              <div className="p-3 border surface-danger text-sm rounded-lg">{renameState.error}</div>
            )}
            {renameState?.success && (
              <div className="p-3 border surface-positive text-sm rounded-lg flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                {renameState.success}
              </div>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  )
}
