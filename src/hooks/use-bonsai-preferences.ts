'use client'

import { useMemo, useSyncExternalStore } from 'react'

export type BonsaiPreferences = { illustrations: boolean; motion: 'system' | 'off' }
const DEFAULTS: BonsaiPreferences = { illustrations: true, motion: 'system' }
export const BONSAI_PREFERENCES_KEY = 'bonsai-preferences-v1'
const CHANGED = 'bonsai-preferences-changed'
let fallback: string | null = null
let storageUnavailable = false

function read() {
  if (storageUnavailable) return fallback
  try { return window.localStorage.getItem(BONSAI_PREFERENCES_KEY) } catch { return fallback }
}

function parse(raw: string | null): BonsaiPreferences {
  try {
    const value = JSON.parse(raw || 'null')
    return { illustrations: value?.illustrations !== false, motion: value?.motion === 'off' ? 'off' : 'system' }
  } catch { return DEFAULTS }
}

function subscribe(notify: () => void) {
  function storage(event: StorageEvent) {
    if (event.key === BONSAI_PREFERENCES_KEY || event.key === null) notify()
  }
  window.addEventListener(CHANGED, notify)
  window.addEventListener('storage', storage)
  return () => { window.removeEventListener(CHANGED, notify); window.removeEventListener('storage', storage) }
}

export function useBonsaiPreferences() {
  const raw = useSyncExternalStore(subscribe, read, () => null)
  const preferences = useMemo(() => parse(raw), [raw])

  function updatePreferences(patch: Partial<BonsaiPreferences>) {
    const next = JSON.stringify({ ...parse(read()), ...patch })
    fallback = next
    try { window.localStorage.setItem(BONSAI_PREFERENCES_KEY, next); storageUnavailable = false } catch { storageUnavailable = true }
    window.dispatchEvent(new Event(CHANGED))
  }

  return { preferences, updatePreferences }
}
