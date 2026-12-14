// Módulo: communications — destino común (Fase 193, D-01, D-02, D-03, D-04)
//
// QUÉ ES
// ------
// La fuente de verdad de "destino": a dónde lleva un tap en una push, un
// aviso pop-up, una tarjeta de Mi Templo o (más adelante) una placa de TV.
// Un destino es UNO de dos tipos: una sección curada de la app, o el
// WhatsApp de ventas con un texto pre-cargado editable.
//
// Este archivo NO expone rutas HTTP (eso es de los planes 04/05/06/08/09/14
// de la fase). Es un módulo puro: tipos + constantes + funciones de
// validación/resolución, sin `db` ni `request`.
//
// ESPEJOS (D-01)
// ---------------
// El repo no tiene un paquete de tipos compartido entre las 3 apps.
// `el-templo-admin/src/config/destinations.ts` y
// `el-templo-app/src/config/destinations.ts` duplican `APP_SECTIONS` a mano;
// `test/communications/destinations-sync.test.ts` rompe si divergen.
//
// FAIL-CLOSED ANTE UN DESTINO CORRUPTO (D-04, T-193-04)
// -------------------------------------------------------
// `resolveDestinationRoute` NUNCA lanza: una key desconocida (dato corrupto,
// versión vieja de la app, aviso mal migrado) cae a `FALLBACK_ROUTE`. Un
// destino roto no puede tumbar el render de un pop-up o una tarjeta.

/**
 * Las secciones curadas de la app a las que puede apuntar un destino
 * `app_section`. Agregar una sección es un cambio de código chico: sumar un
 * valor acá (y en los dos espejos).
 */
export type AppSectionKey =
  | "mi_templo"
  | "reservas"
  | "programas"
  | "referidos"
  | "proponer_mejora"
  | "mi_plan"
  | "volver"
  // SPEC "Empezá acá" A4: destinos nuevos para que un pop-up/tarjeta/placa TV
  // pueda apuntar directo a la Guía o a las historias de bienvenida.
  | "guia"
  | "empeza_aca"
  // Fase 201 D-11: destino del pop-up de lanzamiento de Conquer.
  | "conquer"
  // Fase 213 D-12: deep link del push ¿Estiraste?.
  | "estirar"
  // 2026-12-13 (pedido de Franco): los destinos que faltaban en el selector
  // del admin. Los de pantallas recientes llevan `legacyRoute` (ver AppSection).
  | "mi_2026"
  | "mis_hazanas"
  | "agora"
  | "olimpo"
  | "encuentros"
  | "oraculo"
  | "entrenar"
  | "perfil";

export interface AppSection {
  key: AppSectionKey;
  label: string;
  route: string;
  /**
   * A dónde va una app que NO conoce esta sección (un build publicado antes
   * de que la sección existiera). Esa app no resuelve por `key`: navega a la
   * ruta que le manda el servidor, y si la ruta no existe en ese build
   * termina en la página de 404. Con `legacyRoute`, el servidor le manda esta
   * ruta (ver {@link fallbackRouteFor}) y la app que sí conoce la sección
   * resuelve `route` por su `key`. Sin el campo, viaja `route` (las secciones
   * anteriores al 2026-12-13 y las que apuntan a una pantalla que existe
   * desde siempre, como Entrenar o Perfil).
   *
   * Toda sección NUEVA cuya pantalla no esté en todos los builds publicados lo
   * lleva: no hay actualización forzada de la app.
   */
  legacyRoute?: string;
}

/**
 * D-01: lista curada de secciones de la app, definida UNA vez acá.
 *
 * `programas` y `mi_plan` apuntan hoy a la MISMA ruta `/planes` porque
 * `PlanesPage.vue` contiene las dos secciones ("Planes Por Objetivos" =
 * programas, "Tu plan actual" = mi plan) y la app no registra hoy una ruta
 * propia de programas (ver `el-templo-app/src/modules/plan/routes.ts`). Si
 * en el futuro se registra una ruta propia, se cambia SOLO esta tabla (y sus
 * dos espejos).
 */
