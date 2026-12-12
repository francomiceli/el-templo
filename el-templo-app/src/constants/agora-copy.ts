import { formatAura } from 'src/utils/aura-format'
import type {
  OlimpoMeasure,
  OlimpoPeriodKey,
  OlimpoPeriodKind,
  OlimpoTextPart,
  PastCountKind,
} from 'src/types/agora'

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
 * - todo lo mensual de D-29: `periodRuleReset` / `meNoRankAria` con `'month'`
 * - sketch 051 (el detalle del Olimpo, dirección D): los selectores, el texto del tiempo, el podio, la pieza quieta
 *   "Así terminó la semana pasada" y la hoja de sedes. Hasta que Franco los confirme son todos [BORRADOR].
 */

/** Textos fijos de la fila propia y de la regla. */
export const AGORA_COPY = {
  /** La fila propia dice "Vos" (el mismo texto de `attendeeName`). */
  me: 'Vos',
  /** Título de la sección de los próximos encuentros. */
  encuentrosTitle: 'Encuentros',
  /** Fase 227 (UI-SPEC B): la sección «Tu resumen» de la portada, su esqueleto y el control semana/mes. */
  resumenTitle: 'TU RESUMEN',
  resumenLoading: 'Cargando tu resumen',
  periodTabsAria: 'Elegí semana o mes',
  periodShare: 'Compartir',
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
  /** Nombre accesible de la lista de sedes de la hoja. */
  scopesAria: 'Sede',
  /** Sketch 051: nombres accesibles de los dos selectores (qué × cuándo). */
  axesWhatAria: 'Qué Aura', // [BORRADOR]
  axesWhenAria: 'Cuándo', // [BORRADOR]
  /** Sketch 051: el renglón del tiempo de una tabla vacía ("ESTA SEMANA · RECIÉN EMPIEZA"). */
  whenJustStarted: 'recién empieza', // [BORRADOR]
  /** Sketch 051: lugar del podio que nadie ocupa. */
  podiumFree: 'Libre', // [BORRADOR]
  /** Sketch 051: nombre accesible del podio. */
  podiumAria: 'Los tres primeros', // [BORRADOR]
  /** Sketch 051: título de la hoja de sedes y marca de la sede de quien mira. */
  scopeSheetTitle: 'Sede', // [BORRADOR]
  scopeMine: 'tu sede', // [BORRADOR]

  /** Nombre accesible del botón que abre la regla de la tabla. */
  ruleButtonAria: 'Cómo se arma esta tabla',
  /** Encabezado del globo de la regla. */
  ruleLead: 'Cómo se arma.',
  /** Esqueleto del Olimpo, para el lector de pantalla. */
  /** Título de la segunda sección. */
  olimpoTitle: 'Olimpo',
  olimpoLoading: 'Cargando el Olimpo',
  olimpoLoadError: 'No pudimos cargar el Olimpo.',

  /** Desglose de una fila (2026-12-08). Sin frase que avise que las filas se tocan: Franco la sacó. */
  /** Título de la hoja cuando la fila es la propia. */
  breakdownMineTitle: 'Tu Aura', // [BORRADOR]
  /** Nombre accesible del botón de la fila propia. */
  breakdownMineAria: 'Ver de dónde sale tu Aura', // [BORRADOR]
  breakdownTotal: 'Total', // [BORRADOR]
  breakdownLoading: 'Cargando el detalle', // [BORRADOR]
  breakdownError: 'No pudimos cargar el detalle.', // [BORRADOR]
  /** La persona ya no figura en esa tabla (se ocultó, cambió la semana): no hay nada que reintentar. */
  breakdownGone: 'Esta tabla cambió. Volvé a entrar al Olimpo para verla al día.', // [BORRADOR]
} as const

/** Desglose de una fila: título de la hoja, "El Aura de Martina G.". */
export function breakdownTitle(name: string): string {
  return `El Aura de ${name}` // [BORRADOR]
}

/** Desglose de una fila: nombre accesible del botón de la fila. */
export function breakdownOpenAria(name: string): string {
  return `Ver de dónde sale el Aura de ${name}` // [BORRADOR]
}

/** Desglose de una fila: el número de un renglón con su signo ("+20", "−5"; el menos es el tipográfico). */
export function breakdownAmount(aura: number): string {
  return `${aura < 0 ? '−' : '+'}${formatAura(Math.abs(aura))}`
}

/** Desglose de una fila: un renglón para el lector de pantalla ("Asistencia a clase: más 20 de Aura"). */
export function breakdownLineAria(label: string, aura: number): string {
  return `${label}: ${aura < 0 ? 'menos' : 'más'} ${formatAura(Math.abs(aura))} de Aura`
}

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

/** Sketch 051: la palabra de cada período en el selector. */
export function periodShort(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'Mes' : 'Semana' // [BORRADOR]
}

/** Sketch 051: lo primero del renglón del tiempo. Semana: "Esta semana". Mes: el mes que manda el servidor. */
export function whenNow(kind: OlimpoPeriodKind, monthName: string | null = null): string {
  if (kind === 'week') return 'Esta semana' // [BORRADOR]
  if (monthName) return monthName.charAt(0).toUpperCase() + monthName.slice(1)
  return 'Este mes'
}

/** Sketch 051: lo segundo del renglón del tiempo: "cierra el domingo" / "cierra el 31". `null` sin la fecha. */
export function whenCloses(kind: OlimpoPeriodKind, day: number | null = null): string | null {
  if (kind === 'week') return 'cierra el domingo' // [BORRADOR]
  return day === null ? null : `cierra el ${day}`
}

