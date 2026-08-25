'use client'

type TooltipEntry = {
  name?: string
  value?: number
  color?: string
  dataKey?: string | number
  payload?: Record<string, unknown>
}

function dotColor(entry: TooltipEntry, colors?: Record<string, string>): string | undefined {
  const byKey = colors?.[String(entry.dataKey)]
  if (byKey) return byKey
  // Las barras se pintan con un degradado (`url(#…)`), que no sirve de color
  // para el punto; en ese caso mandan los colores que pasa quien lo usa.
  const own = typeof entry.payload?.color === 'string' ? entry.payload.color : entry.color
  return own?.startsWith('url(') ? undefined : own
}

/**
 * Tooltip propio para los gráficos. El de Recharts trae una caja blanca fija
 * con borde gris, que en modo oscuro queda como un parche: este usa los mismos
 * tokens que el resto de la interfaz y cambia con el tema.
 */
export function ChartTooltip({
  active,
  payload,
  label,
  format,
  colors,
}: {
  active?: boolean
  payload?: TooltipEntry[]
  label?: string
  format: (value: number) => string
  colors?: Record<string, string>
}) {
  if (!active || !payload?.length) return null

  return (
    <div className="rounded-lg border border-border/70 bg-popover/95 px-3 py-2 shadow-lg backdrop-blur-sm">
      {label && (
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground mb-1">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, i) => {
          const color = dotColor(entry, colors)
          return (
            <div key={i} className="flex items-center gap-2 text-xs">
              {color && (
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
              )}
              {entry.name && <span className="text-muted-foreground">{entry.name}</span>}
              <span className="font-semibold tabular-nums text-popover-foreground ml-auto">
                {format(entry.value ?? 0)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
