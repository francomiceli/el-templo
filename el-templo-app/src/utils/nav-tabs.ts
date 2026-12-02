/**
 * Fase 220 (NAV-02, NAV-03): la barra de abajo como funciones puras.
 *
 * Existe porque la barra vivía dentro de `MainLayout.vue`, que no se puede montar en un test (DP-5).
 * La barra del teléfono y el riel de escritorio usan esta misma lista.
 *
 * Reglas que esta lista fija:
 * - D-02: el orden es Mi Templo, Ágora, Entrenar, Reservas, Oráculo.
 * - D-11: Oráculo lleva UN solo punto si hay cualquiera de los dos avisos.
 * - D-13: dentro de Planes el aviso de "plan cargado" no se cuenta; el de Empezá acá sí.
 * - D-14: el aviso de Empezá acá vale solo para alumnos nuevos que no abrieron las historias.
 * - D-15: el punto no mira cuánto le queda al plan.
 * - D-16 (220): Entrenar y Reservas nunca llevan punto. 221 D-24: Ágora lleva punto por encuentros nuevos sin ver,
 *   y no se dibuja estando en Ágora. Propuesta 15 (221): la página de un encuentro marca Ágora.
 * - DP-3: Oráculo se marca en la Guía, en la portada, en Tus músculos y en Planes.
 * - DP-6: el botón Oráculo apunta siempre a la portada (no se mira el interruptor de anatomía).
 *
 * Sin Vue, sin router, sin stores.
 */
import { agoraDotLabel } from 'src/constants/agora-copy'
import { AGORA_TAB_LABEL, ORACULO_DOT_LABELS, ORACULO_TAB_LABEL } from 'src/constants/oraculo-copy'
import { isIntroPending, type IntroPendingInput } from 'src/modules/guia/new-member'

export const ORACULO_HOME_PATH = '/training/guia/inicio'
export const ORACULO_HOME_ROUTE_NAME = 'guia-inicio'
export const GUIA_PATH = '/training/guia'
export const PLANES_PATH = '/planes'
export const AGORA_PATH = '/agora'
export const AGORA_ROUTE_NAME = 'agora'
// Sketch 048: la portada de Ágora y, a un toque, el detalle del Olimpo y la lista de encuentros. Las tres cuelgan
// de `/agora`, así que el botón Ágora de la barra queda marcado en las tres (`pathIsUnder`).
export const AGORA_OLIMPO_PATH = '/agora/olimpo'
export const AGORA_OLIMPO_ROUTE_NAME = 'agora-olimpo'
export const AGORA_ENCUENTROS_PATH = '/agora/encuentros'
export const AGORA_ENCUENTROS_ROUTE_NAME = 'agora-encuentros'
export const ENCUENTROS_PATH = '/encuentros'

export type NavTabKey = 'mi-templo' | 'agora' | 'entrenar' | 'reservas' | 'oraculo'

export interface NavTab {
  key: NavTabKey
  to: string
  icon: string
  label: string
  /** Por defecto 24px en el layout. */
  size?: string
  /** Direcciones que lo marcan (la propia y lo que cuelga de ella). */
  match: readonly string[]
  /** Direcciones que NO lo marcan aunque caigan en `match`. */
  except?: readonly string[]
}

export const NAV_TABS: readonly NavTab[] = [
  {
    key: 'mi-templo',
    to: '/mi-templo',
    icon: 'account_balance',
    label: 'Mi Templo',
    match: ['/mi-templo'],
  },
  {
    key: 'agora',
    to: AGORA_PATH,
    // Elección provisoria (sketch 042, falta que Franco elija): cambiar el par de íconos es tocar
    // estas dos líneas (Ágora y Oráculo) y nada más.
    icon: 'groups',
    // UAT 2026-12-02: el glifo de "groups" es ancho y bajo y a 24px se veía más chico que el resto.
    size: '28px',
    label: AGORA_TAB_LABEL,
    match: [AGORA_PATH, ENCUENTROS_PATH],
  },
  {
    key: 'entrenar',
    to: '/training',
    icon: 'img:/icons/entrenar.svg',
    label: 'Entrenar',
    size: '26px',
    match: ['/training'],
    except: [GUIA_PATH],
  },
  {
    key: 'reservas',
    to: '/reservas',
    icon: 'event_available',
    label: 'Reservas',
    match: ['/reservas'],
  },
  {
    key: 'oraculo',
    to: ORACULO_HOME_PATH,
    icon: 'auto_stories',
    label: ORACULO_TAB_LABEL,
    match: [GUIA_PATH, PLANES_PATH],
  },
]

export function navTabIcon(key: NavTabKey): string {
  const tab = NAV_TABS.find((t) => t.key === key)
  if (!tab) throw new Error(`Botón de la barra desconocido: ${key}`)
  return tab.icon
}

/** `path` es `base` o cuelga de ella, por segmento (`/planesXYZ` no cuelga de `/planes`, DP-19). */
export function pathIsUnder(path: string, base: string): boolean {
  return path === base || path.startsWith(base + '/')
}

export function isNavTabActive(tab: NavTab, path: string): boolean {
  if (!tab.match.some((base) => pathIsUnder(path, base))) return false
  return !(tab.except ?? []).some((base) => pathIsUnder(path, base))
}

export interface OraculoNoticesInput extends IntroPendingInput {
  hasUnseenPlanUpdate: boolean | undefined
  now: Date
}

export interface OraculoNotices {
  plan: boolean
  intro: boolean
}

/** Los dos avisos que Oráculo puede llevar. El de plan no depende del rol (DP-26). */
export function oraculoNotices(input: OraculoNoticesInput): OraculoNotices {
  return {
    plan: input.hasUnseenPlanUpdate === true,
    intro: isIntroPending(input, input.now),
  }
}

export interface NavTabDot {
  /** Sin `label` el punto es decorativo (Mi Templo, como hoy). */
  label?: string
}

export interface NavTabsInput {
  notices: OraculoNotices
  path: string
  evaluationEligible: boolean
  /** Encuentros próximos del país que el alumno todavía no vio (lo manda el servidor). El Olimpo no cuenta. */
  agoraUnseen: number
}

export function navTabDot(key: NavTabKey, input: NavTabsInput): NavTabDot | null {
  switch (key) {
    case 'mi-templo':
      return input.evaluationEligible ? {} : null
    case 'oraculo': {
      const plan = input.notices.plan && !pathIsUnder(input.path, PLANES_PATH)
      const intro = input.notices.intro
      if (plan && intro) return { label: ORACULO_DOT_LABELS.both }
      if (plan) return { label: ORACULO_DOT_LABELS.plan }
      if (intro) return { label: ORACULO_DOT_LABELS.intro }
      return null
    }
    case 'agora':
      if (input.agoraUnseen > 0 && !pathIsUnder(input.path, AGORA_PATH)) {
        return { label: agoraDotLabel(input.agoraUnseen) }
      }
      return null
    case 'entrenar':
    case 'reservas':
      return null
    default: {
      // Si se suma una key y no se decide su punto acá, el compilador avisa.
      const unreachable: never = key
      return unreachable
    }
  }
}

export interface NavTabView extends NavTab {
  active: boolean
  dot: NavTabDot | null
}

export function buildNavTabs(input: NavTabsInput): NavTabView[] {
  return NAV_TABS.map((tab) => ({
    ...tab,
    active: isNavTabActive(tab, input.path),
    dot: navTabDot(tab.key, input),
  }))
}
