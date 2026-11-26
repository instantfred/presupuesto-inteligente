// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('Favicon compatible con el decodificador de Next.js', () => {
  it('incluye imágenes PNG RGBA de 16, 32 y 48 píxeles', () => {
    const icon = readFileSync('src/app/favicon.ico')
    expect(icon.readUInt16LE(0)).toBe(0)
    expect(icon.readUInt16LE(2)).toBe(1)
    expect(icon.readUInt16LE(4)).toBe(3)

    for (const [index, size] of [16, 32, 48].entries()) {
      const entry = 6 + index * 16
      expect(icon[entry]).toBe(size)
      expect(icon[entry + 1]).toBe(size)
      const offset = icon.readUInt32LE(entry + 12)
      const length = icon.readUInt32LE(entry + 8)
      expect(offset + length).toBeLessThanOrEqual(icon.length)
      const png = icon.subarray(offset, offset + length)
      expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      expect(png.toString('ascii', 12, 16)).toBe('IHDR')
      expect(png.readUInt32BE(16)).toBe(size)
      expect(png.readUInt32BE(20)).toBe(size)
      expect(png[24]).toBe(8) // Profundidad de 8 bits.
      expect(png[25]).toBe(6) // PNG truecolor con alfa (RGBA), requerido para ICO.
    }
  })
})
