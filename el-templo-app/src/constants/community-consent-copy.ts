/**
 * Fase 219.1: todos los textos del pop-up de consentimiento de la comunidad, en un solo lugar.
 *
 * - D-04: el texto tiene versión (`COMMUNITY_CONSENT_TEXT_VERSION`) y el servidor guarda su huella.
 *   Cambiar UNA palabra obliga a pasar a v2 (el test `community-consent-copy.test.ts` fija la huella).
 * - D-05: el texto nombra solo nombre de pila, inicial del apellido, foto y Aura en quiénes van,
 *   encuentros y Olimpo.
 * - D-07: no dice que el Aura se suma igual.
 * - D-08: los dos botones son iguales ("Acepto" / "No acepto"); ver `CONSENT_BUTTONS`.
 * - D-26: "Al aceptar confirmás que sos mayor de 18."
 * - D-28 (reemplaza D-06, D-09 y D-18): título, párrafos, botones y confirmación.
 * - D-30: salida sin conexión "Responder la próxima vez".
 * - 2026-12-16 (Franco): v2 cambia SOLO el título (era "Nueva Comunidad de El Templo"). El servidor da
 *   por buena la respuesta dada a v1, así que no se vuelve a preguntar a nadie por este cambio.
 *
 * [BORRADOR]: los errores, la salida y la etiqueta de la política son propuestas del UI-SPEC que
 * Franco todavía no confirmó.
 */

/** Un tramo del párrafo: `strong` lo dibuja en negrita. */
export type ConsentSpan = { text: string; strong?: boolean }

/** Versión del texto que el alumno vio. El servidor la valida y guarda su huella sha256. */
export const COMMUNITY_CONSENT_TEXT_VERSION = 'v2'

export const COMMUNITY_CONSENT_KICKER = 'Ágora'
export const COMMUNITY_CONSENT_TITLE = 'La comunidad de El Templo'

export const COMMUNITY_CONSENT_PARAGRAPH_1: readonly ConsentSpan[] = [
  { text: 'Al participar de la comunidad, los demás alumnos ven tu ' },
  { text: 'nombre de pila', strong: true },
  { text: ', la ' },
  { text: 'inicial de tu apellido', strong: true },
  { text: ', tu ' },
  { text: 'foto', strong: true },
  { text: ' y tu ' },
  { text: 'Aura', strong: true },
  { text: ' en quiénes van, en los encuentros y en el Olimpo.' },
]

export const COMMUNITY_CONSENT_PARAGRAPH_2 =
  'Si no participás, vos tampoco ves a los demás. Lo cambiás cuando quieras en Perfil. Al aceptar confirmás que sos mayor de 18.'

export const COMMUNITY_CONSENT_ACCEPT = 'Acepto'
export const COMMUNITY_CONSENT_DECLINE = 'No acepto'

export const COMMUNITY_CONSENT_POLICY_LABEL = 'Política de privacidad'
export const COMMUNITY_CONSENT_POLICY_ARIA = 'Política de privacidad, se abre en el navegador'
/** DP-28: se abre con `window.open`, sin dependencia nueva. */
export const PRIVACY_POLICY_URL = 'https://eltemplo.org/privacidad'

/** Igual para las dos respuestas (D-28). */
export const COMMUNITY_CONSENT_CONFIRMED = 'Selección confirmada'

// [BORRADOR]
export const COMMUNITY_CONSENT_ERROR_SERVER = 'No pudimos guardar tu respuesta. Probá de nuevo.'
export const COMMUNITY_CONSENT_ERROR_OFFLINE =
  'No hay conexión y tu respuesta no se guardó. Conectate y probá de nuevo.'
export const COMMUNITY_CONSENT_SKIP = 'Responder la próxima vez'

/**
 * Texto plano de la versión actual: es lo que el servidor guarda con su huella. Líneas unidas con
 * "\n", sin salto final. Tiene que ser idéntico al `v2` de
 * `el-templo-api/src/modules/scheduling/community-consent-text.ts`.
 */
export function consentPlainText(): string {
  return [
    COMMUNITY_CONSENT_TITLE,
    COMMUNITY_CONSENT_PARAGRAPH_1.map((span) => span.text).join(''),
    COMMUNITY_CONSENT_PARAGRAPH_2,
    COMMUNITY_CONSENT_ACCEPT,
    COMMUNITY_CONSENT_DECLINE,
  ].join('\n')
}
