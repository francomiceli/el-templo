/**
 * Medida y dibujo de texto con espaciado entre letras, sin dependencias del resto del share
 * (fase 225.1, plan 03).
 *
 * Existe porque la pieza nueva comparte estas funciones con las tarjetas del año, y el año no puede
 * depender del compositor viejo de la 223 (`compose-piece.ts`), que se borra más adelante. El
 * código se movió tal cual desde `compose-piece.ts`, que lo re-exporta con los mismos nombres: los
 * tests del año importan de ahí y no se tocan. Recibe el contexto del lienzo por parámetro.
 */
import type { Measure } from './text-wrap'

type SpacingContext = CanvasRenderingContext2D & { letterSpacing?: string }

function hasLetterSpacing(ctx: CanvasRenderingContext2D): boolean {
  return 'letterSpacing' in ctx
}

/** Tamaño en píxeles de una fuente CSS escrita como `800 31.5px 'Montserrat', sans-serif`. */
export function fontSizeOf(font: string): number {
  const match = /(\d+(?:\.\d+)?)px/.exec(font)
  return match ? Number(match[1]) : 0
}

/** Medida de texto sobre `ctx.measureText`, con el espaciado entre letras incluido. */
export function makeMeasure(ctx: CanvasRenderingContext2D): Measure {
  const spacingCtx: SpacingContext = ctx
  return (text, font, letterSpacingEm) => {
    const spacing = letterSpacingEm * fontSizeOf(font)
    ctx.font = font
    if (hasLetterSpacing(ctx)) {
      spacingCtx.letterSpacing = `${spacing}px`
      const width = ctx.measureText(text).width
      spacingCtx.letterSpacing = '0px'
      return width
    }
    return ctx.measureText(text).width + [...text].length * spacing
  }
}

export interface TextStyle {
  font: string
  color: string
  letterSpacingEm: number
  /** Si el texto es más ancho, se achica en horizontal hasta entrar (nunca se sale ni se corta). */
  maxWidth?: number
}

/**
 * Dibuja un texto con espaciado entre letras (con `ctx.letterSpacing` si existe, o letra por letra
 * si no) y garantiza que no pase de `maxWidth`.
 */
export function drawSpaced(
  ctx: CanvasRenderingContext2D,
  measure: Measure,
  text: string,
  x: number,
  y: number,
  style: TextStyle,
): void {
  if (text.length === 0) return
  const spacingCtx: SpacingContext = ctx
  const spacing = style.letterSpacingEm * fontSizeOf(style.font)
  const width = measure(text, style.font, style.letterSpacingEm)
  const squash =
    style.maxWidth !== undefined && width > style.maxWidth && width > 0 ? style.maxWidth / width : 1

  ctx.save()
  try {
    if (squash < 1) {
      ctx.translate(x, y)
      ctx.scale(squash, 1)
      ctx.translate(-x, -y)
    }
    ctx.font = style.font
    ctx.fillStyle = style.color
    if (hasLetterSpacing(ctx)) {
      spacingCtx.letterSpacing = `${spacing}px`
      ctx.fillText(text, x, y)
      spacingCtx.letterSpacing = '0px'
    } else if (spacing === 0) {
      ctx.fillText(text, x, y)
    } else {
      let cursor = x
      for (const char of text) {
        ctx.fillText(char, cursor, y)
        cursor += ctx.measureText(char).width + spacing
      }
    }
  } finally {
    ctx.restore()
  }
}
