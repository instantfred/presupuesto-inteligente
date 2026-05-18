'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/utils/supabase/client'
import { logout } from '@/app/actions/auth'
import { Button } from '@/components/ui/button'
import {
  Wallet,
  ListPlus,
  PlusCircle,
  Target,
  Settings,
  LogOut,
  MoreHorizontal,
  PieChart,
  X,
} from 'lucide-react'

const mainLinks = [
  { href: '/dashboard', label: 'Presupuesto', icon: Wallet },
  { href: '/dashboard/transactions', label: 'Movimientos', icon: ListPlus },
  { href: '/dashboard/savings', label: 'Ahorros', icon: Target },
]

const secondaryLinks = [
  { href: '/dashboard/categories', label: 'Categorías', icon: PieChart },
  { href: '/dashboard/settings', label: 'Ajustes', icon: Settings },
]

export function DashboardNav() {
  const pathname = usePathname()
  const [email, setEmail] = useState<string | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)

  useEffect(() => {
    async function loadUser() {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user) setEmail(user.email ?? null)
    }
    loadUser()
  }, [])

  function isActive(href: string) {
    if (href === '/dashboard') return pathname === '/dashboard' || pathname.startsWith('/dashboard/budgets')
    return pathname.startsWith(href)
  }

  const allLinks = [...mainLinks, ...secondaryLinks]

  return (
    <>
      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-zinc-200 flex justify-around items-center h-16 md:hidden z-50 px-2 pb-safe">
        {mainLinks.map(link => {
          const Icon = link.icon
          const active = isActive(link.href)
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex flex-col items-center justify-center w-full h-full transition-colors ${active ? 'text-black' : 'text-zinc-400 hover:text-zinc-600'}`}
            >
              <Icon className="h-5 w-5 mb-1" />
              <span className="text-[10px] font-medium">{link.label}</span>
            </Link>
          )
        })}

        {/* FAB */}
        <div className="relative -top-5">
          <Link
            href="/dashboard/transactions/new"
            className="flex items-center justify-center bg-black text-white h-14 w-14 rounded-full shadow-lg hover:scale-105 transition-transform"
          >
            <PlusCircle className="h-6 w-6" />
          </Link>
        </div>

        {/* More menu trigger */}
        <button
          onClick={() => setMoreOpen(true)}
          className={`flex flex-col items-center justify-center w-full h-full transition-colors ${
            secondaryLinks.some(l => isActive(l.href)) ? 'text-black' : 'text-zinc-400 hover:text-zinc-600'
          }`}
        >
          <MoreHorizontal className="h-5 w-5 mb-1" />
          <span className="text-[10px] font-medium">Más</span>
        </button>
      </nav>

      {/* Mobile "More" sheet */}
      {moreOpen && (
        <div className="fixed inset-0 z-[60] md:hidden" onClick={() => setMoreOpen(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <div
            className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl p-4 pb-8 space-y-1"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <span className="font-semibold text-sm">Más opciones</span>
              <button onClick={() => setMoreOpen(false)} className="p-1 text-zinc-400 hover:text-black">
                <X className="w-5 h-5" />
              </button>
            </div>
            {secondaryLinks.map(link => {
              const Icon = link.icon
              const active = isActive(link.href)
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
                    active ? 'bg-zinc-100 text-black font-medium' : 'text-zinc-600 hover:bg-zinc-50'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {link.label}
                </Link>
              )
            })}
            <div className="border-t pt-3 mt-3">
              {email && (
                <p className="text-xs text-zinc-400 px-3 mb-2 truncate">{email}</p>
              )}
              <form action={logout}>
                <button
                  type="submit"
                  className="flex items-center gap-3 p-3 rounded-lg text-zinc-600 hover:bg-zinc-50 w-full"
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
      <nav className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 bg-white border-r flex-col p-4">
        <div className="font-bold text-xl mb-8 flex items-center">
          <Wallet className="mr-2" /> Presupuesto
        </div>

        <div className="flex flex-col space-y-1 flex-1">
          {allLinks.map((link, i) => {
            const Icon = link.icon
            const active = isActive(link.href)
            return (
              <div key={link.href}>
                {i === mainLinks.length && (
                  <div className="border-t my-3" />
                )}
                <Link
                  href={link.href}
                  className={`flex items-center p-3 rounded-lg transition-colors ${
                    active
                      ? 'bg-zinc-900 text-white font-medium'
                      : 'text-zinc-600 hover:bg-zinc-100'
                  }`}
                >
                  <Icon className="h-5 w-5 mr-3" /> {link.label}
                </Link>
              </div>
            )
          })}
        </div>

        {/* User section at bottom */}
        <div className="border-t pt-4 mt-4">
          {email && (
            <p className="text-xs text-zinc-400 truncate mb-2 px-3">{email}</p>
          )}
          <form action={logout}>
            <Button variant="ghost" size="sm" type="submit" className="w-full justify-start text-zinc-500 hover:text-zinc-800">
              <LogOut className="h-4 w-4 mr-2" /> Cerrar sesión
            </Button>
          </form>
        </div>
      </nav>
    </>
  )
}
