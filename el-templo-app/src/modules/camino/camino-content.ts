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

// Textos que se repiten en los HTML.
const TAP_HINT = 'Tocá para seguir'
const START_HINT = 'Tocá para empezar'
const NEXT_BUTTON = 'Seguir'
const DONE_BUTTON = 'Listo'
const QUESTION_1 = 'Pregunta 1 de 2'
const QUESTION_2 = 'Pregunta 2 de 2'
const BAR_ALT = 'Barra de abajo de la app'
const ROMANS_II_KICKER = 'Tu camino · II'
const ROMANS_III_KICKER = 'Tu camino · III'
const NEXT_CLASS_BUTTON = 'Reservá tu próxima clase'
const BACK_TO_APP = 'Volver a la app'
const CLOSING_KICKER = 'Tu camino empieza acá'

/** Capítulo I · Tu app (sketch 063): apertura, dos láminas, dos preguntas, objetivo y cierre con +5 de Aura. */
const CAPITULO_I: CaminoChapter = {
  step: 1,
  roman: 'I',
  title: 'Tu app',
  sketch: '063-splash-primer-login',
  screens: [
    {
      n: 1,
      kind: 'apertura',
      kicker: null,
      title: null,
      paragraphs: [],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      phrases: [
        ['Esto no es un gimnasio.', 'Es una escuela de calistenia.'],
        ['Sin máquinas.', 'Sin atajos.'],
        ['Tu cuerpo', 'y un método.'],
        ['Tu cuerpo', 'es tu templo.'],
      ],
    },
    {
      n: 2,
      kind: 'lamina',
      kicker: 'Tu app',
      title: 'Reservá tu clase',
      paragraphs: [
        'En **Reservas** elegís el día y el horario. Si no podés venir, cancelá con 20 minutos de anticipación.',
      ],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [
        {
          n: '1',
          text: 'Tocá Reservas, abajo',
          image: {
            src: 'barra.webp',
            alt: BAR_ALT,
            size: 'full',
            ring: { left: 60.5, top: -3, width: 19, height: 106 },
          },
        },
        {
          n: '2',
          text: 'Elegí el horario y reservá',
          image: {
            src: 'reservas-corta.webp',
            alt: 'Pantalla de Reservas',
            size: 'tall',
            ring: { left: 66.5, top: 80.9, width: 27.5, height: 13.6 },
          },
        },
      ],
      figure: null,
      figureAt: 0,
    },
    {
      n: 3,
      kind: 'lamina',
      kicker: 'Tu app',
      title: 'Al llegar, el QR',
      paragraphs: ['En **Mi Templo** tocá **Marcar asistencia** y escaneá el QR de la entrada.'],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [
        {
          n: '1',
          text: 'Entrá a Mi Templo',
          image: {
            src: 'barra.webp',
            alt: BAR_ALT,
            size: 'full',
            ring: { left: 0.5, top: -3, width: 19, height: 106 },
          },
        },
        {
          n: '2',
          text: 'Tocá Marcar asistencia',
          image: {
            src: 'mi-templo-corta.webp',
            alt: 'Mi Templo con el botón Marcar asistencia',
            size: 'tall',
            ring: { left: 40.5, top: 79.3, width: 56.5, height: 18.7 },
          },
        },
      ],
      figure: null,
      figureAt: 0,
    },
    {
      n: 4,
      kind: 'pregunta',
      kicker: QUESTION_1,
      title: '¿Dónde reservás tu clase?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: ['Ágora', 'Reservas', 'Oráculo'],
      correct: 'Reservas',
      ok: 'En Reservas elegís el día y el horario.',
      bad: 'Es en Reservas: ahí elegís el día y el horario.',
    },
    {
      n: 5,
      kind: 'pregunta',
      kicker: QUESTION_2,
      title: '¿Qué hacés al llegar a la sede?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: ['Le aviso al profe', 'Escaneo el QR de la entrada', 'Nada'],
      correct: 'Escaneo el QR de la entrada',
      ok: 'Escaneás el QR y queda tu presente.',
      bad: 'Escaneás el QR de la entrada: así queda tu presente.',
    },
    {
      n: 6,
      kind: 'objetivo',
      kicker: 'Una más',
      title: '¿Qué te mueve a entrenar?',
      paragraphs: [],
      skip: true,
      primary: DONE_BUTTON,
      secondary: null,
      hint: null,
      options: [
        { key: 'calistenia', label: 'Aprender calistenia' },
        { key: 'fuerza', label: 'Ganar fuerza' },
        { key: 'resistencia', label: 'Ganar resistencia' },
        { key: 'bajar_peso', label: 'Bajar de peso' },
      ],
    },
    {
      n: 7,
      kind: 'cierre',
      kicker: 'Tu primera recompensa',
      title: 'Nos vemos en clase',
      paragraphs: ['El Aura la sumás con cada clase.'],
      skip: false,
      primary: 'Reservá tu clase',
      secondary: 'Entrar a la app',
      hint: null,
      romans: [],
      romanStates: [],
      coin: { amount: '+5', symbol: '✦', label: 'AURA' },
    },
  ],
}

