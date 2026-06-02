import { createClient } from '@/utils/supabase/client'

/**
 * Check if the user session is still valid.
 * Returns the user if authenticated, or redirects to /login if the session expired.
 */
export async function requireAuth() {
  const supabase = createClient()
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    window.location.href = '/login?error=session_expired'
    return null
  }

  return user
}

/**
 * Wraps an async function to catch auth errors and redirect to login.
 * Use this to wrap data-loading functions in client components.
 */
export function withAuthGuard<T extends (...args: any[]) => Promise<any>>(fn: T): T {
  return (async (...args: any[]) => {
    try {
      return await fn(...args)
    } catch (err: any) {
      // Supabase returns these codes for expired/invalid sessions
      if (
        err?.status === 401 ||
        err?.message?.includes('JWT expired') ||
        err?.message?.includes('not authenticated') ||
        err?.code === 'PGRST301'
      ) {
        window.location.href = '/login?error=session_expired'
        return null
      }
      throw err
    }
  }) as T
}