export const APP_SECTIONS: readonly AppSection[] = [
  {
    key: "mi_templo",
    label: "Mi Templo",
    route: "/mi-templo",
  },
  {
    key: "reservas",
    label: "Reservas",
    route: "/reservas",
  },
  {
    key: "programas",
    label: "Programas",
    route: "/planes",
  },
  {
    key: "referidos",
    // Fase 194 D-26: el label es copy visible (selector de destino del admin).
    // La clave `referidos` y la ruta quedan: las builds publicadas las usan.
    label: "Invitaciones",
    route: "/mis-referidos",
  },
  {
    key: "proponer_mejora",
    label: "Proponer mejora",
    route: "/proponer-mejora",
  },
  {
    key: "mi_plan",
    label: "Mi plan",
    route: "/planes",
  },
  {
    key: "volver",
    label: "Volver",
    route: "/volver",
  },
  {
    key: "guia",
    label: "Guía",
    route: "/training/guia",
  },
  // SPEC "La Guía pasa a ser las historias" (2026-09-24): las historias de
  // bienvenida ya no tienen pantalla propia — viven DENTRO de la Guía
  // (`/training/guia`). La key `empeza_aca` NO se borra (puede haber avisos
  // ya guardados con este destino) pero ahora resuelve a la MISMA ruta que
  // `guia` — ambas quedan como sinónimos de un mismo lugar.
  {
    key: "empeza_aca",
    label: "Empezá acá",
    route: "/training/guia",
  },
  // Fase 201 D-11: destino del pop-up de lanzamiento de Conquer, Entrenar ▸
  // Conquer. Un build viejo abre `/training` y cae en Semana (no rompe).
  {
    key: "conquer",
    label: "Conquer",
    route: "/training?tab=conquer",
  },
  // Fase 213 (D-12): deep link del push ¿Estiraste?. La ruta lleva from=push
  // porque la página marca la apertura del push. Un build viejo no conoce la
  // sección, cae a `route` y termina en la página de 404 de la app: por eso la
  // plantilla nace apagada, ver TEMPLATE_SEEDS.
  {
    key: "estirar",
    label: "Estirar después de clase",
    route: "/training/estirar?from=push",
  },
  // 2026-12-13 (pedido de Franco): destinos que el selector del admin no
  // ofrecía. Un build viejo (anterior a la app 1.11.0) no conoce estas keys:
  // recibe `legacyRoute` y abre Mi Templo, nunca un 404 (Ágora existe recién
  // desde la 1.9.10; «Tu 2026» y Mis hazañas, desde la 1.11.0). Entrenar y
  // Perfil existen en todos los builds: no lo necesitan. Si el alumno no puede
  // ver «Tu 2026» (pocas sesiones, función cerrada) la propia página lo lleva
  // a Mi Templo.
  {
    key: "mi_2026",
    label: "Tu 2026",
    route: "/mi-2026",
    legacyRoute: "/mi-templo",
  },
  {
    key: "mis_hazanas",
    label: "Mis hazañas",
    route: "/mis-hazanas",
    legacyRoute: "/mi-templo",
  },
  {
    key: "agora",
    label: "Ágora",
    route: "/agora",
    legacyRoute: "/mi-templo",
  },
  {
    key: "olimpo",
    label: "Ágora: Olimpo",
    route: "/agora/olimpo",
    legacyRoute: "/mi-templo",
  },
  {
    key: "encuentros",
    label: "Ágora: Encuentros",
    route: "/agora/encuentros",
    legacyRoute: "/mi-templo",
  },
  {
    key: "oraculo",
    label: "Oráculo",
    route: "/training/guia/inicio",
    legacyRoute: "/mi-templo",
  },
  {
    key: "entrenar",
    label: "Entrenar",
    route: "/training",
  },
  {
    key: "perfil",
    label: "Perfil",
    route: "/profile",
  },
];

/** Los dos tipos de destino (D-01). */
export type DestinationType = "app_section" | "whatsapp_sales";

/**
 * Un destino ya validado. `section` solo aplica a `app_section`;
 * `whatsappText` solo aplica a `whatsapp_sales` (`null` = usar
 * {@link DEFAULT_WHATSAPP_TEXT}).
 */
export interface Destination {
  type: DestinationType;
  section: AppSectionKey | null;
  whatsappText: string | null;
}

/**
 * D-02: texto de WhatsApp por defecto global, usado cuando un destino
 * `whatsapp_sales` no trae `whatsappText` propio.
 */
export const DEFAULT_WHATSAPP_TEXT =
  "Hola! Quiero más información sobre El Templo";