/** Capítulo II · Cómo es una clase (sketch 064). */
const CAPITULO_II: CaminoChapter = {
  step: 2,
  roman: 'II',
  title: 'Cómo es una clase',
  sketch: '064-ping-pong-2-clase',
  screens: [
    {
      n: 1,
      kind: 'bienvenida',
      kicker: ROMANS_II_KICKER,
      title: 'Cómo es una clase',
      paragraphs: ['Una hora, cuatro bloques.'],
      skip: true,
      primary: null,
      secondary: null,
      hint: START_HINT,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'next', 'none', 'none', 'none', 'none', 'none'],
      coin: null,
    },
    {
      n: 2,
      kind: 'lamina',
      kicker: ROMANS_II_KICKER,
      title: 'Una hora, cuatro bloques',
      paragraphs: [],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [],
      figure: {
        kind: 'bloques',
        items: [
          {
            label: 'Pyros',
            title: 'Entrada en calor',
            text: 'Movilidad y activación para arrancar.',
          },
          { label: 'Nucleus', title: 'Movimiento principal', text: 'El corazón de la clase.' },
          { label: 'Deuteros', title: 'Bloque a elección', text: 'Elegís entre dos opciones.' },
          {
            label: 'Athlos / Epikos',
            title: 'Desafío final',
            text: 'Retos, en equipo o en juego, para cerrar.',
          },
        ],
      },
      figureAt: 0,
    },
    {
      n: 3,
      kind: 'lamina',
      kicker: ROMANS_II_KICKER,
      title: 'Cada bloque tiene su porqué',
      paragraphs: [
        'En **Entrenar** ves la clase del día, bloque por bloque, y para qué sirve cada uno.',
      ],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [
        {
          n: '1',
          text: 'Tocá Entrenar, abajo',
          image: {
            src: 'barra.webp',
            alt: BAR_ALT,
            size: 'full',
            ring: { left: 40.5, top: -3, width: 19, height: 106 },
          },
        },
        {
          n: '2',
          text: 'Tocá el [icon:help_outline] de cada bloque',
          image: {
            src: 'entrenar-corta.webp',
            alt: 'Bloque Entrada en calor en Entrenar',
            size: 'full',
            ring: { left: 83.6, top: 8.8, width: 8.6, height: 20 },
          },
        },
      ],
      figure: null,
      figureAt: 0,
    },
    {
      n: 4,
      kind: 'pregunta',
      kicker: QUESTION_1,
      title: '¿Con qué arranca cada clase?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: ['Desafío final', 'Entrada en calor', 'Bloque a elección'],
      correct: 'Entrada en calor',
      ok: 'Siempre arrancás con Pyros: movilidad y activación.',
      bad: 'Arranca con la entrada en calor (Pyros).',
    },
    {
      n: 5,
      kind: 'pregunta',
      kicker: QUESTION_2,
      title: '¿Dónde ves para qué sirve cada bloque?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: ['En Ágora', 'En Reservas', 'En Entrenar, con el ?'],
      correct: 'En Entrenar, con el ?',
      ok: 'Cada bloque tiene su ? en Entrenar.',
      bad: 'Es en Entrenar: cada bloque tiene su ?.',
    },
    {
      n: 6,
      kind: 'cierre',
      kicker: CLOSING_KICKER,
      title: 'Capítulo II, listo',
      paragraphs: ['El III se abre con tu próxima clase.'],
      skip: false,
      primary: NEXT_CLASS_BUTTON,
      secondary: BACK_TO_APP,
      hint: null,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done-now', 'none', 'none', 'none', 'none', 'none'],
      coin: null,
    },
  ],
}

