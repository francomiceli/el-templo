/**
 * Presentación pura de "Mis invitados" (Fase 194, plan 27).
 *
 * El estado de cada invitado, el cupo, los accesos y el link los DERIVA el servidor
 * (194-19): acá solo se rotulan. Ningún número (cupo, accesos, vigencia) está
 * hardcodeado: todo llega por parámetro.
 *
 * Tonos de las pills del rework (2026-10-29, mismas que Reservas): salvia, neutro, ocre,
 * rojo tierra y terracota, texto sólido sobre su tinte. Sin colores de Quasar ni azul.
 */

export type InviteeState = 'socio_activo' | 'inactivo' | 'vencido' | 'entrenando' | 'invitado'

export type PillTone = 'ok' | 'neutral' | 'warn' | 'bad' | 'terra'

interface StateMeta {
  label: string
  tone: PillTone
}

const STATE_META: Record<InviteeState, StateMeta> = {
  invitado: { label: 'Invitado', tone: 'neutral' },
  entrenando: { label: 'Entrenando', tone: 'terra' },
  vencido: { label: 'Vencido', tone: 'warn' },
  socio_activo: { label: 'Socio activo', tone: 'ok' },
  inactivo: { label: 'Inactivo', tone: 'bad' },
}

export function inviteeStateLabel(state: InviteeState): string {
  return STATE_META[state].label
}

export function inviteeStateTone(state: InviteeState): PillTone {
  return STATE_META[state].tone
}

export type InvitedByStage = 'invitado' | 'entrenando' | 'vencido' | 'convertido'

const STAGE_META: Record<InvitedByStage, StateMeta> = {
  invitado: { label: 'Invitado', tone: 'neutral' },
  entrenando: { label: 'Entrenando', tone: 'terra' },
  vencido: { label: 'Vencido', tone: 'warn' },
  convertido: { label: 'Ya sos socio', tone: 'ok' },
}

/** Etapa de MI invitación ("Te invitó ..."): la deriva el servidor, acá solo se rotula. */
export function invitedByStageLabel(stage: InvitedByStage): string {
  return STAGE_META[stage].label
}

export function invitedByStageTone(stage: InvitedByStage): PillTone {
  return STAGE_META[stage].tone
}

/**
 * Si el invitado suma a mi descuento (E3, 2026-10-29). `sumaDescuento` lo marca el servidor
 * (vínculo cualificado + plan vigente) y solo en la fila MÁS RECIENTE de cada persona: una fila
 * vieja de alguien que ya suma por otra no dice "No suma". "No suma" solo se aclara para un
 * socio activo, que es el caso que confunde (compró un plan sin descuento o fuera de término).
 */
export function inviteeDiscountNote(
  invitee: { userId: number; state: InviteeState; sumaDescuento: boolean },
  all: ReadonlyArray<{ userId: number; sumaDescuento: boolean }>,
): string {
  if (invitee.sumaDescuento) return 'Suma a tu descuento'
  if (invitee.state !== 'socio_activo') return ''
  const sumsElsewhere = all.some((row) => row.userId === invitee.userId && row.sumaDescuento)
  return sumsElsewhere ? '' : 'No suma a tu descuento'
}

/**
 * Texto del cupo mensual. Singular/plural según `limit` y `remaining`.
 * `remaining` en 0 explica que ya se usó el cupo (el botón queda deshabilitado).
 */
export function quotaText(quota: { remaining: number; limit: number }): string {
  const { remaining, limit } = quota
  const noun = limit === 1 ? 'invitación' : 'invitaciones'
  if (remaining <= 0) {
    return limit === 1
      ? 'Ya usaste tu invitación de este mes'
      : `Ya usaste tus ${limit} invitaciones de este mes`
  }
  const verb = remaining === 1 ? 'Te queda' : 'Te quedan'
  return `${verb} ${remaining} de ${limit} ${noun} este mes`
}

/** "1 de 3 accesos usados"; sin accesos (vínculo heredado) devuelve ''. */
export function accessesText(used: number | null, budget: number | null): string {
  if (used === null || budget === null) return ''
  return `${used} de ${budget} ${budget === 1 ? 'acceso usado' : 'accesos usados'}`
}

/** 'YYYY-MM-DD' → '31/10' (sin pasar por Date: evita corrimientos por zona horaria). */
export function formatShortDate(ymd: string | null): string {
  if (!ymd) return ''
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd)
  if (!match) return ymd
  return `${match[3]}/${match[2]}`
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

/**
 * 'YYYY-MM-DD' → 'viernes 31 de octubre'. Nombres armados a mano (no `toLocaleDateString`: el
 * formato de ICU cambia entre WebViews) y día calendario calculado en UTC: el día del servidor no
 * corre por la zona horaria del teléfono.
 */
