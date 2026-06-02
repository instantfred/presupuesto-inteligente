import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { ToastProvider, useToast } from '@/components/toast'

function TestComponent() {
  const { toast } = useToast()
  return (
    <div>
      <button onClick={() => toast('Éxito!')}>Show success</button>
      <button onClick={() => toast('Error!', 'error')}>Show error</button>
    </div>
  )
}

describe('Toast', () => {
  it('shows a success toast', () => {
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>
    )

    fireEvent.click(screen.getByText('Show success'))
    expect(screen.getByText('Éxito!')).toBeInTheDocument()
  })

  it('shows an error toast', () => {
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>
    )

    fireEvent.click(screen.getByText('Show error'))
    expect(screen.getByText('Error!')).toBeInTheDocument()
  })

  it('dismisses toast on X click', () => {
    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>
    )

    fireEvent.click(screen.getByText('Show success'))
    expect(screen.getByText('Éxito!')).toBeInTheDocument()

    // Click dismiss button
    const dismissBtn = screen.getByText('Éxito!').parentElement?.querySelector('button')
    if (dismissBtn) fireEvent.click(dismissBtn)

    expect(screen.queryByText('Éxito!')).not.toBeInTheDocument()
  })

  it('auto-dismisses after timeout', async () => {
    vi.useFakeTimers()

    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>
    )

    fireEvent.click(screen.getByText('Show success'))
    expect(screen.getByText('Éxito!')).toBeInTheDocument()

    // Advance past the 4s timeout
    await act(async () => {
      vi.advanceTimersByTime(4100)
    })

    expect(screen.queryByText('Éxito!')).not.toBeInTheDocument()

    vi.useRealTimers()
  })
})
