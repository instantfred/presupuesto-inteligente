import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { EmojiPicker } from '@/components/emoji-picker'

describe('EmojiPicker', () => {
  it('renders with placeholder when no value', () => {
    render(<EmojiPicker value="" onChange={() => {}} />)
    expect(screen.getByText('Elegir...')).toBeInTheDocument()
  })

  it('renders the selected emoji', () => {
    render(<EmojiPicker value="🛒" onChange={() => {}} />)
    expect(screen.getByText('🛒')).toBeInTheDocument()
  })

  it('opens the picker on click', () => {
    render(<EmojiPicker value="" onChange={() => {}} />)
    fireEvent.click(screen.getByText('Elegir...'))
    // Should see category tabs
    expect(screen.getByText('Comida')).toBeInTheDocument()
    expect(screen.getByText('Finanzas')).toBeInTheDocument()
  })

  it('calls onChange when an emoji is selected', () => {
    const onChange = vi.fn()
    render(<EmojiPicker value="" onChange={onChange} />)

    // Open picker
    fireEvent.click(screen.getByText('Elegir...'))
    // Click first emoji in Comida tab (🛒)
    fireEvent.click(screen.getByText('🛒'))

    expect(onChange).toHaveBeenCalledWith('🛒')
  })

  it('includes a hidden input with the value', () => {
    const { container } = render(<EmojiPicker value="💰" onChange={() => {}} name="icon" />)
    const hidden = container.querySelector('input[type="hidden"]') as HTMLInputElement
    expect(hidden).toBeTruthy()
    expect(hidden.name).toBe('icon')
    expect(hidden.value).toBe('💰')
  })

  it('clears value when X is clicked', () => {
    const onChange = vi.fn()
    render(<EmojiPicker value="🏠" onChange={onChange} />)

    // The X button is inside the trigger
    const clearBtn = screen.getByText('🏠').parentElement?.querySelector('[class*="hover"]')
    if (clearBtn) fireEvent.click(clearBtn)

    expect(onChange).toHaveBeenCalledWith('')
  })

  it('cierra con Escape desde una opción y devuelve el foco al selector', () => {
    render(<EmojiPicker id="category-icon" value="" onChange={() => {}} />)
    const trigger = screen.getByRole('button', { name: 'Elegir icono' })
    fireEvent.click(trigger)
    const option = screen.getByRole('button', { name: '🛒' })
    option.focus()
    fireEvent.keyDown(option, { key: 'Escape' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Finanzas' })).not.toBeInTheDocument()
  })

})