export function formatLongDate(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd)
  if (!match) return ymd
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const weekday = new Date(Date.UTC(Number(match[1]), month, day, 12)).getUTCDay()
  return `${WEEKDAYS[weekday]} ${day} de ${MONTHS[month]}`
}

/** "Vence 31/10"; null → ''. */
export function expiryText(ymd: string | null): string {
  const short = formatShortDate(ymd)
  return short ? `Vence ${short}` : ''
}

/** Descuento vigente por invitaciones: "Estás pagando 10% menos". */
export function discountText(percent: number): string {
  if (percent <= 0) return 'Todavía no tenés descuento activo'
  return `Estás pagando ${percent}% menos`
}

/** Debajo del descuento: cuántos invitados suman; '' sin ninguno. */
export function activeInviteesText(activeInvitees: number): string {
  if (activeInvitees <= 0) return ''
  return activeInvitees === 1
    ? '1 invitado activo suma a tu descuento'
    : `${activeInvitees} invitados activos suman a tu descuento`
}

/**
 * Mensaje para compartir (share sheet). Sin cantidades: el detalle lo muestra la app al activar.
 * Es el respaldo de «Invitar a alguien» cuando no se abre la pantalla de compartir: ahí no está el
 * código suelto, así que el cierre va sin él (el código igual viaja dentro del link).
 */
export function shareMessage(firstName: string | null, url: string): string {
  return `${shareMessageLead(firstName)} ${inviteCallToAction(null, null)} ${url}`
}

/**
 * Fase 223 (plan 13): la primera frase del mensaje de invitación, sin el cierre ni el link. Es el
 * texto que acompaña a la imagen de la pieza de invitación y a las tarjetas del resumen del año.
 */
export function shareMessageLead(firstName: string | null): string {
  const intro = firstName ? `Soy ${firstName} y te invito` : 'Te invito'
  return `${intro} a El Templo.`
}

/**
 * 2026-12-17 (Franco): la frase que va justo antes del link en todo mensaje que se comparte. Con
 * imagen es lo único que acompaña al link (lo demás ya lo dice la imagen).
 *
 * - Con código y cantidad: «¡Activá 3 clases gratis con mi código de invitación X!». La cantidad
 *   la manda el servidor (`accessesPerInvitation`), nunca va fija.
 * - Con código sin cantidad válida: «¡Activá tus clases gratis con mi código de invitación X!».
 * - Sin código (el alumno lo ocultó o no está a mano): no se promete cantidad (D-20 de la 225).
 */
export function inviteCallToAction(code: string | null, accesses: number | null): string {
  const clean = code?.trim()
  if (!clean) return '¡Probá El Templo gratis con mi invitación!'
  const count = accesses !== null && Number.isInteger(accesses) && accesses > 0 ? accesses : null
  const what =
    count === null
      ? 'tus clases gratis'
      : `${count} ${count === 1 ? 'clase gratis' : 'clases gratis'}`
  return `¡Activá ${what} con mi código de invitación ${clean}!`
}

/**
 * Fase 219.1 (VIS-07, DP-20, DP-30) [BORRADOR]: la API manda el nombre vacío de quien está oculto
 * en la comunidad (invitado o quien me invitó). Este es el texto que lo reemplaza en la pantalla.
 */
export const HIDDEN_PERSON_LABEL = 'Oculto en la comunidad'

/**
 * Nombre de un invitado para mostrar: "María P." con apellido, "María" sin él y
 * HIDDEN_PERSON_LABEL cuando la API manda el nombre vacío (oculto en la comunidad). La inicial
 * del apellido sola nunca se muestra: sin nombre de pila la persona es "oculta".
 */
export function inviteeDisplayName(invitee: { firstName: string; lastInitial: string }): string {
  const firstName = invitee.firstName.trim()
  if (!firstName) return HIDDEN_PERSON_LABEL
  const lastInitial = invitee.lastInitial.trim()
  return lastInitial ? `${firstName} ${lastInitial}.` : firstName
}

/**
 * Nombre de quien me invitó para mostrar en la app: "nombre de pila + inicial del apellido"
 * ("María Pérez" → "María P."), igual que la lista "Invitaste a" (T-194-63). El servidor manda
 * "María P." (o vacío si está oculto en la comunidad); con una API anterior llegaba el nombre
 * completo: la primera palabra es el nombre y la inicial de la última el apellido. Un solo
 * nombre queda tal cual; sin nombre, HIDDEN_PERSON_LABEL.
 */
export function inviterDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return HIDDEN_PERSON_LABEL
  if (parts.length === 1) return parts[0]
  const last = parts[parts.length - 1]
  return `${parts[0]} ${last.charAt(0).toUpperCase()}.`
}
