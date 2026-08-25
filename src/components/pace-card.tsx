'use client'

import { Gauge, TrendingUp, CheckCircle2, AlertTriangle } from 'lucide-react'
import { formatCurrency } from '@/utils/currency'
import {
  periodPace,
  spendingPace,
  MIN_FRACTION_TO_PROJECT,
  type PaceStatus,
} from '@/utils/pace'

const STATUS_STYLES: Record<Exclude<PaceStatus, 'sin-datos'>, {
  label: string
  /** Para períodos ya cerrados, donde "vas" no aplica */
  pastLabel: string
  badge: string
  bar: string
  icon: typeof CheckCircle2
}> = {
  'al-dia': {
    label: 'Vas al día',
    pastLabel: 'Cerró dentro',
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
    bar: 'bg-emerald-500',
    icon: CheckCircle2,
  },
  'ajustado': {
    label: 'Vas ajustado',
    pastLabel: 'Cerró apretado',
    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
    bar: 'bg-amber-500',
    icon: TrendingUp,
  },
  'sobre-ritmo': {
    label: 'Vas sobre el ritmo',
    pastLabel: 'Cerró excedido',
    badge: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400',
    bar: 'bg-red-500',
    icon: AlertTriangle,
  },
}

function percent(fraction: number): number {
  return Math.round(fraction * 100)
}

/**
 * Compara el avance del período con el del gasto: dice si el dinero se está
 * yendo más rápido que los días, que es lo que un porcentaje suelto no cuenta.
 */
export function PaceCard({
  startDate,
  endDate,
  spent,
  assigned,
  currency,
  decimals,
}: {
  startDate: string
  endDate: string
  spent: number
  assigned: number
  currency: string
  decimals: number
}) {
  const period = periodPace(startDate, endDate)
  if (!period || assigned <= 0) return null

  const pace = spendingPace(spent, assigned, period.elapsedFraction)
  if (pace.status === 'sin-datos') return null

  const style = STATUS_STYLES[pace.status]
  const StatusIcon = style.icon
  const periodPercent = percent(period.elapsedFraction)
  const spentPercent = percent(pace.spentFraction)
  const finished = period.remainingDays === 0
  const canProject = !finished && period.elapsedFraction >= MIN_FRACTION_TO_PROJECT

  return (
    <div className="rounded-2xl border border-border/60 bg-card p-4 sm:p-5 space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5" /> Ritmo del período
          </p>
          <p className="text-sm font-semibold mt-0.5">
            Día {period.elapsedDays} de {period.totalDays}
            {period.remainingDays > 0 && (
              <span className="text-muted-foreground font-normal"> · faltan {period.remainingDays}</span>
            )}
          </p>
        </div>
        <span className={`shrink-0 flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full ${style.badge}`}>
          <StatusIcon className="w-3.5 h-3.5" />
          {finished ? style.pastLabel : style.label}
        </span>
      </div>

      <div className="space-y-2">
        <PaceBar
          label="Período"
          value={`${periodPercent}%`}
          percent={periodPercent}
          barClass="bg-muted-foreground/40"
        />
        <PaceBar
          label="Gastado"
          value={`${spentPercent}%`}
          percent={spentPercent}
          barClass={style.bar}
          marker={periodPercent}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        {finished ? (
          <>
            El período cerró con{' '}
            <span className="font-medium text-foreground tabular-nums">
              {formatCurrency(spent, currency, decimals)}
            </span>{' '}
            de {formatCurrency(assigned, currency, decimals)} asignados.
          </>
        ) : canProject ? (
          <>
            A este ritmo cerrás en{' '}
            <span className="font-medium text-foreground tabular-nums">
              {formatCurrency(pace.projected, currency, decimals)}
            </span>{' '}
            de {formatCurrency(assigned, currency, decimals)} asignados.
          </>
        ) : (
          <>
            Llevás {formatCurrency(spent, currency, decimals)} de{' '}
            {formatCurrency(assigned, currency, decimals)} asignados.
          </>
        )}
      </p>
    </div>
  )
}

function PaceBar({
  label,
  value,
  percent: fill,
  barClass,
  marker,
}: {
  label: string
  value: string
  percent: number
  barClass: string
  marker?: number
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-[11px] text-muted-foreground w-14 shrink-0">{label}</span>
      <div className="relative flex-1">
        <div className="h-2 bg-secondary rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barClass}`}
            style={{ width: `${Math.min(fill, 100)}%` }}
          />
        </div>
        {marker !== undefined && (
          // Dónde debería ir el gasto según el día del período
          <span
            className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-foreground/60 rounded-full"
            style={{ left: `calc(${Math.min(marker, 100)}% - 1px)` }}
            title="Ritmo del período"
          />
        )}
      </div>
      <span className="text-xs font-medium tabular-nums w-10 text-right">{value}</span>
    </div>
  )
}
