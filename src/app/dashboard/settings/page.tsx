import type { Database } from '@/types/database'
import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import { SettingsForm } from './SettingsForm'
import { BonsaiSettings } from './BonsaiSettings'
import { MembersCard } from './MembersCard'
import { GroupSwitcher, type MyGroup } from './GroupSwitcher'
import { isGroupAdmin, type Role } from '@/utils/roles'

export default async function SettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: groupId, error: groupError } = await supabase.rpc('ensure_user_group')
  if (groupError || !groupId) throw new Error('No se pudo cargar el presupuesto.')

  // Get user's family group info
  // Filtrado por grupo: sin esto, .single() reventaría si alguna vez
  // perteneces a más de un grupo.
  const { data: membersInfo } = await supabase
    .from('family_members')
    .select('role, family_groups(name, currency, decimals)')
    .eq('user_id', user.id)
    .eq('group_id', groupId)
    .maybeSingle()

  const familyGroups = membersInfo?.family_groups
  const currentGroup = Array.isArray(familyGroups) ? familyGroups[0] : familyGroups
  const groupName = currentGroup?.name || 'Mi grupo'
  const initialCurrency = currentGroup?.currency || 'USD'
  const initialDecimals = currentGroup?.decimals ?? 2
  const role = (membersInfo?.role || 'viewer') as Role

  // Todos los presupuestos a los que tiene acceso, para poder cambiarse.
  const { data: groupsData } = await supabase.rpc('list_my_groups')
  const groups = (groupsData || []) as MyGroup[]

  // Get members with profile info
  let members: Database['public']['Functions']['get_group_members']['Returns'] = []
  if (groupId) {
    const { data } = await supabase.rpc('get_group_members', {
      target_group_id: groupId,
    })
    members = data || []
  }

  return (
    <div className="budget-workspace editorial-workspace settings-workspace space-y-6">
      <header className="budget-page-header"><h1>Ajustes</h1></header>

      {groups.length > 0 && <GroupSwitcher groups={groups} />}

      <BonsaiSettings />

      <SettingsForm
        initialCurrency={initialCurrency}
        initialDecimals={initialDecimals}
        canEdit={isGroupAdmin(role)}
      />

      <MembersCard
        groupId={groupId}
        groupName={groupName}
        currentUserId={user.id}
        currentUserRole={role}
        members={members.map(m => ({ member_id: m.member_id || '', user_id: m.user_id || '', role: m.role || 'viewer', full_name: m.full_name || '', email: m.email || '', joined_at: m.joined_at || '' }))}
      />
    </div>
  )
}
