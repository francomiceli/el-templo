/**
 * "Empezá acá" — contenido de las historias de bienvenida (SPEC B).
 *
 * ARCHIVO DE DATOS ÚNICO: todo el texto que ve el socio en `/empeza-aca` vive
 * acá. Reemplazar contenido es editar SOLO este archivo — el componente
 * (`EmpezaAcaPage.vue`) no cambia.
 *
 * CONTENIDO FINAL aprobado texto por texto por Franco 2026-09-24 (usado
 * LITERAL — ver CONTENIDO-empeza-aca.md), con la revisión de textos de
 * Franco del 2026-09-25 (Pyros, niveles, Planes, cierre en dos líneas). Niveles visibles: Kairos, Alfa,
 * Delta, Sigma, Omega (NO Spartan, NO Olympic) — mismo orden que
 * `TRAINING_LEVELS` en `../training/level-display.ts`, que es también la
 * fuente de los glifos (☉ α Δ Σ Ω), no hardcodeados acá.
 *
 * `theme` por slide sigue el criterio de SPEC "La Guía pasa a ser las
 * historias" (2026-09-24) punto 3: misma semántica que la pantalla de TV de
 * sede (`TvScreenPage.vue`) — `'noche'` (reposo/cierre, velo oscuro) para
 * Bienvenida y Cierre, `'dia'` (pre-clase/contenido, velo claro) para el
 * resto. `semana` y `avanzar` pasan de oscuro a `'dia'` respecto a la versión
 * anterior de este archivo (eran las únicas 2 de las 5 slides "de contenido"
 * que estaban en oscuro) — el criterio ahora es 100% "reposo/cierre vs.
 * contenido", no alternancia visual.
 *
 * Revisión de la fase 220 (2026-11-30): "Planes" pasó a "Oráculo" en "Todo en tu bolsillo" y el botón del
 * cierre lleva a la portada de Oráculo; los dos textos son [BORRADOR] hasta que Franco los confirme.
 *
 * Revisión de la fase 221 (2026-12-01): punto Ágora en "Todo en tu bolsillo", antes de Oráculo (Propuesta 21,
 * [BORRADOR]).
 *
 * Revisión 222.1-11 (2026-12-04): estas siete láminas ya no son "la guía": son la materia prima de la guía
 * única ("Tu camino empieza acá"), que `comienzo-sections.ts` arma en `GUIA_COMPLETA` mezclándolas con las
 * de los siete capítulos. Los ids no cambian (`?slide=<id>` desde Entrenar sigue funcionando). Este archivo
 * conserva las láminas; solo cambió la viñeta "Dar el presente" (el botón se llama Marcar asistencia).
 *
 * Revisión 2026-10-23 (sketch 023): las slides de día llevan el texto en un panel blanco centrado
 * (lo resuelve `GuiaPage.vue` según `theme`) y todas muestran la pista "Tocá para seguir" abajo.
 */
import type { BlockRole } from '../training/types/session'
import type { Level } from '../training/level-display'

export type StorySlideTheme = 'dia' | 'noche'

/** Bullet con un lead en negrita (p. ej. "Reservas") + el resto del texto. */
export interface StoryBullet {
  bold: string
  rest: string
}

export interface StoryBlockRow {
  role: BlockRole
  label: string
  description: string
}

export interface StoryLevelRow {
  level: Level
  phrase: string
}

interface SlideBase {
  id: string
  theme: StorySlideTheme
  kicker: string
  /** `\n` = salto de línea en el título (se respeta al renderizar). */
  title: string
  footnote?: string
  /** Pista al pie para que se entienda que tocando se pasa a la siguiente. */
  tapHint?: string
  /**
   * Fase 222.1-11: la lámina solo se ve al abrir su capítulo suelto (`?seccion=`) y NO entra en la guía
   * completa. Es el caso de la última lámina del capítulo I, que habla del ritmo de la tarjeta de Mi Templo.
   */
  soloCapitulo?: boolean
}

export interface TextSlide extends SlideBase {
  type: 'text'
  body?: string[]
  bullets?: StoryBullet[]
}

export interface BlocksSlide extends SlideBase {
  type: 'blocks'
  blocks: StoryBlockRow[]
}

export interface LevelsSlide extends SlideBase {
  type: 'levels'
  levels: StoryLevelRow[]
}

export interface CtaSlide extends SlideBase {
  type: 'cta'
  body?: string[]
  cta: { label: string; routeName: string }
  secondaryCta?: { label: string; routeName: string }
}

export type EmpezaAcaSlide = TextSlide | BlocksSlide | LevelsSlide | CtaSlide