/** D-03: ruta interna nueva de la app que salta a WhatsApp de ventas. */
export const CONTACT_SALES_ROUTE = "/contacto-ventas";

/** D-04: ruta de fallback para apps viejas o destinos corruptos. Nunca 404. */
export const FALLBACK_ROUTE = "/mi-templo";

const APP_SECTION_KEYS: ReadonlySet<string> = new Set(
  APP_SECTIONS.map((section) => section.key),
);

const APP_SECTION_ROUTE_BY_KEY: ReadonlyMap<AppSectionKey, string> = new Map(
  APP_SECTIONS.map((section) => [section.key, section.route]),
);

const APP_SECTION_LEGACY_ROUTE_BY_KEY: ReadonlyMap<AppSectionKey, string> =
  new Map(
    APP_SECTIONS.map((section) => [
      section.key,
      section.legacyRoute ?? section.route,
    ]),
  );

/** Type guard: si `value` es una de las keys curadas de {@link APP_SECTIONS}. */
export function isAppSectionKey(value: unknown): value is AppSectionKey {
  return typeof value === "string" && APP_SECTION_KEYS.has(value);
}

/**
 * Fix "sección de destino no es válida" (2026-09-24, Sentry NODE-5V, template
 * 2312): mapea la `route` de fallback de una plantilla de sistema a la
 * `AppSectionKey` curada que le corresponde, para que `seedTemplates` (y el
 * backfill de la migración 0239) nazcan con `destination_section` poblado en
 * vez de NULL — `PushRuleEditorDialog.vue` cargaba ese NULL, el selector lo
 * mostraba como `APP_SECTIONS[0]` por default, y al guardar sin tocar nada
 * `validateDestination` rechazaba el NULL con 400.
 *
 * Pura, sin `db`: mismo criterio que el resto de este módulo. `/mi-camino` ya
 * no es una ruta real de la app (las 3 plantillas de programas la usaban) —
 * mapea a `programas`, que hoy resuelve a `/planes` (ver el comentario de
 * `APP_SECTIONS`). Cualquier ruta no listada cae a `mi_templo`, igual que
 * `resolveDestinationRoute` cae a `FALLBACK_ROUTE` ante una key desconocida.
 */
export function appSectionForRoute(route: string): AppSectionKey {
  switch (route) {
    case "/reservas":
      return "reservas";
    case "/mis-referidos":
      return "referidos";
    case "/planes":
      return "mi_plan";
    case "/mi-camino":
      return "programas";
    case "/training?tab=conquer":
      return "conquer";
    case "/training/estirar?from=push":
      return "estirar";
    default:
      return "mi_templo";
  }
}

/**
 * Ruta interna a la que resuelve un destino ya validado. Nunca lanza
 * (D-04/T-193-04): una `section` desconocida cae a {@link FALLBACK_ROUTE}.
 */
export function resolveDestinationRoute(destination: Destination): string {
  if (destination.type === "whatsapp_sales") {
    return CONTACT_SALES_ROUTE;
  }
  if (destination.section && isAppSectionKey(destination.section)) {
    return APP_SECTION_ROUTE_BY_KEY.get(destination.section) ?? FALLBACK_ROUTE;
  }
  return FALLBACK_ROUTE;
}

/**
 * La ruta que viaja en `data.route` del payload FCM para apps viejas (D-04):
 * para `app_section`, la `legacyRoute` de la sección si la tiene y si no su
 * propia ruta; {@link FALLBACK_ROUTE} para `whatsapp_sales` (una app vieja no
 * sabe abrir WhatsApp desde acá). La app que conoce la sección no usa esta
 * ruta: resuelve por `destinationSection`. Nunca lanza.
 */
export function fallbackRouteFor(destination: Destination): string {
  if (destination.type !== "app_section") {
    return FALLBACK_ROUTE;
  }
  if (destination.section && isAppSectionKey(destination.section)) {
    return (
      APP_SECTION_LEGACY_ROUTE_BY_KEY.get(destination.section) ?? FALLBACK_ROUTE
    );
  }
  return FALLBACK_ROUTE;
}

