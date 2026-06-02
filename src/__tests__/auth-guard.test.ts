import { describe, it, expect, vi, beforeEach } from 'vitest'
import { withAuthGuard } from '@/utils/auth-guard'

describe('withAuthGuard', () => {
  let originalLocation: Location

  beforeEach(() => {
    // Mock window.location
    originalLocation = window.location
    Object.defineProperty(window, 'location', {
      value: { href: '' },
      writable: true,
      configurable: true,
    })
  })

  it('passes through successful calls', async () => {
    const fn = vi.fn().mockResolvedValue('result')
    const guarded = withAuthGuard(fn)

    const result = await guarded('arg1', 'arg2')

    expect(result).toBe('result')
    expect(fn).toHaveBeenCalledWith('arg1', 'arg2')
  })

  it('redirects on 401 error', async () => {
    const fn = vi.fn().mockRejectedValue({ status: 401, message: 'Unauthorized' })
    const guarded = withAuthGuard(fn)

    await guarded()

    expect(window.location.href).toBe('/login?error=session_expired')
  })

  it('redirects on JWT expired error', async () => {
    const fn = vi.fn().mockRejectedValue({ message: 'JWT expired' })
    const guarded = withAuthGuard(fn)

    await guarded()

    expect(window.location.href).toBe('/login?error=session_expired')
  })

  it('re-throws non-auth errors', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('Network failure'))
    const guarded = withAuthGuard(fn)

    await expect(guarded()).rejects.toThrow('Network failure')
  })
})
