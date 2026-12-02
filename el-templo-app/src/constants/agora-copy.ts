import { formatAura } from 'src/utils/aura-format'
import type { OlimpoPeriodKey, OlimpoPeriodKind, PastCountKind } from 'src/types/agora'

/**
 * Fase 221: los textos de Ágora (encuentros que vienen, Olimpo y encuentros que ya pasaron).
 *
 * Los de la tarjeta del encuentro siguen en `encuentros-copy.ts`. El nombre, la bajada y la regla de cada tabla
 * del Olimpo llegan de la API. Cada plan de la fase suma acá SOLO las claves que usa en ese mismo plan: un test
 * exige que toda clave tenga un uso en `src/`.
 *
 * Lo que depende del período de la tabla (D-29) son funciones del tipo de período (`'week' | 'month'`), no
 * claves de "la semana": una tabla mensual dice "Este mes", "Mes anterior", etc.
 *
 * [BORRADOR]: propuestas del UI-SPEC que Franco todavía no confirmó.
 * - `AGORA_COPY.ruleCut` (la frase del corte de un empate)
 * - `AGORA_COPY.upcomingListAria`, `encuentrosLoading` y `encuentrosLoadError` (la fila de encuentros)
 * - `rowAria` y `meAria` (textos para lector de pantalla)
 * - `meOtherBranch` ("Tu Aura suma en {sede}.")
 * - `meNoAura` en la semana pasada y en el mes ("sin Aura esa semana", "sin Aura ese mes")
 * - todo lo mensual de D-29: `periodTitle` / `periodGroupAria` / `periodPrevAria` / `periodNextAria` /
 *   `periodRuleReset` / `meNoRankAria` con `'month'`
 */

/** Textos fijos de la fila propia y de la regla. */
export const AGORA_COPY = {
  /** La fila propia dice "Vos" (el mismo texto de `attendeeName`). */
  me: 'Vos',
  /** Título de la sección de los próximos encuentros. */
  encuentrosTitle: 'Encuentros',
  /** Nombre accesible de la fila deslizable. */
  upcomingListAria: 'Próximos encuentros', // [BORRADOR]
  /** Esqueleto de la fila, para el lector de pantalla. */
  encuentrosLoading: 'Cargando los encuentros', // [BORRADOR]
  noUpcomingTitle: 'No hay encuentros próximos',
  noUpcomingBody: 'Cuando se publique uno lo vas a ver acá.',
  encuentrosLoadError: 'No pudimos cargar los encuentros.', // [BORRADOR]
  /** Rótulo de la lista de encuentros que ya pasaron. */
  pastTitle: 'Encuentros que ya pasaron',
  ruleTie: 'Si dos tienen la misma Aura, comparten el puesto.',
  ruleCut:
    'La tabla muestra 10: si un empate no entra completo, aparece primero quien llegó antes a esa Aura.', // [BORRADOR]
  /** Nombre accesible del control de tablas. */
  tablesAria: 'Tablas del Olimpo',
  /** Nombre accesible de la fila de sedes. */
  scopesAria: 'Sede',
  /** Nombre accesible del botón que abre la regla de la tabla. */
  ruleButtonAria: 'Cómo se arma esta tabla',
  /** Encabezado del globo de la regla. */
  ruleLead: 'Cómo se arma.',
  /** Esqueleto del Olimpo, para el lector de pantalla. */
  /** Título de la segunda sección. */
  olimpoTitle: 'Olimpo',
  olimpoLoading: 'Cargando el Olimpo',
  olimpoLoadError: 'No pudimos cargar el Olimpo.',
  /** Debajo del título de una lista vacía. */
  emptyBody: 'Sumá Aura y subí al Olimpo.',
} as const

/** "1.º", "2.º": el puesto que manda el servidor. */
export function rankLabel(n: number): string {
  return `${n}.º`
}

/** Línea del corte (D-14b): "y 15 más con 2 de Aura". */
export function moreTied(n: number, aura: number): string {
  return `y ${formatAura(n)} más con ${formatAura(aura)} de Aura`
}

/** Fila de un alumno para el lector de pantalla. Con empate dice "compartido". */
export function rowAria(input: {
  rank: number
  name: string
  aura: number
  shared: boolean
}): string {
  const place = input.shared ? `Puesto ${input.rank}, compartido` : `Puesto ${input.rank}`
  return `${place}: ${input.name}, ${formatAura(input.aura)} de Aura`
}

/** Fila propia empatada: "con 1 más" / "con 16 más". */
export function meTied(n: number): string {
  return `con ${formatAura(n)} más`
}

/** Fila propia mirando la tabla de otra sede (Propuesta 4). */
export function meOtherBranch(sede: string): string {
  return `Tu Aura suma en ${sede}.` // [BORRADOR]
}

/** Fila propia para el lector de pantalla, con puesto. */
export function meAria(input: { rank: number; aura: number; tiedWith: number }): string {
  const place =
    input.tiedWith > 0
      ? `Tu puesto: ${input.rank}, compartido con ${formatAura(input.tiedWith)} más`
      : `Tu puesto: ${input.rank}`
  return `${place}, ${formatAura(input.aura)} de Aura`
}

