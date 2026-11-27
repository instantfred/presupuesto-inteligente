import { formatCurrency } from '@/utils/currency'

export function SavingsProjection({ mode, targetAmount, calculatedQuota, calculatedDate, periodicCapacity, frequency, currency, decimals }: {
  mode: 1 | 2; targetAmount: number; calculatedQuota: number; calculatedDate: string; periodicCapacity: number
  frequency: string; currency: string; decimals: number
}) {
  const ready = targetAmount > 0 && (mode === 1 ? calculatedQuota > 0 : periodicCapacity > 0 && Boolean(calculatedDate))
  return <aside className="savings-projection" aria-label="Proyección de la meta" aria-live="polite">
    <p className="budget-eyebrow">Tu plan, paso a paso</p>
    <h3>{mode === 1 ? 'Una meta grande, en aportes pequeños.' : 'Tu ritmo también puede ser el plan.'}</h3>
    {ready ? <>
      <p>{mode === 1 ? `Para llegar a ${formatCurrency(targetAmount, currency, decimals)}, el aporte estimado sería:`
        : `Con ${formatCurrency(periodicCapacity, currency, decimals)} cada ${frequency === 'monthly' ? 'mes' : 'quincena'}, la fecha estimada sería:`}</p>
      <div className="savings-projection-value amount">{mode === 1 ? formatCurrency(calculatedQuota, currency, decimals) : calculatedDate}</div>
      {mode === 1 && <span>por {frequency === 'monthly' ? 'mes' : 'quincena'}</span>}
      <p className="savings-projection-note">Estimación con períodos de {frequency === 'monthly' ? '30' : '15'} días y aportes constantes, sin rendimientos.</p>
    </> : <p>{mode === 1 ? 'Elegí un monto y una fecha futura para ver cuánto aportar por período.' : 'Indicá el monto y tu capacidad por período para estimar cuándo llegarías.'}</p>}
  </aside>
}
