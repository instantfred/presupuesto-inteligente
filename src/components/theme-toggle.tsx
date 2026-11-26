'use client'

import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'

function subscribe(listener: () => void) {
  const observer = new MutationObserver(listener)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

function useTheme() {
  const dark = useSyncExternalStore(subscribe, () => document.documentElement.classList.contains('dark'), () => false)
  function toggle() {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    try { localStorage.setItem('theme', next ? 'dark' : 'light') } catch { /* almacenamiento deshabilitado */ }
  }
  return { dark, toggle }
}

export function ThemeToggle() {
  const { dark, toggle } = useTheme()

  return (
    <button
      onClick={toggle}
      className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-muted-foreground hover:text-foreground hover:bg-secondary w-full transition-colors"
      title={dark ? 'Modo claro' : 'Modo oscuro'}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
      {dark ? 'Modo claro' : 'Modo oscuro'}
    </button>
  )
}

/** Compact version for mobile more menu */
export function ThemeToggleMobile() {
  const { dark, toggle } = useTheme()

  return (
    <button
      onClick={toggle}
      className="flex items-center gap-3 p-3.5 rounded-xl text-muted-foreground hover:bg-secondary/50 w-full transition-colors"
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      {dark ? 'Modo claro' : 'Modo oscuro'}
    </button>
  )
}
