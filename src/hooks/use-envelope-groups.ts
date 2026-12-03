'use client'

import { useMemo, useSyncExternalStore } from 'react'

export const ENVELOPE_GROUPS_KEY = 'envelope-category-disclosure-v1'
const CHANGED = 'envelope-category-disclosure-changed'
let fallback: string | null = null
let memoryOnly = false

function read() {
  if (memoryOnly) return fallback
  try { return window.localStorage.getItem(ENVELOPE_GROUPS_KEY) } catch { return fallback }
}

function parse(raw: string | null): Set<string> {
  try {
    const value: unknown = JSON.parse(raw || 'null')
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [])
  } catch { return new Set() }
}

function subscribe(notify: () => void) {
  function storage(event: StorageEvent) {
    if (event.key === ENVELOPE_GROUPS_KEY || event.key === null) notify()
  }
  window.addEventListener(CHANGED, notify)
  window.addEventListener('storage', storage)
  return () => { window.removeEventListener(CHANGED, notify); window.removeEventListener('storage', storage) }
}

/** Se guardan sólo los IDs contraídos: las categorías nuevas empiezan abiertas. */
export function useEnvelopeGroups() {
  const raw = useSyncExternalStore(subscribe, read, () => null)
  const collapsed = useMemo(() => parse(raw), [raw])

  function setExpanded(ids: string[], expanded: boolean) {
    const next = parse(read())
    ids.forEach(id => { if (expanded) next.delete(id); else next.add(id) })
    fallback = JSON.stringify([...next])
    try { window.localStorage.setItem(ENVELOPE_GROUPS_KEY, fallback); memoryOnly = false } catch { memoryOnly = true }
    window.dispatchEvent(new Event(CHANGED))
  }

  return { isExpanded: (id: string) => !collapsed.has(id), setExpanded }
}
