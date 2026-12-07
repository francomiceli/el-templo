/**
 * Accionables del profe (fase 222): schemas JSON de las rutas de gerencia.
 *
 * Los largos salen de `ACCIONABLE_TEXT_LIMITS` (una sola fuente con `texts.ts`).
 * Fastify descarta de la respuesta todo campo no declarado: lo que la ruta devuelve
 * tiene que estar acá.
 */
import { ACCIONABLE_TEXT_LIMITS, REST_TITLE_MAX_LENGTH } from "./texts";
import { ACCIONABLE_GROUP_KEYS } from "./types";

const bulletJsonSchema = {
  type: "object",
  required: ["lead", "body"],
  additionalProperties: false,
  properties: {
    lead: {
      type: "string",
      minLength: 1,
      maxLength: ACCIONABLE_TEXT_LIMITS.lead,
    },
    body: {
      type: "string",
      minLength: 1,
      maxLength: ACCIONABLE_TEXT_LIMITS.body,
    },
  },
} as const;

/** Cuerpo del PUT: contexto + exactamente 3 viñetas. */
export const accionableTextJsonSchema = {
  type: "object",
  required: ["context", "bullets"],
  additionalProperties: false,
  properties: {
    context: {
      type: "string",
      minLength: 1,
      maxLength: ACCIONABLE_TEXT_LIMITS.context,
    },
    bullets: {
      type: "array",
      minItems: ACCIONABLE_TEXT_LIMITS.bullets,
      maxItems: ACCIONABLE_TEXT_LIMITS.bullets,
      items: bulletJsonSchema,
    },
  },
} as const;

/** Un ítem de la pantalla de gerencia (respuesta). */
export const accionableTextItemJsonSchema = {
  type: "object",
  required: ["key", "title", "text", "defaultText", "isCustom"],
  properties: {
    key: { type: "string", enum: [...ACCIONABLE_GROUP_KEYS] },
    title: { type: "string" },
    text: accionableTextJsonSchema,
    defaultText: accionableTextJsonSchema,
    isCustom: { type: "boolean" },
  },
} as const;

/** `:groupKey` fuera de las 5 claves → 400. */
export const groupKeyParamsSchema = {
  type: "object",
  required: ["groupKey"],
  properties: {
    groupKey: { type: "string", enum: [...ACCIONABLE_GROUP_KEYS] },
  },
} as const;

/** El título del bloque de alumnos sin grupo (respuesta). */
export const accionableRestTitleItemJsonSchema = {
  type: "object",
  required: ["text", "defaultText", "isCustom"],
  properties: {
    text: { type: "string" },
    defaultText: { type: "string" },
    isCustom: { type: "boolean" },
  },
} as const;

export const getAccionableTextsSchema = {
  response: {
    200: {
      type: "object",
      required: ["groups", "restTitle"],
      properties: {
        groups: { type: "array", items: accionableTextItemJsonSchema },
        restTitle: accionableRestTitleItemJsonSchema,
      },
    },
  },
} as const;

/** Cuerpo del PUT /rest-title. Los espacios se recortan en `normalizeRestTitle`. */
export const putRestTitleSchema = {
  body: {
    type: "object",
    required: ["title"],
    additionalProperties: false,
    properties: {
      title: { type: "string", minLength: 1, maxLength: REST_TITLE_MAX_LENGTH },
    },
  },
  response: { 200: accionableRestTitleItemJsonSchema },
} as const;

export const deleteRestTitleSchema = {
  response: { 200: accionableRestTitleItemJsonSchema },
} as const;

export const putAccionableTextSchema = {
  params: groupKeyParamsSchema,
  body: accionableTextJsonSchema,
  response: { 200: accionableTextItemJsonSchema },
} as const;

export const deleteAccionableTextSchema = {
  params: groupKeyParamsSchema,
  response: { 200: accionableTextItemJsonSchema },
} as const;

/**
 * Cuerpo del PUT /preference (D-18, DP-13): solo `hideBullets`. La identidad sale del
 * token, nunca del cuerpo. Un campo de más no da 400: Fastify lo descarta.
 */
export const putAccionablesPreferenceSchema = {
  body: {
    type: "object",
    required: ["hideBullets"],
    additionalProperties: false,
    properties: { hideBullets: { type: "boolean" } },
  },
  response: {
    200: {
      type: "object",
      required: ["hideBullets"],
      properties: { hideBullets: { type: "boolean" } },
    },
  },
} as const;

/**
 * Vista de accionables de una clase (fase 222, DP-1): se declara como `accionables` en la
 * respuesta de las dos rutas del diálogo (asistencia y detalle). Sin declararlo, Fastify lo
 * descarta. Los grupos vacíos no se mandan.
 */
export const accionablesViewSchema = {
  type: "object",
  required: ["groups", "restTitle"],
  properties: {
    restTitle: { type: "string" },
    groups: {
      type: "array",
      items: {
        type: "object",
        required: ["key", "title", "context", "bullets", "members"],
        properties: {
          key: { type: "string", enum: [...ACCIONABLE_GROUP_KEYS] },
          title: { type: "string" },
          context: { type: "string" },
          bullets: {
            type: "array",
            items: {
              type: "object",
              required: ["lead", "body"],
              properties: {
                lead: { type: "string" },
                body: { type: "string" },
              },
            },
          },
          members: {
            type: "array",
            items: {
              type: "object",
              required: ["memberId", "detail"],
              properties: {
                memberId: { type: "integer" },
                detail: { type: ["string", "null"] },
              },
            },
          },
        },
      },
    },
  },
} as const;
