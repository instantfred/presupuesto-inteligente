'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { logout } from '@/app/actions/auth'
import Image from 'next/image'
import {
  Wallet,
  LayoutDashboard,
  ListPlus,
  Target,
  Settings,
  LogOut,
  MoreHorizontal,
  PieChart,
  Eye,
} from 'lucide-react'
import { ThemeToggle, ThemeToggleMobile } from '@/components/theme-toggle'
import { useMyRole } from '@/hooks/use-my-role'
import { QuickTransactionSheet } from '@/components/quick-transaction-sheet'
import { QuickActions } from '@/components/quick-actions'

const mainLinks = [
  { href: '/dashboard', label: 'Resumen', icon: LayoutDashboard },
  { href: '/dashboard/envelopes', label: 'Sobres', icon: Wallet },
  { href: '/dashboard/transactions', label: 'Movimientos', icon: ListPlus },
]

// Ahorros pasa acá: los sobres se tocan varias veces por semana y las metas
// una vez al mes, y en 375px no caben cuatro pestañas más el botón flotante.
const secondaryLinks = [
  { href: '/dashboard/savings', label: 'Ahorros', icon: Target },
  { href: '/dashboard/categories', label: 'Categorías', icon: PieChart },
  { href: '/dashboard/settings', label: 'Ajustes', icon: Settings },
]

