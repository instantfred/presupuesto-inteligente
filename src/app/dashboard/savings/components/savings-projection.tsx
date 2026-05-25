import { formatCurrency } from '@/utils/currency'

type SavingsProjectionProps = {
  mode: 1 | 2
  targetAmount: number
  calculatedQuota: number
  calculatedDate: string
  periodicCapacity: number
  frequency: string
  currency: string
  decimals: number
}

export function SavingsProjection({
  mode,
  targetAmount,
  calculatedQuota,
  calculatedDate,
  periodicCapacity,
  frequency,
  currency,
  decimals,
}: SavingsProjectionProps) {
  if (targetAmount <= 0) return null

  return (
    <div className="rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 text-white p-6 shadow-2xl shadow-zinc-900/20 overflow-hidden relative h-fit">
      <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/[0.03] rounded-full blur-2xl" />
      <p className="text-xs text-zinc-400 uppercase tracking-widest mb-4">Proyección</p>
      {mode === 1 ? (
        <div className="space-y-3">
          <p className="text-sm text-zinc-400">
            Para alcanzar {formatCurrency(targetAmount, currency, decimals)} deberás ahorrar:
          </p>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold tracking-tight tabular-nums text-emerald-400">
              {formatCurrency(calculatedQuota, currency, decimals)}
            </span>
            <span className="text-zinc-500 text-sm">/ {frequency === 'monthly' ? 'mes' : 'quincena'}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-zinc-400">
            Ahorrando {formatCurrency(periodicCapacity, currency, decimals)} cada {frequency === 'monthly' ? 'mes' : 'quincena'}, alcanzarás tu meta:
          </p>
          <div className="text-3xl font-bold tracking-tight text-amber-400">
            {calculatedDate || '...'}
          </div>
        </div>
      )}
    </div>
  )
}
