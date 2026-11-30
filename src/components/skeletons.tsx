function Bone({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-foreground/10 ${className}`} />
}

/** La carga mantiene la geometría de la nueva vista, en ambos temas. */
export function DashboardSkeleton({ envelopes = false }: { envelopes?: boolean }) {
  if (!envelopes) return (
    <div className="budget-workspace summary-workspace" role="status" aria-label="Cargando resumen">
      <div className="mb-4 space-y-3"><Bone className="h-8 w-36" /><Bone className="h-4 w-56 max-w-full" /></div>
      <div className="summary-overview">
        <div className="summary-balance space-y-3"><Bone className="h-4 w-28" /><Bone className="h-14 w-56 max-w-full" /><Bone className="h-5 w-full" /></div>
        <div className="summary-pace space-y-4"><Bone className="h-5 w-44 max-w-full bg-white/20" /><Bone className="h-3 w-full bg-white/20" /><Bone className="h-6 w-36 max-w-full bg-white/20" /></div>
      </div>
      <div className="summary-ledger"><div className="space-y-3"><Bone className="h-5 w-36" />{[1, 2, 3].map(row => <Bone key={row} className="h-8 w-full" />)}</div></div>
    </div>
  )

  return (
    <div className="budget-workspace" role="status" aria-label="Cargando sobres">
      <div className="mb-6 space-y-3"><Bone className="h-3 w-36" /><Bone className="h-8 w-44" /><Bone className="h-4 w-56 max-w-full" /></div>
      <div className="budget-balance space-y-5"><Bone className="h-3 w-28" /><Bone className="h-11 w-56 max-w-full" /><div className="budget-balance-footer">{[1, 2].map(i => <div key={i} className="space-y-2"><Bone className="h-3 w-16" /><Bone className="h-5 w-24 max-w-full" /></div>)}</div></div>
      <Bone className="my-4 h-16 w-full rounded-xl" />
      <div className="budget-section"><Bone className="mb-4 h-5 w-36" />
        {[1, 2, 3, 4].map(i => <div key={i} className="flex items-center justify-between gap-4 border-b border-border py-5"><div className="flex-1 space-y-3"><Bone className="h-4 w-36 max-w-full" /><Bone className="h-1.5 w-full max-w-48" /></div><Bone className="h-5 w-20 shrink-0" /></div>)}
      </div>
    </div>
  )
}

/** Transactions table rows skeleton */
export function TransactionsSkeleton() {
  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden" role="status" aria-label="Cargando movimientos">
      <div className="px-4 py-2.5 bg-neutral-soft border-b border-border/60">
        <Bone className="h-3 w-24" />
      </div>
      {[1, 2, 3, 4, 5, 6].map(i => (
        <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-border/30">
          <Bone className="size-9 shrink-0 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Bone className="h-4 w-40 max-w-full" />
            <Bone className="h-3 w-28 max-w-full" />
          </div>
          <Bone className="h-4 w-20" />
        </div>
      ))}
    </div>
  )
}

/** La lista de períodos conserva su estructura durante la carga. */
export function BudgetsSkeleton() {
  return <div className="space-y-3" role="status" aria-label="Cargando presupuestos">
    {[1, 2, 3].map(i => <div key={i} className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <Bone className="size-8 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1 space-y-2"><Bone className="h-4 w-36 max-w-full" /><Bone className="h-3 w-48 max-w-full" /></div>
        <Bone className="h-5 w-14 shrink-0" />
      </div>
      <div className="mt-4 flex justify-between border-t border-border pt-3"><Bone className="h-3 w-12" /><Bone className="h-6 w-32" /></div>
    </div>)}
  </div>
}

/** Lista jerárquica de categorías durante la carga. */
export function CategoriesSkeleton() {
  return <div className="space-y-3" role="status" aria-label="Cargando categorías">
    {[1, 2, 3].map(i => <div key={i} className="rounded-xl border border-border bg-card">
      <div className="flex items-center gap-3 p-3"><Bone className="size-8 shrink-0 rounded-lg" /><Bone className="h-4 w-32 max-w-full" /></div>
      <div className="flex items-center gap-3 border-t border-border p-3 pl-7"><Bone className="size-7 shrink-0 rounded-lg" /><Bone className="h-3 w-28 max-w-full" /></div>
    </div>)}
  </div>
}

export function SavingsSkeleton() {
  return <div className="budget-workspace" role="status" aria-label="Cargando ahorros">
    <div className="mb-6 space-y-3"><Bone className="h-3 w-36" /><Bone className="h-8 w-40" /><Bone className="h-4 w-60 max-w-full" /></div>
    <div className="budget-balance space-y-4"><Bone className="h-6 w-64 max-w-full" /><Bone className="h-12 w-48 max-w-full" /><Bone className="h-20 w-full" /></div>
    <div className="budget-section"><Bone className="mb-4 h-5 w-40" /><div className="budget-alerts">{[1, 2].map(i => <div key={i} className="budget-balance space-y-5"><Bone className="h-5 w-36" /><Bone className="h-8 w-44 max-w-full" /><Bone className="h-2 w-full" /><Bone className="h-11 w-32" /></div>)}</div></div>
  </div>
}

/** Generic page skeleton: title + card */
export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <Bone className="h-8 w-48" />
      <div className="border rounded-xl p-6 space-y-4">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="space-y-2">
            <Bone className="h-4 w-24" />
            <Bone className="h-10 w-full rounded-md" />
          </div>
        ))}
      </div>
    </div>
  )
}
