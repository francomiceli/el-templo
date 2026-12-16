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
import { AURA_AMOUNTS_UI } from 'src/constants/aura-amounts'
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

/**
 * Moneda de Aura del cierre: símbolo y rótulo. El MONTO no está acá: sale de lo que el servidor acreditó de
 * verdad en ese pedido (`caminoCloseCoin` en `player.ts`). Decisión de Franco del 16-12 (fase 228, plan 30): los
 * siete cierres llevan moneda y el monto se resuelve en tiempo de ejecución (+1; +6 en el que completa los siete;
 * sin moneda si no se acreditó nada). Ya no manda el «+5» del sketch 063 ni el «+20» del 069.
 */
export interface CaminoCoin {
  symbol: string
  label: string
}

export type CaminoScreen =
  | (CaminoScreenBase & {
      kind: 'apertura'
      phrases: string[][]
      /** Bienvenida bajo la frase final (2026-12-16, pedido de Franco). Texto [BORRADOR]. */
      greeting: string[]
    })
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
const ROMANS_IV_KICKER = 'Tu camino · IV'
const ROMANS_V_KICKER = 'Tu camino · V'
const ROMANS_VI_KICKER = 'Tu camino · VI'
const ROMANS_VII_KICKER = 'Tu camino · VII'
const STAIRS_ENDS: [string, string] = ['más simple', 'más difícil']
// Montos de Aura que se muestran: salen del espejo de la API, nunca como número suelto.
const AURA_ATTENDANCE = `+${AURA_AMOUNTS_UI.attendance} ✦`
const AURA_TRAINING = `+${AURA_AMOUNTS_UI.training} ✦`
const AURA_GIFT_MEMBER = `+${AURA_AMOUNTS_UI.giftMember} ✦`
const AURA_GIFT_GIVER = `+${AURA_AMOUNTS_UI.giftGiver} ✦`
const NEXT_CLASS_BUTTON = 'Reservá tu próxima clase'
const BACK_TO_APP = 'Volver a la app'
const CLOSING_KICKER = 'Tu camino empieza acá'
/** La moneda de los siete cierres: el monto se resuelve en tiempo de ejecución (ver `CaminoCoin`). */
const CAMINO_COIN: CaminoCoin = { symbol: '✦', label: 'AURA' }

/** Capítulo I · Tu app (sketch 063): apertura, dos láminas, dos preguntas, objetivo y cierre con la moneda de Aura. */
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
      greeting: ['Te damos la bienvenida a El Templo.', 'En un minuto te contamos lo básico de la app.'],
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
      coin: CAMINO_COIN,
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
      coin: CAMINO_COIN,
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
      coin: CAMINO_COIN,
    },
  ],
}