/** Última frase del tooltip: cuándo se reinicia la tabla. */
export function periodRuleReset(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'Se reinicia el día 1 de cada mes.' : 'Se reinicia cada lunes.'
}

/**
 * Fila propia sin Aura: "sin Aura esta semana, todavía" / "sin Aura este mes, todavía" (período en curso; ya no
 * hay un título que diga de qué período se habla, sketch 051) o "sin Aura esa semana" / "ese mes".
 */
export function meNoAura(kind: OlimpoPeriodKind, key: OlimpoPeriodKey): string {
  if (key === 'esta')
    return kind === 'month' ? 'sin Aura este mes, todavía' : 'sin Aura esta semana, todavía'
  return kind === 'month' ? 'sin Aura ese mes' : 'sin Aura esa semana'
}

/** Sketch 051: tu fila pegada abajo, la distancia al puesto de arriba. */
export function meGap(n: number): string {
  return `A ${formatAura(n)} de Aura del puesto de arriba` // [BORRADOR]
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

/** El período en curso en minúscula, para el anuncio del lector de pantalla. */
export function periodAnnounce(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'este mes' : 'esta semana'
}

/** Anuncio al llegar la lista: "Sumada · semana, Mario Bravo, esta semana". */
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
  sinPlanTitle: 'Para ver el Olimpo necesitás un plan vigente', // [BORRADOR]
  sinPlanBody: 'Con un plan activo vas a poder verlo y ser parte.', // [BORRADOR]
} as const

// ── El detalle del Olimpo: podio, pieza quieta y hoja de sedes (sketch 051) ─────────────────────────────

/** Podio: un puesto que no entra entero va como grupo: "Lucía y 13 más". */
export function podiumGroup(name: string, n: number): string {
  return `${name} y ${formatAura(n)} más`
}

/** Podio: todos empatan y no hay otro puesto: "35 comparten el 1.º". */
export function podiumAllShare(n: number, rank: number): string {
  return `${formatAura(n)} comparten el ${rankLabel(rank)}`
}

/** Podio con lugares libres: la frase invita a lo que hace subir esa tabla. */
export function podiumRoom(measure: OlimpoMeasure): OlimpoTextPart[] {
  const lead: OlimpoTextPart = { text: 'Hay lugar en el podio.', kind: 'strong' }
  return measure === 'recibida'
    ? [lead, { text: ' Regalá Aura: quien la recibe sube acá.', kind: 'plain' }]
    : [lead, { text: ' Tu próxima clase te sube.', kind: 'plain' }]
}

/** Quien mira va primero (sin empate): "Vas primero. Le llevás 3 de Aura a quien te sigue." */
export function podiumMeFirst(lead: number | null): OlimpoTextPart[] {
  const first: OlimpoTextPart = { text: 'Vas primero.', kind: 'strong' } // [BORRADOR]
  if (lead === null) return [first]
  const [before, strong, after] = coverLeadParts(lead)
  return [
    first,
    { text: ` ${before}`, kind: 'plain' },
    { text: strong, kind: 'strong' },
    { text: after, kind: 'plain' },
  ]
}

/** Lista vacía de ahora: "Tu próxima clase te deja **1.º en Mario Bravo**." */
export function emptyInviteParts(scope: string): OlimpoTextPart[] {
  const [before, strong, after] = coverEmptyParts(scope)
  return [
    { text: before, kind: 'plain' },
    { text: strong, kind: 'strong' },
    { text: after, kind: 'plain' },
  ]
}

/** El rótulo sobre la tabla en curso cuando arriba va la pieza quieta. */
export function nowLabel(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'Este mes' : 'Esta semana' // [BORRADOR]
}

/** Título de la pieza quieta: "Así terminó la semana pasada" / "Así terminó noviembre". */
export function closedTitle(kind: OlimpoPeriodKind, monthName: string | null = null): string {
  if (kind === 'week') return 'Así terminó la semana pasada' // [BORRADOR]
  return monthName ? `Así terminó ${monthName}` : 'Así terminó el mes pasado'
}

/** Fechas y sede de la pieza quieta: "23 al 29 de noviembre · Mario Bravo". */
export function closedDates(dates: string, scope: string): string {
  return dates ? `${dates} · ${scope}` : scope
}

/** Tu resultado: "Terminaste **12.º** con 14 ✦". */
export function closedMe(rank: number, aura: number): OlimpoTextPart[] {
  return [
    { text: 'Terminaste ', kind: 'plain' },
    { text: rankLabel(rank), kind: 'strong' },
    { text: ' con ', kind: 'plain' },
    { text: formatAura(aura), kind: 'aura' },
  ]
}

/** Tu resultado al llegar por el aviso del lunes: "**Terminaste 3.º** entre todas las sedes, con 29 ✦". */
export function closedMeNotice(rank: number, aura: number): OlimpoTextPart[] {
  return [
    { text: `Terminaste ${rankLabel(rank)}`, kind: 'strong' },
    { text: ' entre todas las sedes, con ', kind: 'plain' },
    { text: formatAura(aura), kind: 'aura' },
  ]
}

/** Tu resultado sin Aura en ese período. */
export function closedMeNone(kind: OlimpoPeriodKind): string {
  return kind === 'month' ? 'No sumaste Aura ese mes.' : 'No sumaste Aura esa semana.' // [BORRADOR]
}

/** Nombre accesible del botón de sede. */
export function scopeButtonAria(scope: string): string {
  return `Sede: ${scope}. Cambiar` // [BORRADOR]
}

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

/** Un puesto que comparten más personas de las que se ven: "21 comparten". */
export function coverGroupName(n: number): string {
  return `${formatAura(n)} comparten`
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
