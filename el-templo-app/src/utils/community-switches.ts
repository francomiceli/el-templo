import type { MemberPhotoState } from 'src/types/community'
import { rejectionReasonLabel } from 'src/utils/photo-messages'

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

export const ATTENDEES_LABEL = 'Aparecer en Reservas y encuentros'
export const ATTENDEES_CAPTION =
  'En las clases y encuentros a los que vas, tus compañeros ven tu nombre de pila, la inicial de tu apellido, tu foto y tu Aura. Si lo apagás, vos tampoco ves quiénes van.'

export const OLIMPO_LABEL = 'Aparecer en el Olimpo'
export const OLIMPO_CAPTION =
  'La lista de quienes más Aura suman en la semana, en tu sede y entre todas las sedes. Si lo apagás, vos tampoco la ves.'

// Fase 219.1 (UI-SPEC Pantalla 3). Los marcados [BORRADOR] son nuevos y Franco no los vio.
/** Propuesto 3 [BORRADOR]: el menor ve solo la fila general, apagada y deshabilitada. */
export const MINOR_CAPTION = 'La comunidad es para mayores de 18.'
/** Propuestos 5 y 6 [BORRADOR]: leyenda del general apagado (suma la declaración de mayoría de edad, D-26). */
export const GENERAL_OFF_CAPTION =
  'Si lo prendés, tus compañeros ven tu nombre de pila, la inicial de tu apellido, tu foto y tu Aura. Al prenderlo confirmás que sos mayor de 18.'

/** Propuesto 4 [BORRADOR]: fila de la foto de ficha que ven los compañeros. */
export const FICHA_ROW_VALUE = 'Tu foto en la comunidad'
export const FICHA_ROW_CAPTION = 'Es la de tu ficha. La cargó el equipo.'
export const FICHA_CHANGE_LABEL = 'Cambiar'
export const FICHA_REMOVE_LABEL = 'Quitar'
export const FICHA_CHANGE_ARIA = 'Cambiar tu foto de la comunidad'
export const FICHA_REMOVE_ARIA = 'Quitar tu foto de la comunidad'
export const FICHA_REMOVE_CONFIRM = {
  title: '¿Quitar esta foto de la comunidad?',
  message:
    'Tus compañeros dejan de verla. La ficha no cambia. Si después querés tener foto, subí una tuya.',
  okLabel: 'Quitar foto',
  cancelLabel: 'Volver',
} as const
export const FICHA_REMOVED_NOTICE = 'Listo, tus compañeros ya no ven esa foto.'
export const FICHA_REMOVE_ERROR = 'No pudimos quitar la foto. Probá de nuevo.'

/** Propuesto 8 [BORRADOR]: la foto está aprobada pero quien no aparece no se muestra a nadie. */
export const PHOTO_HIDDEN_CAPTION =
  'Tus compañeros no la ven mientras no aparezcas en la comunidad.'

/** Propuesto 9 [BORRADOR]: fila de la política de privacidad. */
export const POLICY_ROW_VALUE = 'Política de privacidad'
export const POLICY_ROW_CAPTION = 'Se abre en el navegador.'
export const POLICY_ROW_ARIA = 'Política de privacidad, se abre en el navegador'

export interface CommunitySwitchesInput {
  general?: boolean
  attendees?: boolean
  olimpo?: boolean
  olimpoAllowed?: boolean
  /** Fase 219.1: `false` = menor de 18. `undefined` = API vieja: no se inventa el menor. */
  allowed?: boolean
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
 * Con el general apagado las partes se ven apagadas, deshabilitadas y sin leyenda (D-02, Propuesto 7).
 * Un menor (`allowed === false`) ve UNA sola fila, apagada y deshabilitada, con su explicación (D-13).
 */
export function communitySwitchRows(input: CommunitySwitchesInput): CommunitySwitchRow[] | null {
  const { general, attendees, olimpo, olimpoAllowed, allowed } = input
  if (
    general === undefined ||
    attendees === undefined ||
    olimpo === undefined ||
    olimpoAllowed === undefined
  ) {
    return null
  }
  if (allowed === false) {
    return [
      {
        key: 'general',
        label: GENERAL_LABEL,
        caption: MINOR_CAPTION,
        value: false,
        disabled: true,
      },
    ]
  }
  return [
    {
      key: 'general',
      label: GENERAL_LABEL,
      caption: general ? GENERAL_CAPTION : GENERAL_OFF_CAPTION,
      value: general,
      disabled: false,
    },
    {
      key: 'attendees',
      label: ATTENDEES_LABEL,
      caption: general ? ATTENDEES_CAPTION : '',
      value: general && attendees,
      disabled: !general,
    },
    {
      key: 'olimpo',
      label: OLIMPO_LABEL,
      caption: general ? OLIMPO_CAPTION : '',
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

export interface CommunityPhotoRowInput {
  photo: MemberPhotoState | null | undefined
  general: boolean | undefined
  allowed: boolean | undefined
  /** Aura de la primera foto aprobada: la pasa la página para no importar constantes de Aura acá. */
  profilePhotoAura: number
}

export type PhotoRowModel =
  | { kind: 'ficha'; value: string; caption: string }
  | { kind: 'propia'; value: string; caption: string; tone: 'ink' | 'terra' | 'neg' }

/**
 * Qué dice la fila de foto de Ágora (UI-SPEC 3b y Propuestos 4 y 8). La foto de la ficha solo se
 * presenta como "Tu foto en la comunidad" si es la que ven los compañeros (`photo.shared`, DP-44);
 * si no (todavía sin responder o "No acepto", D-17), el alumno ve la fila de hoy sin foto.
 * Quien no aparece en la comunidad (general apagado o menor) no es visto por nadie: la leyenda lo dice.
 */
export function communityPhotoRow(input: CommunityPhotoRowInput): PhotoRowModel {
  const { photo, general, allowed, profilePhotoAura } = input
  const hidden = general === false || allowed === false
  if (photo?.status === 'aprobada' && photo.source === 'ficha') {
    if (photo.shared === true) {
      // Conserva "Cambiar" y "Quitar" aunque hoy no aparezca: así puede quitarla antes de volver.
      return {
        kind: 'ficha',
        value: FICHA_ROW_VALUE,
        caption: hidden ? PHOTO_HIDDEN_CAPTION : FICHA_ROW_CAPTION,
      }
    }
    return noPhotoRow(profilePhotoAura)
  }
  switch (photo?.status) {
    case 'pendiente':
      return {
        kind: 'propia',
        value: 'En revisión',
        caption: 'La ven tus compañeros cuando la aprobemos.',
        tone: 'ink',
      }
    case 'aprobada':
      return {
        kind: 'propia',
        value: 'Aprobada',
        caption: hidden ? PHOTO_HIDDEN_CAPTION : 'Aparece en las listas de la clase.',
        tone: 'ink',
      }
    case 'rechazada': {
      // Supuesto registrado en 214-DECISIONES-AUTONOMAS.md §5 (D-69).
      const label = rejectionReasonLabel(photo.rejectionReason)
      return {
        kind: 'propia',
        value: 'No fue aprobada',
        caption: label ? `Motivo: ${label}. Podés subir otra.` : 'Podés subir otra.',
        tone: 'neg',
      }
    }
    default:
      return noPhotoRow(profilePhotoAura)
  }
}

function noPhotoRow(profilePhotoAura: number): PhotoRowModel {
  return {
    kind: 'propia',
    value: 'Subí tu foto',
    caption: `La primera foto aprobada suma ${profilePhotoAura} de Aura.`,
    tone: 'terra',
  }
}
