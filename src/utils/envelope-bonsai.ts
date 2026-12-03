import { MIN_FRACTION_TO_PROJECT, spendingPace } from '@/utils/pace'

export type BonsaiState = 'sprout' | 'healthy' | 'attention' | 'overdrawn' | 'recovering' | 'blooming'

export const BONSAI_LABELS: Record<BonsaiState, string> = {
  sprout: 'Comenzando',
  healthy: 'Dentro del presupuesto',
  attention: 'Gasto adelantado',
  overdrawn: 'Sobregiro',
  recovering: 'Sobregiro cubierto',
  blooming: 'Cerrado dentro del presupuesto',
}

export function envelopeBonsaiState({ assigned, spent, closed, paceFraction, recovered = false }: {
  assigned: number; spent: number; closed: boolean; paceFraction: number | null; recovered?: boolean
}): BonsaiState {
  // La misma tolerancia monetaria que el saldo y el cierre del sobre.
  if (spent - assigned > 0.005) return 'overdrawn'
  if (assigned > 0 && closed) return 'blooming'
  if (assigned <= 0) return 'sprout'
  if (recovered) return 'recovering'
  // Agotar exactamente un sobre puede ser lo esperado (alquiler, servicios).
  if (Math.abs(assigned - spent) < 0.005) return 'healthy'
  if (paceFraction !== null && paceFraction >= MIN_FRACTION_TO_PROJECT) {
    const pace = spendingPace(spent, assigned, paceFraction)
    if (pace.status === 'sobre-ritmo' || pace.status === 'ajustado') return 'attention'
  }
  if (paceFraction !== null && paceFraction < MIN_FRACTION_TO_PROJECT) return 'sprout'
  return 'healthy'
}

/** La madurez depende del tiempo, nunca de cuánto se gasta. */
export function bonsaiGrowth(paceFraction: number | null, closed: boolean): number {
  return closed ? 1 : paceFraction === null ? 0.75 : 0.42 + Math.min(1, Math.max(0, paceFraction)) * 0.58
}
