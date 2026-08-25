/**
 * Estados vacíos. Antes eran un ícono gris de lucide, el mismo que la app usa
 * para botones y etiquetas: leído rápido parecía que la pantalla había fallado
 * a medio cargar. Estos dibujos son propios, usan los tokens del tema y el
 * acento de marca, y dejan claro que no hay nada porque todavía no hay nada.
 */

function EnvelopeArt() {
  return (
    <svg viewBox="0 0 140 108" fill="none" className="w-36 h-auto" aria-hidden="true">
      <ellipse cx="70" cy="100" rx="44" ry="6" fill="var(--brand)" opacity="0.12" />

      <path
        d="M22 48 L70 14 L118 48"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <circle cx="70" cy="40" r="13" fill="var(--brand)" fillOpacity="0.18" />
      <circle cx="70" cy="40" r="13" stroke="var(--brand)" strokeWidth="2" />
      <path
        d="M70 33.5v13M66 37h8M66 43h8"
        stroke="var(--brand)"
        strokeWidth="2"
        strokeLinecap="round"
      />

      <rect
        x="22"
        y="48"
        width="96"
        height="46"
        rx="7"
        fill="var(--card)"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="2"
      />
      <path
        d="M23 54 L70 84 L117 54"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function LedgerArt() {
  return (
    <svg viewBox="0 0 140 108" fill="none" className="w-36 h-auto" aria-hidden="true">
      <ellipse cx="70" cy="100" rx="40" ry="6" fill="var(--brand)" opacity="0.12" />

      <rect
        x="30"
        y="12"
        width="80"
        height="80"
        rx="9"
        fill="var(--card)"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="2"
      />

      <circle cx="48" cy="34" r="7" fill="var(--brand)" fillOpacity="0.18" />
      <circle cx="48" cy="34" r="7" stroke="var(--brand)" strokeWidth="2" />
      <path d="M48 31v6M45 34h6" stroke="var(--brand)" strokeWidth="2" strokeLinecap="round" />
      <rect x="62" y="31" width="32" height="5" rx="2.5" fill="var(--brand)" fillOpacity="0.35" />

      <circle cx="48" cy="54" r="7" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
      <rect x="62" y="51" width="26" height="5" rx="2.5" fill="currentColor" fillOpacity="0.2" />

      <circle cx="48" cy="74" r="7" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
      <rect x="62" y="71" width="20" height="5" rx="2.5" fill="currentColor" fillOpacity="0.2" />
    </svg>
  )
}

const ART = {
  presupuesto: EnvelopeArt,
  movimientos: LedgerArt,
}

export function EmptyState({
  art,
  title,
  description,
  action,
  className = '',
}: {
  art: keyof typeof ART
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  const Art = ART[art]

  return (
    <div className={`flex flex-col items-center justify-center text-center px-6 py-10 ${className}`}>
      <div className="text-muted-foreground mb-5">
        <Art />
      </div>
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      {description && (
        <p className="text-sm text-muted-foreground mt-1.5 max-w-sm text-balance">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