/** Capítulo III · Tu semana (sketch 065). */
const CAPITULO_III: CaminoChapter = {
  step: 3,
  roman: 'III',
  title: 'Tu semana',
  sketch: '065-ping-pong-3-semana',
  screens: [
    {
      n: 1,
      kind: 'bienvenida',
      kicker: ROMANS_III_KICKER,
      title: 'Tu semana',
      paragraphs: ['Por qué cada día y cada semana entrenás algo distinto.'],
      skip: true,
      primary: null,
      secondary: null,
      hint: START_HINT,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'next', 'none', 'none', 'none', 'none'],
      coin: null,
    },
    {
      n: 2,
      kind: 'lamina',
      kicker: ROMANS_III_KICKER,
      title: 'Cada día tiene su foco',
      paragraphs: ['Un día de entrenamiento puede ser:'],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [],
      figure: {
        kind: 'tipos',
        items: [
          { icon: 'fitness_center', text: 'Calistenia general' },
          { icon: 'sports_gymnastics', text: 'Técnica' },
          { icon: 'link', text: 'Combos' },
          { icon: 'self_improvement', text: 'ROM' },
          { icon: 'groups', text: 'Open gym' },
        ],
      },
      figureAt: 1,
    },
    {
      n: 3,
      kind: 'lamina',
      kicker: ROMANS_III_KICKER,
      title: 'Ninguna semana es igual',
      paragraphs: [
        'Las clases siguen un **plan de todo el año**, el mismo en todas las sedes. Cada semana cambian los movimientos y la intensidad.',
        'Por eso conviene **venir seguido**: cada semana se apoya en la anterior.',
      ],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [],
      figure: {
        kind: 'semanas',
        bars: [
          { height: 46, soft: false },
          { height: 62, soft: false },
          { height: 80, soft: false },
          { height: 38, soft: true },
          { height: 58, soft: false },
          { height: 74, soft: false },
          { height: 96, soft: false },
          { height: 42, soft: true },
        ],
        caption: 'unas semanas aprietan, otras dejan asimilar',
      },
      figureAt: 0,
    },
    {
      n: 4,
      kind: 'pregunta',
      kicker: QUESTION_1,
      title: '¿Cómo son los días de entrenamiento?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: ['Todos iguales', 'Cada día tiene su foco', 'Cada uno elige qué hacer'],
      correct: 'Cada día tiene su foco',
      ok: 'Hay días de calistenia general, técnica, combos y más.',
      bad: 'Cada día tiene su foco: general, técnica, combos y más.',
    },
    {
      n: 5,
      kind: 'pregunta',
      kicker: QUESTION_2,
      title: '¿Por qué conviene venir seguido?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: [
        'Para no perder el lugar',
        'Cada semana se apoya en la anterior',
        'Porque lo pide el profe',
      ],
      correct: 'Cada semana se apoya en la anterior',
      ok: 'El plan está pensado para que vengas seguido.',
      bad: 'Conviene venir seguido porque cada semana se apoya en la anterior.',
    },
    {
      n: 6,
      kind: 'dolor',
      kicker: null,
      title: '¿Qué no te funcionó hasta ahora?',
      paragraphs: [],
      skip: true,
      primary: DONE_BUTTON,
      secondary: null,
      hint: null,
      lead: 'Según tus experiencias anteriores:',
      options: [
        { key: 'tiempo', label: 'No tengo tiempo' },
        { key: 'constancia', label: 'Siempre empiezo y no sigo' },
        { key: 'no_se_por_donde', label: 'No sé por dónde empezar' },
        { key: 'ambiente', label: 'El gym no era para mí' },
        { key: 'resultados', label: 'Entrené pero no vi resultados' },
        { key: 'nada', label: 'Nada, estoy listo/a' },
      ],
      answer: 'La constancia no se fuerza. Se construye con estructura.',
    },
    {
      n: 7,
      kind: 'cierre',
      kicker: CLOSING_KICKER,
      title: 'Capítulo III, listo',
      paragraphs: ['El IV se abre con tu próxima clase.'],
      skip: false,
      primary: NEXT_CLASS_BUTTON,
      secondary: BACK_TO_APP,
      hint: null,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'done-now', 'none', 'none', 'none', 'none'],
      coin: null,
    },
  ],
}

/** Capítulos del camino en orden. Los capítulos IV a VII los suma el plan 228-11. */
export const CAMINO_CHAPTERS: readonly CaminoChapter[] = [CAPITULO_I, CAPITULO_II, CAPITULO_III]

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
