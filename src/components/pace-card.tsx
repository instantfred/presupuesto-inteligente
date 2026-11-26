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
    badge: 'surface-positive',
    bar: 'bg-positive',
    icon: CheckCircle2,
  },
  'ajustado': {
    label: 'Vas ajustado',
    pastLabel: 'Cerró apretado',
    badge: 'surface-caution',
    bar: 'bg-caution',
    icon: TrendingUp,
  },
  'sobre-ritmo': {
    label: 'Vas sobre el ritmo',
    pastLabel: 'Exceso de gastos',
    badge: 'surface-danger',
    bar: 'bg-danger',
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
  compact = false,
}: {
  startDate: string
  endDate: string
  spent: number
  assigned: number
  currency: string
  decimals: number
  compact?: boolean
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

  if (compact) return (
    <details className={`budget-pace ${style.badge}`}>
      <summary>
        <StatusIcon aria-hidden="true" className="h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{finished ? style.pastLabel : style.label}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {spentPercent}% de lo asignado usado · {finished
              ? `Cierre: ${formatCurrency(spent, currency, decimals)}`
              : canProject ? `Proyección al cierre: ${formatCurrency(pace.projected, currency, decimals)}`
              : `${formatCurrency(spent, currency, decimals)} de ${formatCurrency(assigned, currency, decimals)}`}
          </span>
        </span>
        <span className="budget-pace-preview" aria-hidden="true"><span style={{ width: `${Math.min(spentPercent, 100)}%` }} /><b style={{ left: `${Math.min(periodPercent, 100)}%` }} /></span>
        <span className="budget-pace-cue">Ver ritmo</span>
      </summary>
      <div className="budget-pace-detail">
        <p className="mb-3 text-xs text-muted-foreground">Ritmo del período · Día {period.elapsedDays} de {period.totalDays}{period.remainingDays > 0 && ` · faltan ${period.remainingDays}`}</p>
        <div className="space-y-2">
          <PaceBar label="Período" value={`${periodPercent}%`} percent={periodPercent} barClass="bg-muted-foreground/40" />
          <PaceBar label="Gastado" value={`${spentPercent}%`} percent={spentPercent} barClass={style.bar} marker={periodPercent} />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Asignado: <span className="amount">{formatCurrency(assigned, currency, decimals)}</span>. La marca indica el avance de los días.</p>
      </div>
    </details>
  )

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
            <span className="font-medium text-foreground amount">
              {formatCurrency(spent, currency, decimals)}
            </span>{' '}
            de {formatCurrency(assigned, currency, decimals)} asignados.
          </>
        ) : canProject ? (
          <>
            A este ritmo cerrás en{' '}
            <span className="font-medium text-foreground amount">
              {formatCurrency(pace.projected, currency, decimals)}
            </span>{' '}
            de {formatCurrency(assigned, currency, decimals)} asignados.
          </>
        ) : (
          <>
            Llevás <span className="tabular-nums">{formatCurrency(spent, currency, decimals)}</span> de{' '}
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
