import { describe, it, expect, vi } from 'vitest'
import { coverRect, drawCover, toImageSrc } from '../canvas-compose'

// Fase 223, plan 09: lo puro de las funciones de base del canvas. `loadImage`, `ensureFonts` y
// `canvasToJpegBlob` necesitan el navegador y se prueban a través de `composePiece`.

describe('coverRect', () => {
  it('una imagen más ancha que el destino recorta los costados y centra', () => {
    const r = coverRect(2000, 1000, 1080, 1920)
    // Escala 1.92: el alto entra completo y de ancho se toman 1080 / 1.92 = 562.5 px.
    expect(r.sh).toBeCloseTo(1000, 6)
    expect(r.sw).toBeCloseTo(562.5, 6)
    expect(r.sy).toBeCloseTo(0, 6)
    expect(r.sx).toBeCloseTo((2000 - 562.5) / 2, 6)
  })

  it('una imagen más alta que el destino recorta arriba y abajo', () => {
    const r = coverRect(1000, 4000, 1080, 1920)
    expect(r.sw).toBeCloseTo(1000, 6)
    expect(r.sh).toBeCloseTo(1920 / 1.08, 6)
    expect(r.sx).toBeCloseTo(0, 6)
    expect(r.sy).toBeCloseTo((4000 - 1920 / 1.08) / 2, 6)
  })

  it('con anclas 0.22 y 0.38 el recorte se corre a esa fracción', () => {
    const r = coverRect(3000, 2000, 1080, 1920, 0.22, 0.38)
    const centered = coverRect(3000, 2000, 1080, 1920)
    expect(r.sw).toBeCloseTo(centered.sw, 6)
    expect(r.sx).toBeCloseTo((3000 - r.sw) * 0.22, 6)
    expect(r.sx).toBeLessThan(centered.sx)
    const tall = coverRect(1000, 4000, 1080, 1920, 0.22, 0.38)
    expect(tall.sy).toBeCloseTo((4000 - tall.sh) * 0.38, 6)
  })

  it('el recorte nunca se sale de la imagen, ni con anclas fuera de rango', () => {
    const casos: [number, number, number, number, number, number][] = [
      [2000, 1000, 1080, 1920, 0, 0],
      [2000, 1000, 1080, 1920, 1, 1],
      [2000, 1000, 1080, 1920, -3, 9],
      [500, 500, 1080, 1920, 0.5, 0.5],
      [1080, 1920, 1080, 1920, 0.2, 0.9],
      [10, 4000, 1080, 1920, 1, 1],
    ]
    for (const [w, h, dw, dh, ax, ay] of casos) {
      const r = coverRect(w, h, dw, dh, ax, ay)
      expect(r.sx).toBeGreaterThanOrEqual(0)
      expect(r.sy).toBeGreaterThanOrEqual(0)
      expect(r.sx + r.sw).toBeLessThanOrEqual(w + 1e-9)
      expect(r.sy + r.sh).toBeLessThanOrEqual(h + 1e-9)
    }
  })

  it('no deforma: el recorte tiene la misma proporción que el destino', () => {
    for (const [w, h] of [
      [2000, 1000],
      [1000, 4000],
      [1080, 1920],
      [777, 1234],
    ] as const) {
      const r = coverRect(w, h, 1080, 1920)
      expect(r.sw / r.sh).toBeCloseTo(1080 / 1920, 6)
    }
  })

  it('con medidas inválidas devuelve la imagen entera sin números raros', () => {
    for (const r of [coverRect(0, 0, 1080, 1920), coverRect(100, 100, 0, 1920)]) {
      expect(Number.isFinite(r.sx + r.sy + r.sw + r.sh)).toBe(true)
    }
  })
})

describe('drawCover', () => {
  it('llama a drawImage con el recorte de origen y el destino completo', () => {
    const drawImage = vi.fn()
    const ctx = { drawImage } as unknown as CanvasRenderingContext2D
    const img = { width: 2000, height: 1000 } as unknown as HTMLImageElement
    drawCover(ctx, img, 1080, 1920)
    expect(drawImage).toHaveBeenCalledTimes(1)
    const args = drawImage.mock.calls[0] as number[]
    expect(args[0]).toBe(img)
    expect(args.slice(5)).toEqual([0, 0, 1080, 1920])
    const r = coverRect(2000, 1000, 1080, 1920)
    expect(args.slice(1, 5)).toEqual([r.sx, r.sy, r.sw, r.sh])
  })
})

describe('toImageSrc', () => {
  it('deja pasar un data: tal cual', () => {
    const src = 'data:image/png;base64,AAAA'
    expect(toImageSrc(src)).toBe(src)
  })

  it('completa un base64 pelado como JPEG', () => {
    expect(toImageSrc('QUJD')).toBe('data:image/jpeg;base64,QUJD')
  })
})
