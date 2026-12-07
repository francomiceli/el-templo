/**
 * Accionables del profe (fase 222): textos por defecto, títulos, límites y validación.
 *
 * - D-11: los textos por defecto son los que aprobó Franco palabra por palabra. NO se
 *   reescriben ni se "mejoran": se copian tal cual. Formato fijo: una línea de contexto
 *   y tres viñetas, cada una con su comienzo en negrita (`lead`) y el resto (`body`).
 * - D-12: la viñeta de "Nuevo" nombra la guía "Tu camino empieza acá" (comillas rectas; 222.1-11 la renombró).
 * - D-13 / DP-10: "El Templo" se guarda como `{gimnasio}` en los tres lugares donde D-11
 *   lo nombra; `resolveGymName` lo reemplaza por el nombre del tenant al servir.
 * - DP-9: la edición por gimnasio vive en `settings.ts` (plan 02); allá se usa
 *   `normalizeAccionableText` tanto para leer como para escribir (una sola validación).
 * - DP-12: una viñeta se dibuja "<strong>lead</strong>, body"; por eso van por separado
 *   y la coma la pone el dibujo.
 */

import type { AccionableGroupKey, AccionableText } from "./types";
import { ACCIONABLE_GROUP_KEYS } from "./types";

/** Títulos de los grupos (D-02). "El resto" no es un grupo de la API. */
export const ACCIONABLE_GROUP_TITLES: Record<AccionableGroupKey, string> = {
  prueba: "Sesión de prueba",
  celebrar: "Para celebrar",
  nuevo: "Nuevo",
  vuelve: "Vuelve tras ausencia",
  molestia: "Molestia o mal día",
};

/**
 * Título del bloque gris del final de la lista: los alumnos sin ningún grupo. No es un
 * grupo de la API (lo arma el admin), pero el título es editable por gimnasio como los
 * textos. 2026-12-07: antes decía "El resto" y se leía como si esos alumnos importaran menos.
 */
export const DEFAULT_REST_TITLE = "Sin novedades";

/** Largo máximo del título del bloque sin grupo (como el `lead` de una viñeta). */
export const REST_TITLE_MAX_LENGTH = 40;

/** Recorta y valida el título del bloque sin grupo; null si queda vacío o es muy largo. */
export function normalizeRestTitle(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const title = input.replace(/\s+/g, " ").trim();
  if (title.length === 0 || title.length > REST_TITLE_MAX_LENGTH) return null;
  return title;
}

/** Marca del nombre del gimnasio en los textos (DP-10). */
export const GYM_PLACEHOLDER = "{gimnasio}";

/** Nombre de respaldo si el gimnasio no tuviera nombre. */
export const GYM_NAME_FALLBACK = "el gimnasio";

/** Límites de los textos editables (DP-9). Una sola fuente para leer y escribir. */
export const ACCIONABLE_TEXT_LIMITS = {
  context: 160,
  lead: 40,
  body: 280,
  bullets: 3,
} as const;

/** Textos por defecto de D-11 (con `{gimnasio}` donde D-11 nombra al gimnasio). */
export const DEFAULT_ACCIONABLE_TEXTS: Record<
  AccionableGroupKey,
  AccionableText
