import { describe, it, expect, vi, afterEach } from 'vitest'
import { toDateString, todayLocal, parseDateString, daysFromToday } from '@/utils/date'

afterEach(() => {
  vi.useRealTimers()
})

/** Fija el reloj en un instante UTC (las pruebas corren en America/Costa_Rica, UTC-6). */
function freezeUtc(iso: string) {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(iso))
}

describe('todayLocal', () => {
  it('usa el día local, no el de UTC, en un gasto de la noche', () => {
    // 21 de agosto 02:30 UTC = 20 de agosto 20:30 en Costa Rica
    freezeUtc('2026-08-21T02:30:00Z')
    expect(todayLocal()).toBe('2026-08-20')
  })

  it('devuelve el mismo día durante la mañana', () => {
    freezeUtc('2026-08-20T15:00:00Z')
    expect(todayLocal()).toBe('2026-08-20')
  })

  it('avanza al día siguiente después de la medianoche local', () => {
    // 21 de agosto 06:30 UTC = 21 de agosto 00:30 en Costa Rica
    freezeUtc('2026-08-21T06:30:00Z')
    expect(todayLocal()).toBe('2026-08-21')
  })

  it('cruza bien el fin de mes', () => {
    // 1 de septiembre 03:00 UTC = 31 de agosto 21:00 en Costa Rica
    freezeUtc('2026-09-01T03:00:00Z')
    expect(todayLocal()).toBe('2026-08-31')
  })
})

describe('toDateString', () => {
  it('rellena mes y día con cero', () => {
    expect(toDateString(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(toDateString(new Date(2026, 11, 31))).toBe('2026-12-31')
  })
})

describe('parseDateString', () => {
  it('interpreta la fecha como medianoche local', () => {
    const d = parseDateString('2026-08-20')
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(7)
    expect(d.getDate()).toBe(20)
    expect(d.getHours()).toBe(0)
  })

  it('es la inversa de toDateString', () => {
    expect(toDateString(parseDateString('2026-03-01'))).toBe('2026-03-01')
  })
})

describe('daysFromToday', () => {
  it('cuenta los días que faltan sin importar la hora', () => {
    freezeUtc('2026-08-20T15:00:00Z') // 09:00 local
    expect(daysFromToday('2026-08-31')).toBe(11)

    freezeUtc('2026-08-21T02:30:00Z') // 20:30 local del día 20
    expect(daysFromToday('2026-08-31')).toBe(11)
  })

  it('devuelve 0 para hoy y negativo para fechas pasadas', () => {
    freezeUtc('2026-08-21T02:30:00Z') // 20 de agosto local
    expect(daysFromToday('2026-08-20')).toBe(0)
    expect(daysFromToday('2026-08-18')).toBe(-2)
  })

  it('no se desfasa con el cambio de mes', () => {
    freezeUtc('2026-08-30T18:00:00Z') // 30 de agosto, mediodía local
    expect(daysFromToday('2026-09-02')).toBe(3)
  })
})
