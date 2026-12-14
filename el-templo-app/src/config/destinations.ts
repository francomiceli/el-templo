// ESPEJO de `el-templo-api/src/modules/communications/destinations.ts`. La
// fuente de verdad es la API — si cambiás una ruta acá y no allá,
// `test/communications/destinations-sync.test.ts` queda en rojo.
//
// Fase 193 (D-01, D-02, D-03, D-04). El repo no tiene un paquete de tipos
// compartido entre las 3 apps, así que la lista curada de secciones se
// duplica de forma mínima; la validación (`validateDestination`,
// `validateWhatsAppText`) es SOLO server-side (D-05) y no vive acá.

export type AppSectionKey =
  | 'mi_templo'
  | 'reservas'
  | 'programas'
  | 'referidos'
  | 'proponer_mejora'
  | 'mi_plan'
  | 'volver'
  | 'guia'
  | 'empeza_aca'
  | 'conquer'
  | 'estirar'
  | 'mi_2026'
  | 'mis_hazanas'
  | 'agora'
  | 'olimpo'
  | 'encuentros'
  | 'oraculo'
  | 'entrenar'
  | 'perfil'

export interface AppSection {
  key: AppSectionKey
  label: string
  route: string
}

export const APP_SECTIONS: readonly AppSection[] = [
  {
    key: 'mi_templo',
    label: 'Mi Templo',
    route: '/mi-templo',
  },
  {
    key: 'reservas',
    label: 'Reservas',
    route: '/reservas',
  },
  {
    key: 'programas',
    label: 'Programas',
    route: '/planes',
  },
  // Fase 194 D-26: el label es copy visible. La clave `referidos` y la ruta quedan (espejo de
  // la API, que usan las builds publicadas): `/mis-referidos` es un redirect a `/mis-invitados`
  // en router/routes.ts. Sin comentarios DENTRO de la tupla: destinations-sync.test.ts la
  // extrae por regex contigua key/label/route.
  {
    key: 'referidos',
    label: 'Invitaciones',
    route: '/mis-referidos',
  },
  {
    key: 'proponer_mejora',
    label: 'Proponer mejora',
    route: '/proponer-mejora',
  },
  {
    key: 'mi_plan',
    label: 'Mi plan',
    route: '/planes',
  },
  {
    key: 'volver',
    label: 'Volver',
    route: '/volver',
  },
  {
    key: 'guia',
    label: 'Guía',
    route: '/training/guia',
  },
  // SPEC "La Guía pasa a ser las historias" (2026-09-24): las historias de
  // bienvenida ya no tienen pantalla propia — viven DENTRO de la Guía
  // (`/training/guia`). La key `empeza_aca` NO se borra (puede haber avisos
  // ya guardados con este destino) pero ahora resuelve a la MISMA ruta que
  // `guia` — ambas quedan como sinónimos de un mismo lugar.
  {
    key: 'empeza_aca',
    label: 'Empezá acá',
    route: '/training/guia',
  },
  // Fase 201 D-11: destino del pop-up de lanzamiento de Conquer, Entrenar ▸ Conquer.
  {
    key: 'conquer',
    label: 'Conquer',
    route: '/training?tab=conquer',
  },
  // Fase 213 D-12: deep link del push ¿Estiraste? (la ruta lleva from=push).
  {
    key: 'estirar',
    label: 'Estirar después de clase',
    route: '/training/estirar?from=push',
  },
  // 2026-12-13: destinos que el selector del admin no ofrecía. La API les suma una ruta de respaldo
  // para los builds que no los conocen (`legacyRoute`), que este espejo no necesita.
  {
    key: 'mi_2026',
    label: 'Tu 2026',
    route: '/mi-2026',
  },
  {
    key: 'mis_hazanas',
    label: 'Mis hazañas',
    route: '/mis-hazanas',
  },
  {
    key: 'agora',
    label: 'Ágora',
    route: '/agora',
  },
  {
    key: 'olimpo',
    label: 'Ágora: Olimpo',
    route: '/agora/olimpo',
  },
  {
    key: 'encuentros',
    label: 'Ágora: Encuentros',
    route: '/agora/encuentros',
  },
  {
    key: 'oraculo',
    label: 'Oráculo',
    route: '/training/guia/inicio',
  },
  {
    key: 'entrenar',
    label: 'Entrenar',
    route: '/training',
  },
  {
    key: 'perfil',
    label: 'Perfil',
    route: '/profile',
  },
]

export type DestinationType = 'app_section' | 'whatsapp_sales'

export interface Destination {
  type: DestinationType
  section: AppSectionKey | null
  whatsappText: string | null
}

export const DEFAULT_WHATSAPP_TEXT =
  'Hola! Quiero más información sobre El Templo'

export const CONTACT_SALES_ROUTE = '/contacto-ventas'

export const FALLBACK_ROUTE = '/mi-templo'

const APP_SECTION_ROUTE_BY_KEY: ReadonlyMap<AppSectionKey, string> = new Map(
  APP_SECTIONS.map((section) => [section.key, section.route]),
)

function isAppSectionKey(value: unknown): value is AppSectionKey {
  return (
    typeof value === 'string' &&
    APP_SECTIONS.some((section) => section.key === value)
  )
}

export function resolveDestinationRoute(destination: Destination): string {
  if (destination.type === 'whatsapp_sales') {
    return CONTACT_SALES_ROUTE
  }
  if (destination.section && isAppSectionKey(destination.section)) {
    return APP_SECTION_ROUTE_BY_KEY.get(destination.section) ?? FALLBACK_ROUTE
  }
  return FALLBACK_ROUTE
}

/**
 * 2026-12-13: la ruta de un destino de sección que llega del servidor (aviso pop-up, tarjeta de Mi
 * Templo, novedad). Si este build conoce la sección, va a SU ruta; si no (dato corrupto o una sección
 * más nueva que este build), a la que mandó el servidor. Hace falta porque para las secciones nuevas
 * el servidor manda en `route` la ruta de respaldo de los builds viejos (Mi Templo), no la de la
 * sección.
 */
export function routeForSection(section: string | null | undefined, serverRoute: string): string {
  const known = APP_SECTIONS.find((candidate) => candidate.key === section)
  if (known) return known.route
  return serverRoute.trim() !== '' ? serverRoute : FALLBACK_ROUTE
}

export function fallbackRouteFor(destination: Destination): string {
  if (destination.type === 'app_section') {
    return resolveDestinationRoute(destination)
  }
  return FALLBACK_ROUTE
}
