/**
 * Tu camino (fase 228) — ARCHIVO ÚNICO DE TEXTOS del camino nuevo (R-04 / T-18).
 *
 * Todo texto que el alumno ve en los siete capítulos (apertura, láminas, preguntas, cierres) vive acá.
 * Ningún componente ni util escribe un texto suelto. Está copiado TEXTUAL de los HTML aprobados por Franco
 * (sketches 063 a 069, en `.planning/sketches/`): manda el HTML. Lo controla
 * `test/camino/camino-content-vs-sketch.test.ts`, que lee esos HTML con un parser propio y compara pantalla
 * por pantalla; cambiar una sola letra de acá (o del HTML) pone el test en rojo.
 *
 * Marcas dentro de un texto (las separa `caminoRichParts`, así el reproductor no necesita `v-html`):
 *  - `**…**` negrita dentro de un párrafo (`paragraphs`),
 *  - `[icon:nombre]` ícono de Material Icons dentro del texto de un paso (`steps[].text`).
 *
 * Las imágenes son nombres de archivo de `src/assets/camino/` (capturas de la app real, iguales byte a byte
 * a las del sketch). Los fondos (`CAMINO_BACKGROUNDS`) están en `public/`.
 *
 * El capítulo se identifica por `step` (1 a 7). El `sketch` de cada capítulo dice de qué HTML sale.
 */
import type { CaminoGoal, CaminoPainPoint, CaminoStepNumber } from 'src/types/camino'

export type CaminoScreenKind =
  | 'apertura'
  | 'bienvenida'
  | 'lamina'
  | 'pregunta'
  | 'objetivo'
  | 'dolor'
  | 'cierre'

interface CaminoScreenBase {
  n: number
  kind: CaminoScreenKind
  kicker: string | null
  title: string | null
  /** `.body` del HTML, con `<b>` como `**…**`. */
  paragraphs: string[]
  skip: boolean
  primary: string | null
  secondary: string | null
  hint: string | null
}

/** Aro que marca el botón en una captura, en % del recuadro (`style` del `.ring`). */
export interface CaminoRing {
  left: number
  top: number
  width: number
  height: number
}

export interface CaminoImage {
  src: string
  alt: string
  size: 'full' | 'tall' | 'mid'
  ring: CaminoRing | null
}

/** Un paso de una lámina. `text` puede llevar `[icon:x]`. */
export interface CaminoStepItem {
  n: string
  text: string
  image: CaminoImage | null
}

export type CaminoFigure =
  | { kind: 'bloques'; items: { label: string; title: string; text: string }[] }
  | { kind: 'tipos'; items: { icon: string; text: string }[] }
  | { kind: 'semanas'; bars: { height: number; soft: boolean }[]; caption: string }
  | { kind: 'escalones'; bars: { height: number; label: string | null }[]; ends: [string, string] }
  | { kind: 'reglas'; items: { icon: string; text: string }[] }
  | { kind: 'lista'; items: { title: string; text: string }[] }
  | { kind: 'aura'; items: { amount: string; title: string; text: string }[] }
  | { kind: 'regalo'; items: { amount: string; text: string }[] }

export type CaminoRomanState = 'done' | 'next' | 'done-now' | 'none'

/** Moneda de Aura del cierre: monto sin el símbolo, símbolo y rótulo. */
export interface CaminoCoin {
  amount: string
  symbol: string
  label: string
}

export type CaminoScreen =
  | (CaminoScreenBase & { kind: 'apertura'; phrases: string[][] })
  | (CaminoScreenBase & {
      kind: 'bienvenida' | 'cierre'
      romans: string[]
      romanStates: CaminoRomanState[]
      coin: CaminoCoin | null
    })
  | (CaminoScreenBase & {
      kind: 'lamina'
      steps: CaminoStepItem[]
      figure: CaminoFigure | null
      figureAt: number
    })
  | (CaminoScreenBase & {
      kind: 'pregunta'
      options: string[]
      correct: string
      ok: string
      bad: string
    })
  | (CaminoScreenBase & { kind: 'objetivo'; options: { key: CaminoGoal; label: string }[] })
  | (CaminoScreenBase & {
      kind: 'dolor'
      lead: string
      options: { key: CaminoPainPoint; label: string }[]
      answer: string
    })

export interface CaminoChapter {
  step: CaminoStepNumber
  roman: string
  title: string
  sketch:
    | '063-splash-primer-login'
    | '064-ping-pong-2-clase'
    | '065-ping-pong-3-semana'
    | '066-ping-pong-4-ejercicios'
    | '067-ping-pong-5-formatos'
    | '068-ping-pong-6-musculos'
    | '069-ping-pong-7-aura'
  screens: readonly CaminoScreen[]
}

/** Capítulos del camino en orden. Los capítulos IV a VII los suma el plan 228-11. */
export const CAMINO_CHAPTERS: readonly CaminoChapter[] = []

/** Encabezado en negrita del aviso al responder; lo que sigue sale de `ok` / `bad` de cada pregunta. */
export const CAMINO_FEEDBACK = { ok: '¡Correcto!', bad: 'Casi.' } as const

/** Fondos del camino: archivos de `public/` (se piden por URL absoluta, igual que el onboarding). */
export const CAMINO_BACKGROUNDS = {
  pantalla: '/bar-train2.webp',
  apertura: '/bars-open.webp',
} as const

/** Capítulo por número (1 a 7). Número no entero o sin capítulo → null. */
export function caminoChapter(step: number): CaminoChapter | null {
  return CAMINO_CHAPTERS.find((c) => c.step === step) ?? null
}

export type CaminoRichPart = { kind: 'text' | 'bold' | 'icon'; value: string }

/**
 * Separa un texto con marcas en partes: texto, negrita (`**x**`) e ícono (`[icon:x]`).
 * Una marca sin cerrar (`**` impar, `[icon:` sin `]`) es un error de contenido: lanza.
 */
export function caminoRichParts(text: string): CaminoRichPart[] {
  const parts: CaminoRichPart[] = []
  const re = /\*\*(.+?)\*\*|\[icon:([a-z_]+)\]/g
  const pushText = (value: string): void => {
    if (value === '') return
    if (value.includes('**') || value.includes('[icon:')) {
      throw new Error(`Marca sin cerrar: «${text}»`)
    }
    parts.push({ kind: 'text', value })
  }
  let last = 0
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0
    pushText(text.slice(last, at))
    if (m[1] !== undefined) parts.push({ kind: 'bold', value: m[1] })
    else parts.push({ kind: 'icon', value: m[2] ?? '' })
    last = at + m[0].length
  }
  pushText(text.slice(last))
  return parts
}