/** Capítulo IV · Los ejercicios (sketch 066). */
const CAPITULO_IV: CaminoChapter = {
  step: 4,
  roman: 'IV',
  title: 'Los ejercicios',
  sketch: '066-ping-pong-4-ejercicios',
  screens: [
    {
      n: 1,
      kind: 'bienvenida',
      kicker: ROMANS_IV_KICKER,
      title: 'Los ejercicios',
      paragraphs: ['Cada ejercicio tiene una versión para vos.'],
      skip: true,
      primary: null,
      secondary: null,
      hint: START_HINT,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'done', 'next', 'none', 'none', 'none'],
      coin: null,
    },
    {
      n: 2,
      kind: 'lamina',
      kicker: ROMANS_IV_KICKER,
      title: 'Cada ejercicio es parte de una ruta',
      paragraphs: [
        'Una ruta es una familia de movimientos que va de lo más simple a lo más difícil. Por ejemplo, las **dominadas**, los **fondos** o el **handstand**.',
      ],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [],
      figure: {
        kind: 'escalones',
        bars: [
          { height: 28, label: null },
          { height: 46, label: null },
          { height: 64, label: null },
          { height: 82, label: null },
          { height: 100, label: null },
        ],
        ends: STAIRS_ENDS,
      },
      figureAt: 0,
    },
    {
      n: 3,
      kind: 'lamina',
      kicker: ROMANS_IV_KICKER,
      title: 'Siempre hay una versión que podés hacer',
      paragraphs: [
        'Si el ejercicio del día todavía no te sale, hay una versión más simple que trabaja lo mismo: la **regresión**.',
        'En clase, **tu profe te indica qué versión va para vos** ese día. Con el tiempo vas subiendo de escalón.',
      ],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [],
      figure: {
        kind: 'escalones',
        bars: [
          { height: 28, label: null },
          { height: 46, label: 'tu versión' },
          { height: 64, label: null },
          { height: 82, label: null },
          { height: 100, label: null },
        ],
        ends: STAIRS_ENDS,
      },
      figureAt: 0,
    },
    {
      n: 4,
      kind: 'lamina',
      kicker: ROMANS_IV_KICKER,
      title: 'Contá cómo llegás',
      paragraphs: [
        'Antes de entrenar, completá el **registro del día**: si tenés alguna molestia, cómo está tu energía y cómo dormiste. Al final te da un consejo.',
      ],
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
          text: 'Respondé el registro del día',
          image: {
            src: 'registro-del-dia.webp',
            alt: 'Registro del día en Mi Templo',
            size: 'full',
            ring: { left: 7, top: 68, width: 86, height: 30 },
          },
        },
      ],
      figure: null,
      figureAt: 0,
    },
    {
      n: 5,
      kind: 'pregunta',
      kicker: QUESTION_1,
      title: 'Si un ejercicio todavía no te sale, ¿qué hacés?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: ['Lo salteo', 'Hago una versión más simple', 'Espero al siguiente'],
      correct: 'Hago una versión más simple',
      ok: 'Es la regresión: trabaja lo mismo y es el camino para llegar.',
      bad: 'Hacés una versión más simple, la regresión: trabaja lo mismo.',
    },
    {
      n: 6,
      kind: 'pregunta',
      kicker: QUESTION_2,
      title: '¿Quién te indica qué versión va para vos?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: ['Nadie, elijo yo', 'Otro alumno', 'Tu profe, en clase'],
      correct: 'Tu profe, en clase',
      ok: 'Tu profe te indica la versión de cada día.',
      bad: 'Te lo indica tu profe, en clase.',
    },
    {
      n: 7,
      kind: 'cierre',
      kicker: CLOSING_KICKER,
      title: 'Capítulo IV, listo',
      paragraphs: ['El V se abre con tu próxima clase.'],
      skip: false,
      primary: NEXT_CLASS_BUTTON,
      secondary: BACK_TO_APP,
      hint: null,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'done', 'done-now', 'none', 'none', 'none'],
      coin: CAMINO_COIN,
    },
  ],
}

