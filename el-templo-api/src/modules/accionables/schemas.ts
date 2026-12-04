/**
 * Accionables del profe (fase 222): schemas JSON de las rutas de gerencia.
 *
 * Los largos salen de `ACCIONABLE_TEXT_LIMITS` (una sola fuente con `texts.ts`).
 * Fastify descarta de la respuesta todo campo no declarado: lo que la ruta devuelve
 * tiene que estar acá.
 */
import { ACCIONABLE_TEXT_LIMITS } from "./texts";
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

export const getAccionableTextsSchema = {
  response: {
    200: {
      type: "object",
      required: ["groups"],
      properties: {
        groups: { type: "array", items: accionableTextItemJsonSchema },
      },
    },
  },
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
