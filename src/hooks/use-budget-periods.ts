'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Row } from '@/types/database'
import { requireAuth } from '@/utils/auth-guard'
import { createClient } from '@/utils/supabase/client'
import { fetchBudgetPeriodCounts, fetchBudgetPeriods } from '@/utils/budget-periods-query'
import { TimeoutError, withTimeout } from '@/utils/with-timeout'

type PeriodPage = { rows: Row<'budgets'>[]; total: number; loaded: boolean; loading: boolean; error: string | null }
const emptyPage: PeriodPage = { rows: [], total: 0, loaded: false, loading: false, error: null }

export function useBudgetPeriods() {
  const [active, setActive] = useState(emptyPage)
  const [archived, setArchived] = useState(emptyPage)
  const [currentCount, setCurrentCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const groupId = useRef<string | null>(null)
  const archivedRequested = useRef(false)
  const generation = useRef(0)
  const refreshingRef = useRef(false)
  const requests = useRef<{ active: symbol | null; archived: symbol | null }>({ active: null, archived: null })

  // Las mutaciones vuelven a la primera página: los desplazamientos previos
  // dejan de ser válidos cuando se mueve, elimina o cambia de fecha un período.
  const refresh = useCallback(async () => {
    const version = ++generation.current
    refreshingRef.current = true
    requests.current = { active: null, archived: null }
    try {
      const result = await withTimeout((async () => {
        if (!await requireAuth() || version !== generation.current) return null
        setRefreshing(true)
        setLoadError(null)
        let group = groupId.current
        if (!group) {
          const { data, error } = await createClient().rpc('ensure_user_group')
          if (error || !data) throw error || new Error('No se pudo cargar el grupo.')
          group = data
        }
        const [firstPage, counts, archivedPage] = await Promise.all([
          fetchBudgetPeriods(group, false), fetchBudgetPeriodCounts(group),
          archivedRequested.current ? fetchBudgetPeriods(group, true) : Promise.resolve(null),
        ])
        return { group, firstPage, counts, archivedPage }
      })())
      if (version !== generation.current || !result) return
      groupId.current = result.group
      setActive({ ...emptyPage, ...result.firstPage, loaded: true })
      setArchived(result.archivedPage
        ? { ...emptyPage, ...result.archivedPage, loaded: true }
        : { ...emptyPage, total: result.counts.archived })
      setCurrentCount(result.counts.current)
    } catch (error) {
      if (version === generation.current) setLoadError(error instanceof TimeoutError
        ? 'La conexión está tardando demasiado. Revisa tu internet e intenta de nuevo.'
        : 'Error al cargar los presupuestos.')
    } finally {
      if (version === generation.current) {
        refreshingRef.current = false
        setRefreshing(false)
        setLoading(false)
      }
    }
  }, [])

  const invalidate = useCallback(() => { generation.current++ }, [])
  useEffect(() => {
    void refresh()
    return invalidate
  }, [refresh, invalidate])

  async function loadMore(isArchived: boolean) {
    const key = isArchived ? 'archived' : 'active'
    const page = isArchived ? archived : active
    const setPage = isArchived ? setArchived : setActive
    if (!groupId.current || refreshingRef.current || requests.current[key] || (page.loaded && page.rows.length >= page.total)) return
    if (isArchived) archivedRequested.current = true
    const request = Symbol(key)
    const version = generation.current
    requests.current[key] = request
    setPage(previous => ({ ...previous, loading: true, error: null }))
    try {
      const next = await withTimeout(fetchBudgetPeriods(groupId.current, isArchived, page.rows.length))
      if (version !== generation.current) return
      if (!next.rows.length && page.rows.length < next.total) throw new Error('El historial cambió. Volvé a cargar los períodos.')
      setPage(previous => ({ ...previous, rows: [...previous.rows, ...next.rows.filter(row => !previous.rows.some(existing => existing.id === row.id))],
        total: next.total, loaded: true, loading: false, error: null }))
    } catch {
      if (version === generation.current) setPage(previous => ({ ...previous, loading: false, error: 'No se pudieron cargar los períodos. Intentá de nuevo.' }))
    } finally {
      if (requests.current[key] === request) requests.current[key] = null
    }
  }

  return { active, archived, currentCount, loading, refreshing, loadError, refresh, loadMore }
}