/** Capítulo V · Los formatos (sketch 067). */
const CAPITULO_V: CaminoChapter = {
  step: 5,
  roman: 'V',
  title: 'Los formatos',
  sketch: '067-ping-pong-5-formatos',
  screens: [
    {
      n: 1,
      kind: 'bienvenida',
      kicker: ROMANS_V_KICKER,
      title: 'Los formatos',
      paragraphs: ['Cómo se trabaja cada bloque.'],
      skip: true,
      primary: null,
      secondary: null,
      hint: START_HINT,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'done', 'done', 'next', 'none', 'none'],
      coin: null,
    },
    {
      n: 2,
      kind: 'lamina',
      kicker: ROMANS_V_KICKER,
      title: 'Cada bloque tiene su regla',
      paragraphs: [
        'El formato dice cómo se trabaja un bloque:',
        'Por eso el mismo ejercicio se siente **distinto de un día al otro**.',
      ],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [],
      figure: {
        kind: 'reglas',
        items: [
          { icon: 'timer', text: 'contra el reloj' },
          { icon: 'replay', text: 'por rondas' },
          { icon: 'schedule', text: 'por minuto' },
          { icon: 'verified', text: 'por calidad' },
        ],
      },
      figureAt: 1,
    },
    {
      n: 3,
      kind: 'lamina',
      kicker: ROMANS_V_KICKER,
      title: 'Los que más vas a ver',
      paragraphs: ['Hay más en El método, en el Oráculo.'],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [],
      figure: {
        kind: 'lista',
        items: [
          {
            title: 'Cluster',
            text: 'Grupos cortos de repeticiones, con una pausa entre grupo y grupo.',
          },
          { title: 'For Time', text: 'Todo lo más rápido posible.' },
          { title: 'AMRAP', text: 'Tantas rondas como puedas en el tiempo asignado.' },
          {
            title: 'I Go, You Go',
            text: 'Uno trabaja mientras el compañero descansa, y van alternando.',
          },
          {
            title: 'For Quality',
            text: 'Lo que importa es la calidad del movimiento, no la velocidad.',
          },
        ],
      },
      figureAt: 0,
    },
    {
      n: 4,
      kind: 'lamina',
      kicker: ROMANS_V_KICKER,
      title: 'Rápido, pero bien hecho',
      paragraphs: [
        'Cuando hay reloj, **la técnica va primero**: una repetición bien hecha vale más que dos apuradas.',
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
          text: 'El formato, debajo del nombre',
          image: {
            src: 'entrenar-corta.webp',
            alt: 'Bloque Entrada en calor con su formato',
            size: 'full',
            ring: { left: 5.6, top: 32.5, width: 23.6, height: 13 },
          },
        },
      ],
      figure: null,
      figureAt: 0,
    },
    {
      n: 5,
      kind: 'pregunta',
      kicker: QUESTION_1,
      title: '¿Qué es un AMRAP?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: [
        'Un ejercicio por minuto',
        'Tantas rondas como puedas',
        'Todo lo más rápido posible',
      ],
      correct: 'Tantas rondas como puedas',
      ok: 'Tantas rondas como puedas en el tiempo asignado.',
      bad: 'AMRAP es tantas rondas como puedas en el tiempo asignado.',
    },
    {
      n: 6,
      kind: 'pregunta',
      kicker: QUESTION_2,
      title: 'Cuando hay reloj, ¿qué va primero?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: ['La velocidad', 'La técnica', 'Hacer más repeticiones'],
      correct: 'La técnica',
      ok: 'Una repetición bien hecha vale más que dos apuradas.',
      bad: 'La técnica va primero: una repetición bien hecha vale más que dos apuradas.',
    },
    {
      n: 7,
      kind: 'cierre',
      kicker: CLOSING_KICKER,
      title: 'Capítulo V, listo',
      paragraphs: ['El VI se abre con tu próxima clase.'],
      skip: false,
      primary: NEXT_CLASS_BUTTON,
      secondary: BACK_TO_APP,
      hint: null,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'done', 'done', 'done-now', 'none', 'none'],
      coin: CAMINO_COIN,
    },
  ],
}

/** Capítulo VI · Tus músculos (sketch 068). */
const CAPITULO_VI: CaminoChapter = {
  step: 6,
  roman: 'VI',
  title: 'Tus músculos',
  sketch: '068-ping-pong-6-musculos',
  screens: [
    {
      n: 1,
      kind: 'bienvenida',
      kicker: ROMANS_VI_KICKER,
      title: 'Tus músculos',
      paragraphs: ['Qué trabaja cada ejercicio.'],
      skip: true,
      primary: null,
      secondary: null,
      hint: START_HINT,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'done', 'done', 'done', 'next', 'none'],
      coin: null,
    },
    {
      n: 2,
      kind: 'lamina',
      kicker: ROMANS_VI_KICKER,
      title: 'En cada clase, tus músculos',
      paragraphs: [
        'En **Entrenar**, el cuerpo te muestra los músculos que trabaja la clase del día.',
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
          text: 'Mirá qué músculos trabajás hoy',
          image: {
            src: 'entrenar-cuerpo.webp',
            alt: 'Cuerpo con los músculos de la clase',
            size: 'mid',
            ring: null,
          },
        },
      ],
      figure: null,
      figureAt: 0,
    },
    {
      n: 3,
      kind: 'lamina',
      kicker: ROMANS_VI_KICKER,
      title: 'Tocá un músculo',
      paragraphs: ['En **Tus músculos** ves qué hace cada uno y en qué ejercicios lo usás.'],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [
        {
          n: '1',
          text: 'Entrá a Oráculo',
          image: {
            src: 'barra.webp',
            alt: BAR_ALT,
            size: 'full',
            ring: { left: 80.5, top: -3, width: 19, height: 106 },
          },
        },
        {
          n: '2',
          text: 'Tocá Explorar, en Tus músculos',
          image: {
            src: 'oraculo-musculos.webp',
            alt: 'Tarjeta Tus músculos del Oráculo',
            size: 'mid',
            ring: { left: 6, top: 84.5, width: 31, height: 12.5 },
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
      title: '¿Dónde ves qué músculos trabaja la clase del día?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: ['En Reservas', 'En Ágora', 'En Entrenar'],
      correct: 'En Entrenar',
      ok: 'El cuerpo del día te muestra qué trabajás.',
      bad: 'Es en Entrenar: el cuerpo del día te muestra qué trabajás.',
    },
    {
      n: 5,
      kind: 'pregunta',
      kicker: QUESTION_2,
      title: 'Si tocás un músculo en Tus músculos, ¿qué ves?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: [
        'Qué hace y en qué ejercicios lo usás',
        'Tu peso y tus medidas',
        'Los horarios de clase',
      ],
      correct: 'Qué hace y en qué ejercicios lo usás',
      ok: 'Lo encontrás en Oráculo, en Tus músculos.',
      bad: 'Te dice qué hace ese músculo y en qué ejercicios lo usás.',
    },
    {
      n: 6,
      kind: 'cierre',
      kicker: CLOSING_KICKER,
      title: 'Capítulo VI, listo',
      paragraphs: ['El último se abre con tu próxima clase.'],
      skip: false,
      primary: NEXT_CLASS_BUTTON,
      secondary: BACK_TO_APP,
      hint: null,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'done', 'done', 'done', 'done-now', 'none'],
      coin: CAMINO_COIN,
    },
  ],
}