/**
 * La `route` que se le manda a la app dentro del destino de un aviso pop-up,
 * una tarjeta de Mi Templo o una novedad (2026-12-13). Esos tres no pasan por
 * el payload de una push, pero tienen el mismo problema: un build viejo hace
 * `router.push(route)` sin mirar la sección. Por eso para una sección viaja la
 * ruta segura para builds viejos ({@link fallbackRouteFor}) y la app que conoce
 * la sección resuelve por `section`. WhatsApp sigue llevando
 * {@link CONTACT_SALES_ROUTE}: la app le agrega el texto.
 */
export function appPayloadRouteFor(destination: Destination): string {
  if (destination.type === "whatsapp_sales") {
    return CONTACT_SALES_ROUTE;
  }
  return fallbackRouteFor(destination);
}

/** Longitud máxima del texto de WhatsApp editable (D-02). */
export const WHATSAPP_TEXT_MAX_LENGTH = 300;

/**
 * T-193-02: patrones prohibidos en el texto de WhatsApp editable — evita que
 * el admin arme un mensaje con links arbitrarios que se abren desde el
 * dominio de la marca.
 */
const FORBIDDEN_TEXT_PATTERNS = [/https?:\/\//i, /wa\.me/i];

/** Cuántos saltos de línea como máximo tolera el texto (T-193-02). */
const MAX_NEWLINES = 3;

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: string };

/**
 * Valida el texto pre-cargado de WhatsApp de un destino/aviso/notificación
 * (D-02, T-193-02). Rechaza: vacío tras `trim`, más de
 * {@link WHATSAPP_TEXT_MAX_LENGTH} caracteres, `http://`/`https://`/`wa.me`,
 * o más de {@link MAX_NEWLINES} saltos de línea.
 */
export function validateWhatsAppText(
  text: string,
): { ok: true } | { ok: false; reason: string } {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: "El texto no puede estar vacío" };
  }
  if (trimmed.length > WHATSAPP_TEXT_MAX_LENGTH) {
    return {
      ok: false,
      reason: `El texto no puede superar los ${WHATSAPP_TEXT_MAX_LENGTH} caracteres`,
    };
  }
  for (const pattern of FORBIDDEN_TEXT_PATTERNS) {
    if (pattern.test(text)) {
      return { ok: false, reason: "El texto no puede contener links" };
    }
  }
  const newlineCount = text.split("\n").length - 1;
  if (newlineCount > MAX_NEWLINES) {
    return {
      ok: false,
      reason: `El texto no puede tener más de ${MAX_NEWLINES} saltos de línea`,
    };
  }
  return { ok: true };
}

/**
 * Normaliza y valida la forma completa de un destino (D-01/D-02/D-05):
 * - `app_section` exige `section` en la lista curada y `whatsappText: null`.
 * - `whatsapp_sales` exige `section: null` y `whatsappText` en `null` (usa
 *   el default global) o un texto que pase {@link validateWhatsAppText}.
 */
export function validateDestination(
  input: unknown,
): ValidationResult<Destination> {
  if (typeof input !== "object" || input === null) {
    return { ok: false, reason: "El destino debe ser un objeto" };
  }

  const candidate = input as Record<string, unknown>;
  const { type, section, whatsappText } = candidate;

  if (type !== "app_section" && type !== "whatsapp_sales") {
    return {
      ok: false,
      reason: "El tipo de destino debe ser 'app_section' o 'whatsapp_sales'",
    };
  }

  if (type === "app_section") {
    if (!isAppSectionKey(section)) {
      return { ok: false, reason: "La sección de destino no es válida" };
    }
    if (whatsappText !== null && whatsappText !== undefined) {
      return {
        ok: false,
        reason: "Un destino de sección de app no lleva texto de WhatsApp",
      };
    }
    return { ok: true, value: { type, section, whatsappText: null } };
  }

  // type === "whatsapp_sales"
  if (section !== null && section !== undefined) {
    return {
      ok: false,
      reason: "Un destino de WhatsApp de ventas no lleva sección",
    };
  }
  if (whatsappText === null || whatsappText === undefined) {
    return { ok: true, value: { type, section: null, whatsappText: null } };
  }
  if (typeof whatsappText !== "string") {
    return { ok: false, reason: "El texto de WhatsApp debe ser texto" };
  }
  const textResult = validateWhatsAppText(whatsappText);
  if (!textResult.ok) {
    return { ok: false, reason: textResult.reason };
  }
  return { ok: true, value: { type, section: null, whatsappText } };
}