export function DashboardNav() {
  const pathname = usePathname()
  const [email, setEmail] = useState<string | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const { canEdit, role, groupName } = useMyRole()
  const [quickType, setQuickType] = useState<'expense' | 'income' | null>(null)

  useEffect(() => {
    async function loadUser() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user) setEmail(user.email ?? null)
    }
    loadUser()
  }, [])

  function isActive(href: string) {
    if (href === '/dashboard') return pathname === '/dashboard'
    // La lista de períodos y el reporte cuelgan de Sobres
    if (href === '/dashboard/envelopes') {
      return pathname.startsWith('/dashboard/envelopes') || pathname.startsWith('/dashboard/budgets')
    }
    return pathname.startsWith(href)
  }

  const allLinks = [...mainLinks, ...secondaryLinks]
  const secondaryActive = secondaryLinks.some(link => isActive(link.href))

  return (
    <>
      {/* Mobile Top Bar */}
      {/*
        El alto suma el área segura en vez de descontarla: con border-box, un
        pt-safe sobre h-12 dejaría el logo y el título aplastados contra el
        borde. Así el contenido conserva sus 3rem y el inset queda arriba,
        que es justo el offset con el que los separadores de fecha se pegan
        (top-[calc(3rem+env(safe-area-inset-top))] en Movimientos).
      */}
      <header className="dashboard-mobile-header fixed top-0 left-0 right-0 bg-card/80 backdrop-blur-xl border-b border-border/50 flex items-center gap-2.5 h-[calc(3rem+env(safe-area-inset-top))] md:hidden z-50 px-4 pt-safe">
        <Image src="/icon-sprout-192.png" alt="Presupuesto" width={28} height={28} className="rounded-lg" />
        <span className="font-heading font-bold text-sm tracking-tight">Presupuesto Inteligente</span>
        {groupName && <span className="dashboard-mobile-group truncate" title={groupName}>{groupName}</span>}
      </header>

      {/* Mobile Bottom Navigation */}
      <nav aria-label="Navegación principal" className="dashboard-mobile-nav fixed bottom-0 left-0 right-0 bg-card/80 backdrop-blur-xl border-t border-border/50 flex justify-around items-center h-[calc(4rem+env(safe-area-inset-bottom))] md:hidden z-50 px-1 pb-safe">
        {mainLinks.map(link => {
          const Icon = link.icon
          const active = isActive(link.href)
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center w-full h-full pressable ${
                active ? 'text-brand-foreground' : 'text-muted-foreground/60'
              }`}
            >
              <Icon className={`h-5 w-5 mb-0.5 ${active ? 'stroke-[2.5]' : ''}`} />
              <span className={`text-[10px] ${active ? 'font-semibold' : 'font-medium'}`}>{link.label}</span>
            </Link>
          )
        })}

        {/* FAB — captura rápida; sólo si el rol permite escribir */}
        {canEdit && (
          <div className="relative -top-4">
            <QuickActions onSelect={setQuickType} />
          </div>
        )}

        {/* More menu trigger */}
        <button
          onClick={() => setMoreOpen(true)}
          aria-label="Más opciones"
          aria-expanded={moreOpen}
          data-active={secondaryActive}
          className={`flex flex-col items-center justify-center w-full h-full pressable ${
            secondaryActive ? 'text-brand-foreground' : 'text-muted-foreground/60'
          }`}
        >
          <MoreHorizontal className="h-5 w-5 mb-0.5" />
          <span className="text-[10px] font-medium">Más</span>
        </button>
      </nav>

      {/* Mobile "More" sheet */}
      {moreOpen && (
        <div className="fixed inset-0 z-[60] md:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div
            className="absolute bottom-0 left-0 right-0 bg-card rounded-t-3xl p-5 pb-10 space-y-1 animate-in slide-in-from-bottom duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-border rounded-full mx-auto mb-4" />
            {secondaryLinks.map(link => {
              const Icon = link.icon
              const active = isActive(link.href)
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMoreOpen(false)}
                  className={`flex items-center gap-3 p-3.5 rounded-xl pressable ${
                    active ? 'bg-brand-soft text-brand-foreground font-medium' : 'text-muted-foreground hover:bg-secondary/50'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {link.label}
                </Link>
              )
            })}
            <div className="border-t border-border/50 pt-4 mt-3">
              <ThemeToggleMobile />
              {email && (
                <p className="text-xs text-muted-foreground px-3.5 mb-2 mt-2 truncate">{email}</p>
              )}
              {role === 'viewer' && (
                <p className="flex items-center gap-2 text-xs text-muted-foreground px-3.5 mb-2">
                  <Eye className="h-3.5 w-3.5" /> Solo lectura
                </p>
              )}
              <form action={logout}>
                <button
                  type="submit"
                  className="flex items-center gap-3 p-3.5 rounded-xl text-muted-foreground hover:bg-secondary/50 w-full transition-colors"
                >
                  <LogOut className="h-5 w-5" />
                  Cerrar sesión
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <nav aria-label="Navegación principal" className="dashboard-sidebar hidden md:flex fixed left-0 top-0 bottom-0 z-40 w-56 bg-card border-r border-border/50 flex-col p-5">
        <div className="flex items-center gap-2.5 mb-10">
          <div className="h-9 w-9 bg-zinc-900 rounded-xl flex items-center justify-center overflow-hidden shrink-0">
            <Image src="/icon-sprout-192.png" alt="Presupuesto" width={36} height={36} className="object-contain" />
          </div>
          <div className="min-w-0">
            <span className="block font-heading font-semibold text-base tracking-tight leading-tight">Presupuesto</span>
            {/* Con más de un presupuesto hace falta saber en cuál estás parado */}
            {groupName && (
              <span className="block text-[11px] text-muted-foreground truncate">{groupName}</span>
            )}
          </div>
        </div>

        {canEdit && (
          <QuickActions desktop onSelect={setQuickType} />
        )}

        <div className="flex flex-col gap-1 flex-1">
          {allLinks.map((link, i) => {
            const Icon = link.icon
            const active = isActive(link.href)
            return (
              <div key={link.href}>
                {i === mainLinks.length && (
                  <div className="border-t border-border/50 my-3" />
                )}
                <Link
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] transition-colors ${
                    active
                      ? 'bg-brand-soft text-brand-foreground font-semibold'
                      : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" /> {link.label}
                </Link>
              </div>
            )
          })}
        </div>

        {/* User section */}
        <div className="border-t border-border/50 pt-4 space-y-1">
          <ThemeToggle />
          {email && (
            <p className="text-xs text-muted-foreground truncate mb-1 px-3">{email}</p>
          )}
          {role === 'viewer' && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground mb-1 px-3">
              <Eye className="h-3.5 w-3.5" /> Solo lectura
            </p>
          )}
          <form action={logout}>
            <button
              type="submit"
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-secondary w-full transition-colors"
            >
              <LogOut className="h-[18px] w-[18px]" /> Cerrar sesión
            </button>
          </form>
        </div>
      </nav>

      {canEdit && quickType && <QuickTransactionSheet key={quickType} type={quickType} onClose={() => setQuickType(null)} />}
    </>
  )
}
