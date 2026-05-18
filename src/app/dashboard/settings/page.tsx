import { createClient } from '@/utils/supabase/server'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { inviteUser } from '@/app/actions/family'
import { redirect } from 'next/navigation'
import { SettingsForm } from './SettingsForm'

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) redirect('/login')

  const { data: groupId } = await supabase.rpc('ensure_user_group')

  // Get user's family groups and members
  const { data: membersInfo } = await supabase
    .from('family_members')
    .select('role, family_groups(name, currency, decimals)')
    .eq('user_id', user.id)
    .single()

  const familyGroups = membersInfo?.family_groups as any
  const currentGroup = Array.isArray(familyGroups) ? familyGroups[0] : familyGroups
  const groupName = currentGroup?.name
  const initialCurrency = currentGroup?.currency || 'USD'
  const initialDecimals = currentGroup?.decimals ?? 2
  const role = membersInfo?.role

  let members: any[] = []
  if (groupId) {
    const { data: groupMembers } = await supabase
      .from('family_members')
      .select('user_id, role')
      .eq('group_id', groupId)
    
    // Note: Since we can't easily query auth.users from the client without a view,
    // we just show the user IDs or we could create a public.profiles table. 
    // For now, we'll display the IDs.
    members = groupMembers || []
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 mt-8">
      <h2 className="text-3xl font-bold">Configuración</h2>
      
      <SettingsForm initialCurrency={initialCurrency} initialDecimals={initialDecimals} />

      <Card>
        <CardHeader>
          <CardTitle>Mi Grupo Familiar</CardTitle>
          <CardDescription>
            {groupName ? `Perteneces a: ${groupName} (Rol: ${role})` : 'No perteneces a ningún grupo familiar aún.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {role === 'admin' && groupId && (
            <form action={inviteUser} className="space-y-4 max-w-sm mt-4">
              <input type="hidden" name="groupId" value={groupId} />
              <div className="space-y-2">
                <Label htmlFor="email">Invitar nuevo miembro</Label>
                <div className="flex space-x-2">
                  <Input id="email" name="email" type="email" placeholder="Correo del usuario registrado" required />
                  <Button type="submit">Invitar</Button>
                </div>
                <p className="text-xs text-zinc-500">
                  El usuario debe haberse registrado previamente en la aplicación para poder ser vinculado.
                </p>
              </div>
            </form>
          )}

          <div className="mt-8">
            <h3 className="font-semibold mb-4">Miembros actuales:</h3>
            <ul className="space-y-2 text-sm text-zinc-600">
              {members.map(m => (
                <li key={m.user_id} className="p-3 bg-zinc-50 rounded-md border flex justify-between">
                  <span>ID: {m.user_id}</span>
                  <span className="uppercase text-xs font-bold">{m.role}</span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
