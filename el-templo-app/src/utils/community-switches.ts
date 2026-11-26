/**
 * Fase 218: reglas puras y textos de los tres interruptores de visibilidad del Perfil
 * (general, quiénes van y Olimpo). Sin Vue ni Quasar. El estado siempre sale de lo que
 * devuelve el servidor: acá solo se decide qué se ve prendido y qué se puede tocar.
 */

export type CommunitySwitchKey = 'general' | 'attendees' | 'olimpo'

export const COMMUNITY_SECTION_TITLE = 'Ágora'

export const GENERAL_LABEL = 'Mostrarme a mis compañeros'
export const GENERAL_CAPTION =
  'Si lo apagás, no aparecés en ninguna lista y vos tampoco las ves. Tu Aura sigue sumando igual.'

export const ATTENDEES_LABEL = 'Aparecer en quiénes van'
export const ATTENDEES_CAPTION =
  'En las clases y encuentros a los que vas, tus compañeros ven tu nombre de pila, la inicial de tu apellido, tu foto y tu Aura. Si lo apagás, vos tampoco ves quiénes van.'

export const OLIMPO_LABEL = 'Aparecer en el Olimpo'
export const OLIMPO_CAPTION =
  'La lista de quienes más Aura suman en la semana, en tu sede y entre todas las sedes. Si lo apagás, vos tampoco la ves.'
export const OLIMPO_MINOR_CAPTION = 'El Olimpo es para mayores de 18.'

export interface CommunitySwitchesInput {
  general?: boolean
  attendees?: boolean
  olimpo?: boolean
  olimpoAllowed?: boolean
}

export interface CommunitySwitchRow {
  key: CommunitySwitchKey
  label: string
  caption: string
  value: boolean
  disabled: boolean
}

/**
 * Las tres filas del Perfil, o `null` si el servidor no mandó alguno de los campos (API vieja).
 * Con el general apagado las partes se ven apagadas y deshabilitadas (D-02); para un menor el
 * Olimpo queda apagado y deshabilitado con su texto propio.
 */
export function communitySwitchRows(input: CommunitySwitchesInput): CommunitySwitchRow[] | null {
  const { general, attendees, olimpo, olimpoAllowed } = input
  if (
    general === undefined ||
    attendees === undefined ||
    olimpo === undefined ||
    olimpoAllowed === undefined
  ) {
    return null
  }
  return [
    {
      key: 'general',
      label: GENERAL_LABEL,
      caption: GENERAL_CAPTION,
      value: general,
      disabled: false,
    },
    {
      key: 'attendees',
      label: ATTENDEES_LABEL,
      caption: ATTENDEES_CAPTION,
      value: general && attendees,
      disabled: !general,
    },
    {
      key: 'olimpo',
      label: OLIMPO_LABEL,
      caption: olimpoAllowed ? OLIMPO_CAPTION : OLIMPO_MINOR_CAPTION,
      value: general && olimpoAllowed && olimpo,
      disabled: !general || !olimpoAllowed,
    },
  ]
}

const NOTICES: Record<CommunitySwitchKey, { on: string; off: string }> = {
  general: {
    on: 'Listo, tus compañeros ya te ven.',
    off: 'Listo, ya no aparecés en ninguna lista.',
  },
  attendees: {
    on: 'Listo, ya aparecés en quiénes van.',
    off: 'Listo, ya no aparecés en quiénes van.',
  },
  olimpo: {
    on: 'Listo, ya aparecés en el Olimpo.',
    off: 'Listo, ya no aparecés en el Olimpo.',
  },
}

/** Aviso que sale al guardar el cambio de un interruptor. */
export function communitySwitchNotice(key: CommunitySwitchKey, next: boolean): string {
  return next ? NOTICES[key].on : NOTICES[key].off
}

/**
 * A qué interruptor lleva "Ocultarme" (`/profile#comunidad`): a quiénes van si el general está
 * prendido, y al general si está apagado (es el único que se puede tocar).
 */
export function landingSwitchKey(general: boolean): CommunitySwitchKey {
  return general ? 'attendees' : 'general'
}
