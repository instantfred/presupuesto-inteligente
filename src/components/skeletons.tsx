function Bone({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-foreground/10 ${className}`} />
}

/** Dashboard: hero card + summary cards + envelope cards */
export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      {/* Period header */}
      <div className="space-y-2">
        <Bone className="h-8 w-48" />
        <Bone className="h-4 w-64" />
      </div>

      {/* Hero card */}
      <div className="rounded-2xl bg-zinc-900 p-6 space-y-6">
        <div className="space-y-2">
          <Bone className="h-3 w-32 !bg-zinc-700" />
          <Bone className="h-12 w-56 !bg-zinc-700" />
        </div>
        <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
          {[1, 2, 3].map(i => (
            <div key={i} className="space-y-1.5">
              <Bone className="h-3 w-16 !bg-zinc-700" />
              <Bone className="h-5 w-24 !bg-zinc-700" />
            </div>
          ))}
        </div>
      </div>

      {/* Envelope cards */}
      <div className="space-y-3">
        <Bone className="h-5 w-20" />
        {[1, 2].map(i => (
          <div key={i} className="border rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Bone className="h-3 w-3 rounded-full" />
              <Bone className="h-5 w-32" />
            </div>
            {[1, 2, 3].map(j => (
              <div key={j} className="border rounded-lg p-3 space-y-2">
                <div className="flex justify-between">
                  <Bone className="h-4 w-28" />
                  <Bone className="h-4 w-20" />
                </div>
                <Bone className="h-1.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Transactions table rows skeleton */
export function TransactionsSkeleton() {
  return (
    <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
      <div className="px-4 py-2.5 bg-neutral-soft border-b border-border/60">
        <Bone className="h-3 w-24" />
      </div>
      {[1, 2, 3, 4, 5, 6].map(i => (
        <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-border/30">
          <div className="flex-1 space-y-1.5">
            <Bone className="h-4 w-40" />
            <Bone className="h-3 w-28" />
          </div>
          <Bone className="h-4 w-20" />
        </div>
      ))}
    </div>
  )
}

/** Budgets: form placeholder + list */
export function BudgetsSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map(i => (
        <div key={i} className="flex items-center gap-3 p-3.5 rounded-xl border border-border/60">
          <div className="flex-1 space-y-1.5">
            <Bone className="h-4 w-36" />
            <Bone className="h-3 w-48" />
          </div>
          <Bone className="h-5 w-16 rounded-md" />
        </div>
      ))}
    </div>
  )
}

/** Categories: list items */
export function CategoriesSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map(i => (
        <div key={i} className="bg-neutral-soft rounded-lg border p-3">
          <div className="flex items-center gap-3">
            <Bone className="h-4 w-4 rounded-full" />
            <Bone className="h-4 w-32" />
            <Bone className="h-5 w-14 rounded" />
          </div>
        </div>
      ))}
    </div>
  )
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