/** Capítulo VII · El Aura y la comunidad (sketch 069). Los montos salen de `AURA_AMOUNTS_UI`. */
const CAPITULO_VII: CaminoChapter = {
  step: 7,
  roman: 'VII',
  title: 'El Aura y la comunidad',
  sketch: '069-ping-pong-7-aura',
  screens: [
    {
      n: 1,
      kind: 'bienvenida',
      kicker: ROMANS_VII_KICKER,
      title: 'El Aura y la comunidad',
      paragraphs: ['Cómo se suma, el Ágora y regalar Aura.'],
      skip: true,
      primary: null,
      secondary: null,
      hint: START_HINT,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'done', 'done', 'done', 'done', 'next'],
      coin: null,
    },
    {
      n: 2,
      kind: 'lamina',
      kicker: ROMANS_VII_KICKER,
      title: 'La energía que sumás entrenando',
      paragraphs: ['El Aura se suma con cada clase:'],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [],
      figure: {
        kind: 'aura',
        items: [
          {
            amount: AURA_ATTENDANCE,
            title: 'Venir a clase',
            text: 'Cuando das el presente con el QR.',
          },
          {
            amount: AURA_TRAINING,
            title: 'Entrenar en la app',
            text: 'Los días que no venís, con la clase en Entrenar.',
          },
        ],
      },
      figureAt: 1,
    },
    {
      n: 3,
      kind: 'lamina',
      kicker: ROMANS_VII_KICKER,
      title: 'El Ágora',
      paragraphs: [
        'Los **encuentros** de la comunidad y el **Olimpo**: el Aura de la semana y del mes en tu sede.',
      ],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [
        {
          n: '1',
          text: 'Tocá Ágora, abajo',
          image: {
            src: 'barra.webp',
            alt: BAR_ALT,
            size: 'full',
            ring: { left: 20.5, top: -3, width: 19, height: 106 },
          },
        },
        {
          n: '2',
          text: 'Encuentros y Olimpo',
          image: {
            src: 'agora-corta.webp',
            alt: 'Ágora con los encuentros y el Olimpo',
            size: 'mid',
            ring: null,
          },
        },
      ],
      figure: null,
      figureAt: 0,
    },
    {
      n: 4,
      kind: 'lamina',
      kicker: ROMANS_VII_KICKER,
      title: 'Reconocé a un compañero',
      paragraphs: [
        'Después de una clase, desde **Mi Templo** podés darle Aura a alguien de tu clase: por su técnica, su constancia, su energía o porque te ayudó.',
      ],
      skip: true,
      primary: null,
      secondary: null,
      hint: TAP_HINT,
      steps: [],
      figure: {
        kind: 'regalo',
        items: [
          { amount: AURA_GIFT_MEMBER, text: 'tu compañero' },
          { amount: AURA_GIFT_GIVER, text: 'vos' },
        ],
      },
      figureAt: 1,
    },
    {
      n: 5,
      kind: 'pregunta',
      kicker: QUESTION_1,
      title: '¿Cómo sumás Aura?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: [
        'Pagando la cuota antes',
        'Viniendo a clase y entrenando',
        'Reservando muchas clases',
      ],
      correct: 'Viniendo a clase y entrenando',
      ok: 'Cada clase suma, en la sede o en la app.',
      bad: 'El Aura se suma viniendo a clase y entrenando.',
    },
    {
      n: 6,
      kind: 'pregunta',
      kicker: QUESTION_2,
      title: '¿Cómo le das Aura a un compañero?',
      paragraphs: [],
      skip: true,
      primary: NEXT_BUTTON,
      secondary: null,
      hint: null,
      options: [
        'Desde Reservas, al reservar',
        'Desde Mi Templo, después de la clase',
        'Pidiéndoselo al profe',
      ],
      correct: 'Desde Mi Templo, después de la clase',
      ok: `Tu compañero suma ${AURA_GIFT_MEMBER} y vos, ${AURA_GIFT_GIVER}.`,
      bad: `Es desde Mi Templo, después de la clase: tu compañero suma ${AURA_GIFT_MEMBER} y vos, ${AURA_GIFT_GIVER}.`,
    },
    {
      n: 7,
      kind: 'cierre',
      kicker: 'Tu camino, completo',
      title: 'El método funciona si entrenás',
      paragraphs: ['Nos vemos en la próxima clase.'],
      skip: false,
      primary: NEXT_CLASS_BUTTON,
      secondary: 'Ir al Ágora',
      hint: null,
      romans: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
      romanStates: ['done', 'done', 'done', 'done', 'done', 'done', 'done'],
      coin: CAMINO_COIN,
    },
  ],
}

