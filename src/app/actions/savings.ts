'use server'

import type { ActionResult } from '@/utils/action-result'

import { toDateString } from '@/utils/date'
import { revalidatePath } from 'next/cache'
import { requireEditor } from '@/utils/group-context'
import { money, date as validDate, uuid, text, oneOf, InputError } from '@/utils/validation'
import { requireGroupResource } from '@/utils/group-resources'
import { actionError } from '@/utils/action-errors'

export async function createSavingsGoal(_prevState: unknown, formData: FormData): Promise<{ error?: string; success?: string }> {
  try {
    const name = text(formData.get('name'), 'Nombre')
    const targetAmount = money(formData.get('targetAmount'))
    const mode = Number(oneOf(formData.get('mode'), ['1', '2'], 'Modo'))
    const frequency = oneOf(formData.get('frequency'), ['monthly', 'bi-weekly'], 'Frecuencia')
    const deadline = mode === 1 ? validDate(formData.get('deadline')) : null
    const periodicCapacity = mode === 2 ? money(formData.get('periodicCapacity')) : null
    const { groupId, supabase } = await requireEditor()

    const { error } = await supabase.from('savings_goals').insert([
      {
        group_id: groupId,
        name,
        target_amount: targetAmount,
        mode,
        frequency,
        deadline,
        periodic_capacity: periodicCapacity
      }
    ])

    if (error) {
      return actionError(error)
    }

    revalidatePath('/dashboard/savings')
    return { success: 'Meta guardada exitosamente.' }
  } catch (error) {
    return actionError(error)
  }
}

export async function updateSavingsGoal(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  try {
    const id = uuid(formData.get('id'))
    const name = text(formData.get('name'), 'Nombre')
    const targetAmount = money(formData.get('targetAmount'))
    const frequency = oneOf(formData.get('frequency'), ['monthly', 'bi-weekly'], 'Frecuencia')
    const updates: { name: string; target_amount: number; frequency: string; deadline?: string; periodic_capacity?: number } = {
      name, target_amount: targetAmount, frequency,
    }
    const deadline = formData.get('deadline')
    const periodicCapacity = formData.get('periodicCapacity')
    if (deadline) updates.deadline = validDate(deadline)
    if (periodicCapacity) updates.periodic_capacity = money(periodicCapacity)
    const { groupId, supabase } = await requireEditor()

    const { data: affected, error } = await supabase
      .from('savings_goals')
      .update(updates)
      .eq('id', id)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) {
      return actionError(error)
    }

    revalidatePath('/dashboard/savings')
    return { success: 'Meta actualizada exitosamente.' }
  } catch (error) {
    return actionError(error)
  }
}

export async function deleteSavingsGoal(id: string): Promise<ActionResult> {
  try {
    uuid(id)
    const { groupId, supabase } = await requireEditor()

    const { data: affected, error } = await supabase
      .from('savings_goals')
      .delete()
      .eq('id', id)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) throw error

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}

export async function completeSavingsGoal(id: string): Promise<ActionResult> {
  try {
    uuid(id)
    const { groupId, supabase } = await requireEditor()

    const { data: affected, error } = await supabase
      .from('savings_goals')
      .update({ status: 'completed' })
      .eq('id', id)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) throw error

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}

export async function archiveSavingsGoal(id: string): Promise<ActionResult> {
  try {
    uuid(id)
    const { groupId, supabase } = await requireEditor()

    const { data: affected, error } = await supabase
      .from('savings_goals')
      .update({ status: 'archived' })
      .eq('id', id)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) throw error

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}

export async function addContribution(_prevState: unknown, formData: FormData): Promise<ActionResult> {
  try {
    const goalId = uuid(formData.get('goalId'), 'Meta')
    const amount = money(formData.get('amount'))
    const date = validDate(formData.get('date') || toDateString(new Date()))
    const note = text(formData.get('note'), 'Nota', 2000, true)
    const context = await requireEditor()
    const { groupId, supabase } = context
    await requireGroupResource(context, 'savings_goals', goalId)

    const { error } = await supabase.from('savings_contributions').insert([
      {
        group_id: groupId,
        goal_id: goalId,
        amount,
        // El formulario siempre manda la fecha local del dispositivo; esto es
        // sólo una red de seguridad (usa el reloj del servidor, en UTC).
        date: date || toDateString(new Date()),
        note: note || null,
      }
    ])

    if (error) {
      return actionError(error)
    }

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}

export async function deleteContribution(id: string): Promise<ActionResult> {
  try {
    uuid(id)
    const { groupId, supabase } = await requireEditor()

    const { data: affected, error } = await supabase
      .from('savings_contributions')
      .delete()
      .eq('id', id)
      .eq('group_id', groupId).select('id').maybeSingle()

    if (!error && !affected) throw new InputError('El registro ya no está disponible.')

    if (error) throw error

    revalidatePath('/dashboard/savings')
    return { success: true }
  } catch (error) {
    return actionError(error)
  }
}