// ── Lo que depende del período de la tabla (D-29) ───────────────────────────

/** Rótulo del centro de la barra: "Esta semana", "Semana pasada", "Este mes", "Mes pasado". */
export function periodTitle(kind: OlimpoPeriodKind, key: OlimpoPeriodKey): string {
  if (kind === 'month') return key === 'esta' ? 'Este mes' : 'Mes pasado' // [BORRADOR]
  return key === 'esta' ? 'Esta semana' : 'Semana pasada'
}

export function periodGroupAria(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'Mes del Olimpo' : 'Semana del Olimpo'
}

export function periodPrevAria(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'Mes anterior' : 'Semana anterior'
}

export function periodNextAria(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'Mes siguiente' : 'Semana siguiente'
}

/** Última frase del tooltip: cuándo se reinicia la tabla. */
export function periodRuleReset(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'Se reinicia el día 1 de cada mes.' : 'Se reinicia cada lunes.'
}

/** Fila propia sin Aura: "sin Aura todavía" (período en curso) o "sin Aura esa semana" / "ese mes". */
export function meNoAura(kind: OlimpoPeriodKind, key: OlimpoPeriodKey): string {
  if (key === 'esta') return 'sin Aura todavía'
  return kind === 'month' ? 'sin Aura ese mes' : 'sin Aura esa semana'
}

/** Fila propia sin puesto, para el lector de pantalla. */
export function meNoRankAria(kind: OlimpoPeriodKind): string {
  return kind === 'month'
    ? 'Todavía no tenés puesto este mes'
    : 'Todavía no tenés puesto esta semana'
}

/** Lista vacía del período en curso: "Esta semana todavía no hay nadie" / "Este mes todavía no hay nadie". */
export function emptyPeriodTitle(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'Este mes todavía no hay nadie' : 'Esta semana todavía no hay nadie'
}

/** Enlace de la lista vacía que lleva al período anterior. */
export function seeLastPeriod(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'Ver el mes pasado' : 'Ver la semana pasada'
}

/** Lista vacía del período anterior (sin enlace). */
export function emptyLastPeriod(kind: OlimpoPeriodKind): string {
  return kind === 'month'
    ? 'El mes pasado no hubo nadie en esta tabla.'
    : 'La semana pasada no hubo nadie en esta tabla.'
}

/** El período en minúscula, para el anuncio del lector de pantalla. */
export function periodAnnounce(kind: OlimpoPeriodKind, key: OlimpoPeriodKey): string {
  if (kind === 'month') return key === 'esta' ? 'este mes' : 'mes pasado'
  return key === 'esta' ? 'esta semana' : 'semana pasada'
}

/** Anuncio al llegar la lista: "Aura de la semana, Mario Bravo, esta semana". */
export function boardAnnounce(table: string, scope: string, period: string): string {
  return `${table}, ${scope}, ${period}`
}

/** Carteles de quien no puede ver el Olimpo (D-17): el motivo lo manda el servidor. */
export const OLIMPO_GATE_COPY = {
  // Sketch 048 (cambia D-17): la portada habla del mes, no de la semana.
  ocultoTitle: 'El Olimpo de El Templo', // [BORRADOR]
  ocultoBody:
    'Para verlo y ser parte, participá de la comunidad de El Templo. Lo activás desde tu Perfil.', // [BORRADOR]
  ocultoCta: 'Ir a mi Perfil',
  menorTitle: 'El Olimpo es para mayores de 18', // [BORRADOR]
  menorBody: 'Tu Aura sigue sumando igual.', // [BORRADOR]
  sinPlanTitle: 'El Olimpo es para alumnos con plan vigente', // [BORRADOR]
  sinPlanBody: 'Con un plan activo vas a poder verlo y ser parte.', // [BORRADOR]
} as const

// ── Encuentros ──────────────────────────────────────────────────────────────

/** Al lado del título "Encuentros": "1 próximo" / "3 próximos". */
export function upcomingCount(n: number): string {
  return n === 1 ? '1 próximo' : `${n} próximos`
}

/**
 * Lo que va después del número en un encuentro que ya pasó. Con 0 es la frase entera, sin número:
 * "Nadie se anotó" / "Nadie fue".
 */
export function pastCountText(kind: PastCountKind, n: number): string {
  if (kind === 'fueron') {
    if (n === 0) return 'Nadie fue'
    return n === 1 ? 'fue' : 'fueron'
  }
  if (n === 0) return 'Nadie se anotó'
  return n === 1 ? 'anotado' : 'anotados'
}

/**
 * Texto para lector de pantalla del punto del botón Ágora (221 D-24, Pantalla 5): cuántos encuentros nuevos hay.
 * [BORRADOR]
 */
export function agoraDotLabel(n: number): string {
  return n === 1 ? 'Novedad: encuentro nuevo' : `Novedades: ${n} encuentros nuevos`
}

