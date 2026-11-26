import { createClient } from '@/utils/supabase/client'

/**
 * Check if the user session is still valid.
 * Returns the user if authenticated, or redirects to /login if the session expired.
 */
export async function requireAuth() {
  const supabase = createClient()
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    // La sesión expiró: descartar el estado del documento.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/login?error=session_expired'
    return null
  }

  return user
}

/**
 * Wraps an async function to catch auth errors and redirect to login.
 * Use this to wrap data-loading functions in client components.
 */
export function withAuthGuard<Args extends unknown[], Result>(fn: (...args: Args) => Promise<Result>) {
  return async (...args: Args): Promise<Result | null> => {
    try {
      return await fn(...args)
    } catch (error: unknown) {
      const err = typeof error === 'object' && error !== null ? error as { status?: number; message?: string; code?: string } : null
      if (err?.status === 401 || err?.message?.includes('JWT expired') || err?.message?.includes('not authenticated') || err?.code === 'PGRST301') {
        // Reiniciar el documento descarta también el estado financiero en memoria.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = '/login?error=session_expired'
        return null
      }
      throw error
    }
  }
}
