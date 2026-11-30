import Image from 'next/image'

/**
 * El marco compartido de las cuatro pantallas de sesión. Era lo más plano de
 * la app: fondo liso, la marca en un cuadradito de 48px y un formulario suelto
 * sobre el fondo. Como es la primera impresión, acá el fondo lleva un degradado
 * con el acento de marca, el ícono crece y el formulario va en una tarjeta con
 * sombra, que además lo separa del fondo en modo oscuro.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden bg-background p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 h-[460px] w-[680px] -translate-x-1/2 rounded-full opacity-20 blur-3xl dark:opacity-30"
        style={{ background: 'radial-gradient(closest-side, var(--brand), transparent)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-56 left-1/2 h-[420px] w-[560px] -translate-x-1/2 rounded-full opacity-[0.12] blur-3xl dark:opacity-20"
        style={{ background: 'radial-gradient(closest-side, var(--caution), transparent)' }}
      />

      <div className="relative w-full max-w-sm">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="relative mb-4">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-3xl bg-brand opacity-30 blur-xl"
            />
            <Image
              src="/icon-sprout-192.png"
              alt=""
              width={72}
              height={72}
              priority
              className="relative rounded-3xl ring-1 ring-border/70 shadow-xl shadow-foreground/10"
            />
          </div>
          <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-foreground">
            Presupuesto Inteligente
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-2">{title}</h1>
          <p className="text-sm text-muted-foreground mt-1.5 text-balance">{subtitle}</p>
        </div>

        <div className="rounded-2xl border border-border/60 bg-card p-6 shadow-xl shadow-foreground/5 space-y-5">
          {children}
        </div>

        {footer && <div className="mt-5 text-center">{footer}</div>}
      </div>
    </div>
  )
}
