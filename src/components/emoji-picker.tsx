'use client'

import { useState, useRef, useEffect } from 'react'
import { X } from 'lucide-react'

const EMOJI_CATEGORIES: Record<string, string[]> = {
  'Comida': [
    '🛒', '🍽️', '🥘', '🍕', '🍔', '☕', '🍺', '🧁', '🍎', '🥗',
    '🍣', '🌮', '🍩', '🥐', '🧃', '🍷', '🥩', '🐟',
  ],
  'Hogar': [
    '🏠', '🏡', '🔑', '🛋️', '🛏️', '💡', '🔌', '🚿', '🧹', '🧺',
    '🪴', '🏗️', '🔧', '🪛',
  ],
  'Transporte': [
    '🚗', '🚌', '🚇', '✈️', '⛽', '🚲', '🛵', '🚕', '🅿️', '🛣️',
  ],
  'Salud': [
    '🏥', '💊', '🩺', '🦷', '👓', '🧘', '💪', '🏃', '🩹', '❤️',
  ],
  'Educación': [
    '📚', '🎓', '✏️', '💻', '🎨', '🎵', '📖', '🏫', '📝', '🔬',
  ],
  'Entretenimiento': [
    '🎬', '🎮', '🎭', '🎪', '🎤', '📺', '🎧', '🎲', '🏖️', '⚽',
  ],
  'Finanzas': [
    '💰', '💵', '💳', '🏦', '📊', '📈', '📉', '🪙', '💎', '🧾',
    '💸', '🤑', '📋', '🏧',
  ],
  'Ropa y Persona': [
    '👕', '👗', '👟', '💇', '💄', '👜', '🧥', '👔', '🩳', '🧴',
  ],
  'Mascotas': [
    '🐕', '🐈', '🐾', '🦴', '🐠', '🐦', '🐇',
  ],
  'Otros': [
    '📦', '🎁', '📱', '🖥️', '📸', '🔒', '⭐', '🌟', '🎯', '🏷️',
    '⚙️', '📌', '🗂️', '🌍',
  ],
}

type EmojiPickerProps = {
  id?: string
  value: string
  onChange: (emoji: string) => void
  name?: string
}

export function EmojiPicker({ id, value, onChange, name = 'icon' }: EmojiPickerProps) {
  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('Comida')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  return (
    <div className="relative" ref={containerRef} onKeyDown={event => {
      if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); containerRef.current?.querySelector('button')?.focus() }
    }}>
      <input type="hidden" name={name} value={value} />
      <button
        id={id}
        type="button"
        aria-label="Elegir icono"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm flex items-center justify-between hover:bg-accent/50 transition-colors"
      >
        <span className={value ? 'text-lg' : 'text-muted-foreground'}>
          {value || 'Elegir...'}
        </span>
        {value && (
          <span
            className="text-muted-foreground hover:text-foreground ml-1"
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
            }}
          >
            <X className="w-3.5 h-3.5" />
          </span>
        )}
      </button>

      {open && (
        <div className="absolute z-50 top-full mt-1 right-0 w-[min(18rem,calc(100vw-3rem))] bg-popover border border-border rounded-lg shadow-lg">
          {/* Tabs */}
          <div className="flex overflow-x-auto gap-0.5 p-1.5 border-b border-border/60 scrollbar-hide">
            {Object.keys(EMOJI_CATEGORIES).map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveTab(cat)}
                className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap transition-colors ${
                  activeTab === cat
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Emoji grid */}
          <div className="p-2 grid grid-cols-7 gap-0.5 max-h-48 overflow-y-auto">
            {EMOJI_CATEGORIES[activeTab].map(emoji => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onChange(emoji)
                  setOpen(false)
                }}
                className={`w-8 h-8 flex items-center justify-center text-lg rounded hover:bg-accent transition-colors ${
                  value === emoji ? 'bg-primary/10 ring-1 ring-primary' : ''
                }`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