/** Los siete capítulos del camino, en orden. */
export const CAMINO_CHAPTERS: readonly CaminoChapter[] = [
  CAPITULO_I,
  CAPITULO_II,
  CAPITULO_III,
  CAPITULO_IV,
  CAPITULO_V,
  CAPITULO_VI,
  CAPITULO_VII,
]

/** Encabezado en negrita del aviso al responder; lo que sigue sale de `ok` / `bad` de cada pregunta. */
export const CAMINO_FEEDBACK = { ok: '¡Correcto!', bad: 'Casi.' } as const

/** Texto del «Saltear» de arriba a la derecha (igual en las pantallas que lo tienen de los siete HTML). */
export const CAMINO_SKIP_LABEL = 'Saltear' as const

/** Fondos del camino: archivos de `public/` (se piden por URL absoluta, igual que el onboarding). */
export const CAMINO_BACKGROUNDS = {
  pantalla: '/bar-train2.webp',
  apertura: '/bars-open.webp',
} as const

/**
 * Textos de El método que no salen de un HTML aprobado. // [BORRADOR] 228-12 y 228-27
 * `cierrePrimary`: botón del cierre en modo `metodo` (A13). `volver`: botón de salida siempre visible al leer un
 * capítulo. El resto es la portada nueva de El método en Oráculo (T-24); 228-28 le suma las claves de rutas y
 * formatos. Nunca llevan mínimos ni reglas internas.
 */
export const METODO_COPY = {
  cierrePrimary: 'Volver a El método',
  volver: 'Volver',
  kicker: 'El método',
  titleLine1: 'Cómo se entrena',
  titleLine2: 'en El Templo',
  txt: 'Los siete capítulos de Tu camino, para leer cuando quieras.',
  /** Prefijo del aria-label de cada fila de la portada: «Abrir el capítulo II: Cómo es una clase». */
  chapterAria: 'Abrir el capítulo',
  // 228-28 [BORRADOR]: las dos listas de El método (rutas y formatos), sus entradas en la portada y los links del
  // cierre de cada capítulo.
  rutasEntry: 'Las rutas',
  rutasEntryTxt: 'Qué trabaja cada una.',
  formatosEntry: 'Los formatos',
  formatosEntryTxt: 'Cómo se juega cada bloque de la clase.',
  rutasKicker: 'El método',
  rutasTitle: 'Las rutas',
  rutasLead: 'Cada ejercicio de tu clase pertenece a una ruta. Esto es lo que trabaja cada una.',
  formatosKicker: 'El método',
  formatosTitle: 'Los formatos',
  formatosLead: 'Los formatos que usamos en clase y cómo se juega cada uno.',
  listaError: 'No pudimos cargar la lista.',
  listaReintentar: 'Reintentar',
  listaVacia: 'Todavía no hay nada para mostrar acá.',
  listaCargando: 'Cargando la lista',
  linksTitle: 'Para ir a verlo',
} as const