> = {
  prueba: {
    context: "Es su primera vez en {gimnasio}.",
    bullets: [
      {
        lead: "Al llegar",
        body: "preguntale qué lo trae, si tiene alguna lesión o dolor y si entrenó antes.",
      },
      {
        lead: "Si le falta entrenamiento",
        body: "no le exijas el bloque completo: dale ejercicios para que muestre su fuerza y vaya entendiendo su cuerpo.",
      },
      { lead: "Al terminar", body: "preguntale cómo se sintió." },
    ],
  },
  celebrar: {
    context: "Hay algo para festejar.",
    bullets: [
      {
        lead: "Al llegar",
        body: "saludalo por su cumpleaños o su aniversario en {gimnasio}.",
      },
      {
        lead: "Durante la clase",
        body: "que el grupo se entere: una mención o un aplauso al empezar.",
      },
      { lead: "Al terminar", body: "regalale Aura desde la lista." },
    ],
  },
  nuevo: {
    context: "Está en su primer mes en {gimnasio}.",
    bullets: [
      {
        lead: "Al llegar",
        body: "saludalo por su nombre y preguntale cómo viene con las clases.",
      },
      {
        lead: "Durante la clase",
        body: "asegurate de que entienda la mecánica: qué bloque toca, qué formato es y qué versión del ejercicio le conviene.",
      },
      {
        lead: "Al terminar",
        body: 'recordale que en la app tiene la guía "Tu camino empieza acá" para seguir aprendiendo.',
      },
    ],
  },
  vuelve: {
    context: "Volvió después de una pausa.",
    bullets: [
      {
        lead: "Al llegar",
        body: "dale la bienvenida y preguntale por qué paró, sin reproche.",
      },
      {
        lead: "Durante la clase",
        body: "que arranque más suave: menos carga o una versión más simple del ejercicio.",
      },
      {
        lead: "Al terminar",
        body: "preguntale cómo se sintió y animalo a reservar la próxima.",
      },
    ],
  },
  molestia: {
    context: "Hoy no viene al 100 %.",
    bullets: [
      {
        lead: "Al llegar",
        body: "preguntale cómo está la zona o cómo se siente.",
      },
      {
        lead: "Durante la clase",
        body: "dale una versión que no cargue la zona, o bajale la intensidad si durmió mal o tiene poca energía.",
      },
      { lead: "Al terminar", body: "preguntale cómo terminó." },
    ],
  },
};

export function isAccionableGroupKey(v: unknown): v is AccionableGroupKey {
  return (
    typeof v === "string" &&
    (ACCIONABLE_GROUP_KEYS as readonly string[]).includes(v)
  );
}

/** Recorta y valida un texto; null si falta algo, queda vacío o pasa un límite. */
function cleanField(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > max) return null;
  return trimmed;
}

/**
 * Valida un texto editable (T-222-01). Devuelve el texto recortado, solo con las
 * propiedades del contrato, o null si la forma, la cantidad de viñetas, algún largo
 * o algún campo vacío no cumplen. Las propiedades extra se ignoran.
 */
export function normalizeAccionableText(input: unknown): AccionableText | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return null;
  }
  const raw = input as { context?: unknown; bullets?: unknown };
  const context = cleanField(raw.context, ACCIONABLE_TEXT_LIMITS.context);
  if (context === null) return null;
  if (
    !Array.isArray(raw.bullets) ||
    raw.bullets.length !== ACCIONABLE_TEXT_LIMITS.bullets
  ) {
    return null;
  }
  const bullets: AccionableText["bullets"] = [];
  for (const item of raw.bullets as unknown[]) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return null;
    }
    const b = item as { lead?: unknown; body?: unknown };
    const lead = cleanField(b.lead, ACCIONABLE_TEXT_LIMITS.lead);
    const body = cleanField(b.body, ACCIONABLE_TEXT_LIMITS.body);
    if (lead === null || body === null) return null;
    bullets.push({ lead, body });
  }
  return { context, bullets };
}

/**
 * Reemplaza TODAS las apariciones de `{gimnasio}` en el contexto y las viñetas por el
 * nombre del gimnasio (D-13, DP-10). Nombre vacío → "el gimnasio". No muta la entrada.
 */
export function resolveGymName(
  text: AccionableText,
  gymName: string,
): AccionableText {
  const name = gymName.trim() === "" ? GYM_NAME_FALLBACK : gymName.trim();
  const put = (s: string): string => s.split(GYM_PLACEHOLDER).join(name);
  return {
    context: put(text.context),
    bullets: text.bullets.map((b) => ({
      lead: put(b.lead),
      body: put(b.body),
    })),
  };
}