// ── La portada (sketch 048, variante D) ─────────────────────────────────────

/**
 * [BORRADOR]: todos los textos de la portada son propuestas del sketch que Franco todavía no confirmó.
 * La palabra para "puesto" es la del resto de Ágora; las sedes se nombran por su calle (llegan del servidor).
 */
export const AGORA_COVER_COPY = {
  /** Botón de la tarjeta del Olimpo (es un dibujo: toda la tarjeta es el botón). */
  cta: 'Ver más',
  /** Primera visita: reemplaza a la segunda frase de "tu lugar". */
  intro: 'El Aura la sumás con cada clase y cada entrenamiento.',
  /** Sin puesto este mes (hay gente en la lista, pero él no sumó). */
  noAuraHead: 'Todavía no sumaste Aura este mes.',
  /** Sede sin nadie este mes. */
  emptyHead: 'Todavía no hay nadie este mes.',
  /** Va primero y nadie más sumó Aura. */
  aloneSub: 'Todavía nadie más sumó Aura este mes.',
  /** Respaldo si el servidor no manda el puesto de arriba. */
  keepAddingSub: 'Seguí sumando para subir de puesto.',
  /** Lugar sin nombre: quien mira es del equipo. */
  staffTitle: 'Aura del mes',
  /** Lugar vacío de los tres primeros. */
  emptyPlace: '—',
  /** Sketch 050: lo que sigue a "Ágora · " en la línea de arriba de la portada. */
  tagline: 'la plaza de El Templo', // [BORRADOR]
  /** Sketch 050: enlace del rótulo ENCUENTROS cuando no hay próximos de más y sí pasados. */
  seePastShort: 'Ya pasaron', // [BORRADOR]
  /** Sketch 050: aviso de la portada sin encuentros, debajo del rótulo ENCUENTROS (no repite la palabra). */
  noUpcomingTitle: 'Ninguno por ahora', // [BORRADOR]
  /** Esqueleto de la tarjeta, para el lector de pantalla. */
  loading: 'Cargando tu Aura del mes',
  /** Si el servidor no manda el nombre de la sede. */
  scopeFallback: 'tu sede',
} as const

/** "Tu Aura de diciembre" (sin el mes, "Tu Aura de este mes"). */
export function coverTitle(month: string | null): string {
  return `Tu Aura de ${month ?? 'este mes'}`
}

/** "Vas 34.º en Mario Bravo." */
export function coverPlaceHead(rank: number, scope: string): string {
  return `Vas ${rankLabel(rank)} en ${scope}.`
}

/** Las dos mitades de "Estás a **2 de Aura** del puesto de arriba." (lo fuerte va aparte). */
export function coverGapParts(gap: number): [string, string, string] {
  return ['Estás a ', `${formatAura(gap)} de Aura`, ' del puesto de arriba.']
}

/** "Le llevás **6 de Aura** a quien te sigue." */
export function coverLeadParts(lead: number): [string, string, string] {
  return ['Le llevás ', `${formatAura(lead)} de Aura`, ' a quien te sigue.']
}

/** "Compartís el puesto con 2 más." */
export function coverSharedFirst(tiedWith: number): string {
  return `Compartís el puesto ${meTied(tiedWith)}.`
}

/** "Con tu próxima clase **entrás al Olimpo**." */
export function coverNoAuraParts(): [string, string, string] {
  return ['Con tu próxima clase ', 'entrás al Olimpo', '.']
}

/** "Tu próxima clase te deja **1.º en Av. Diagonal**." */
export function coverEmptyParts(scope: string): [string, string, string] {
  return ['Tu próxima clase te deja ', `${rankLabel(1)} en ${scope}`, '.']
}

/** "Este mes en Mario Bravo" (el CSS lo pasa a mayúsculas). UAT 2026-12-02: antes "Primeros en". */
export function coverTopLabel(scope: string): string {
  return `Este mes en ${scope}`
}

/** Un puesto que comparten más alumnos de los que se ven: "21 alumnos". */
export function coverGroupName(n: number): string {
  return `${formatAura(n)} alumnos`
}

/** Sketch 050: enlace del rótulo ENCUENTROS, corto porque el rótulo ya dice de qué: "Ver los 2". */
export function seeAllShort(n: number): string {
  return `Ver los ${n}` // [BORRADOR]
}

/** Nombre accesible de ese enlace: "Ver los 2 encuentros". */
export function seeAllEncuentros(n: number): string {
  return `Ver los ${n} encuentros`
}

/** Para el lector de pantalla: un lugar de los tres primeros. */
export function coverPlaceAria(input: {
  rank: number
  name: string
  aura: number
  group: boolean
}): string {
  return input.group
    ? `Puesto ${input.rank}, compartido: ${input.name}, ${formatAura(input.aura)} de Aura cada uno`
    : `Puesto ${input.rank}: ${input.name}, ${formatAura(input.aura)} de Aura`
}