export const EMPEZA_ACA_SLIDES: EmpezaAcaSlide[] = [
  {
    id: 'bienvenida',
    type: 'text',
    theme: 'noche',
    kicker: 'TE DAMOS LA BIENVENIDA',
    title: 'Más que un gimnasio, una escuela de calistenia',
    tapHint: 'Tocá para seguir',
    body: [
      'Acá entrenás con tu propio cuerpo, con un método progresivo diseñado por Ignacio Bordón. Cada clase tiene su estructura y cada nivel, un propósito.',
      'En un minuto te contamos cómo funciona.',
    ],
  },
  {
    id: 'semana',
    type: 'text',
    theme: 'dia',
    tapHint: 'Tocá para seguir',
    kicker: 'TU SEMANA',
    title: 'Cada día tiene su foco',
    bullets: [
      {
        bold: 'Calistenia general',
        rest: ' — la base del método: fuerza, control y resistencia.',
      },
      {
        bold: 'Técnica',
        rest: ' — un skill por día (handstand, muscle up, front lever, planche…): dos bloques del skill y uno de stretching.',
      },
      {
        bold: 'Combos',
        rest: ' — bloques de ejercicios encadenados entre sí.',
      },
      {
        bold: 'ROM',
        rest: ' · sábados a la mañana — movilidad y rango de movimiento.',
      },
      {
        bold: 'Open gym',
        rest: ' · sábados a la tarde — encuentros libres en alguna sede. Estate atento a los avisos de la app.',
      },
    ],
  },
  {
    id: 'clase',
    type: 'blocks',
    theme: 'dia',
    tapHint: 'Tocá para seguir',
    kicker: 'CADA CLASE',
    title: '1 hora, 4 bloques',
    footnote: 'En Entrenar, tocá ⓘ en cada bloque para ver para qué sirve.',
    blocks: [
      {
        role: 'INITIUM',
        label: 'Pyros',
        description: 'movilidad, activación y entrada en calor.',
      },
      {
        role: 'NUCLEUS',
        label: 'Nucleus',
        description: 'el corazón de la sesión: el movimiento principal del día.',
      },
      {
        role: 'DEUTEROS_1',
        label: 'Deuteros',
        description: 'técnica y control. Elegís entre dos opciones.',
      },
      {
        role: 'ATHLOS',
        label: 'Athlos / Epikos',
        description:
          'el desafío final. Retos, trabajo en equipo y juegos de fuerza para terminar la clase.',
      },
    ],
  },
  {
    id: 'niveles',
    type: 'levels',
    theme: 'dia',
    tapHint: 'Tocá para seguir',
    kicker: 'TU CAMINO',
    title: 'Cinco niveles, un solo método',
    levels: [
      {
        level: 'kairos',
        phrase:
          'La puerta de entrada. Ejercicios de Alfa en formatos simples, para empezar con confianza.',
      },
      { level: 'alfa', phrase: 'Patrones básicos de fuerza, movilidad y control.' },
      { level: 'delta', phrase: 'Dominio de movimientos esenciales.' },
      { level: 'sigma', phrase: 'Dominio de movimientos avanzados.' },
      { level: 'omega', phrase: 'Control absoluto, los límites se reescriben.' },
    ],
  },
  {
    id: 'avanzar',
    type: 'text',
    theme: 'dia',
    tapHint: 'Tocá para seguir',
    kicker: 'SUBIR DE NIVEL',
    title: 'Tus profes te evalúan',
    body: [
      'No se sube por antigüedad: se sube cuando tu cuerpo está listo, y eso lo deciden tus profes en una evaluación.',
      'Cuando tus sesiones te resultan cómodas (esfuerzo promedio de 6 o menos durante dos semanas), vas a poder pedir tu evaluación desde Mi Templo.',
    ],
  },
  {
    id: 'app',
    type: 'text',
    theme: 'dia',
    tapHint: 'Tocá para seguir',
    kicker: 'LA APP',
    title: 'Todo en tu bolsillo',
    bullets: [
      {
        bold: 'Reservas',
        rest: ' — reservá tu lugar. Al reservar con anticipación, recibís una notificación previo a comenzar la clase, a modo de recordatorio.',
      },
      {
        bold: 'Dar el presente',
        rest: ' — al llegar, escaneá el QR de la entrada de tu sede con el botón Marcar asistencia de Mi Templo.',
      },
      {
        bold: 'Entrenar',
        rest: ' — la sesión del día, bloque por bloque, con los mismos ejercicios de la clase presencial. Para repasar o no cortar la racha cuando no podés venir.',
      },
      {
        bold: 'Ágora',
        rest: ' — el Olimpo de la semana y los encuentros de la comunidad.',
      },
      {
        bold: 'Oráculo',
        rest: ' — tu plan, nuestra oferta de suscripciones para entrenar presencialmente o desde donde te encuentres, esta guía y tus músculos.',
      },
    ],
  },
  {
    id: 'cierre',
    type: 'cta',
    theme: 'noche',
    kicker: 'EMPEZÁ',
    title: 'EL MÉTODO FUNCIONA\nSI ENTRENÁS',
    body: ['Nos vemos en la próxima clase.'],
    cta: { label: 'Reservá tu próxima clase', routeName: 'reservas' },
    secondaryCta: { label: 'Ir a Oráculo', routeName: 'guia-inicio' },
  },
]