/**
 * Links del cierre de cada capítulo de El método (228-28): solo las pantallas de la app que ese capítulo enseña a
 * encontrar (Reservas, Entrenar, Tus músculos y el QR). Van por NOMBRE de ruta interna, nunca por URL. // [BORRADOR]
 *  - I enseña Reservas y el QR de la entrada; II y V, el bloque en Entrenar; VI, Entrenar y Tus músculos.
 *  - III, IV y VII no enseñan ninguna de esas cuatro pantallas (Mi Templo y Ágora no son links del cierre).
 */
export const METODO_LINKS: readonly { step: CaminoStepNumber; label: string; routeName: string }[] =
  [
    { step: 1, label: 'Ir a Reservas', routeName: 'reservas' },
    { step: 1, label: 'Abrir el QR', routeName: 'check-in' },
    { step: 2, label: 'Ir a Entrenar', routeName: 'training' },
    { step: 5, label: 'Ir a Entrenar', routeName: 'training' },
    { step: 6, label: 'Ir a Entrenar', routeName: 'training' },
    { step: 6, label: 'Abrir Tus músculos', routeName: 'tu-cuerpo' },
  ]

/** Ruta que solo existe con el interruptor de anatomía (`ANATOMIA_ALUMNOS_ENABLED`). */
export const METODO_LINK_ANATOMIA_ROUTE = 'tu-cuerpo'

/** Los links del cierre de un capítulo; sin anatomía no sale el de Tus músculos (la ruta no existe). */
export function metodoLinksFor(step: number, anatomia: boolean): typeof METODO_LINKS {
  return METODO_LINKS.filter(
    (link) => link.step === step && (anatomia || link.routeName !== METODO_LINK_ANATOMIA_ROUTE),
  )
}

/**
 * Textos de la tarjeta de Tu camino en Mi Templo (228-19). No hay sketch de la tarjeta: salen del molde de «El
 * comienzo» (`COMIENZO_CARD_COPY`) y del contenido. Nunca llevan mínimos ni reglas internas.
 */
// [BORRADOR] sin sketch: Franco los revisa en el UAT
export const CAMINO_CARD_COPY = {
  header: 'Tu camino',
  subtitle: 'Conceptos para entrenar en El Templo',
  /** Botón del paso ofrecido. */
  actionListo: 'Empezar',
  /** Título de la lista de los demás pasos listos o pendientes. */
  othersTitle: 'También te esperan',
  /** Línea del paso ofrecido cuando está disponible. */
  lineListo: 'Está listo para vos.',
  /** Línea del paso ofrecido cuando el alumno lo dejó para después. */
  lineSalteado: 'Lo dejaste para después.',
  /** Panel de espera: el siguiente paso todavía no se abrió. */
  waitingLine: 'Se abre con tu próxima clase.',
  loadingCard: 'Cargando Tu camino',
  /** Palabra de cada estado, para lectores de pantalla y para la lista de pasos. */
  stateWord: {
    completado: 'Completado',
    salteado: 'Pendiente',
    disponible: 'Listo',
    bloqueado: 'Se abre con tus clases',
  },
  /** "PASO IV · DE VII" */
  stepLabel: (roman: string): string => `PASO ${roman} · DE VII`,
  /** "Paso 4 de 7" */
  stepAria: (n: number): string => `Paso ${n} de 7`,
  /** "Paso 4 de 7, Listo" */
  columnAria: (n: number, word: string): string => `Paso ${n} de 7, ${word}`,
  /** Fila de la lista de los demás pasos: "IV, Los ejercicios, Listo" */
  otherAria: (roman: string, title: string, word: string): string => `${roman}, ${title}, ${word}`,
  /** La etiqueta del Aura que se suma al completar los siete. */
  tagAura: (amount: number): { text: string; spark: string; ariaLabel: string } => ({
    text: `+${amount}`,
    spark: '✦',
    ariaLabel: `+${amount} de Aura al completar los siete`,
  }),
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
