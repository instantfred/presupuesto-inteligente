import { parseAmount } from '@/utils/currency'

export type SavingsGoal = {
  id: string; name: string; target_amount: number; mode: number; frequency: string
  deadline: string | null; periodic_capacity: number | null; status: string; created_at: string
}
export type SavingsContribution = { id: string; goal_id: string; amount: number; date: string; note: string | null }

export function savingsProgress(targetAmount: number, savedAmount: number, decimals = 2) {
  const target = Math.max(0, parseAmount(targetAmount))
  const saved = Math.max(0, parseAmount(savedAmount))
  const percentage = target > 0 ? Math.min(100, saved / target * 100) : 0
  const nextMilestone = [25, 50, 75, 100].find(value => percentage < value) ?? 100
  const unit = 10 ** decimals
  return {
    target, saved, percentage, remaining: Math.max(0, target - saved),
    reached: target > 0 && saved >= target,
    nextMilestone,
    // Redondear hacia arriba evita sugerir un aporte de cero antes del hito.
    toNextMilestone: Math.max(0, Math.ceil(Math.max(0, target * nextMilestone / 100 - saved) * unit - 1e-7) / unit),
  }
}
