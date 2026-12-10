/**
 * La función de compartir (fase 223, plan 06): schemas JSON de las rutas del alumno.
 *
 * Fastify descarta de la respuesta todo campo no declarado: el contexto que ve la
 * app tiene que estar entero acá (las seis claves). Ninguna entrada acepta un id
 * de persona ni un monto de Aura: con `additionalProperties: false` Ajv quita
 * cualquier otro campo del cuerpo y de la query. El canal (`target`) es opcional y
 * solo admite caracteres de un identificador de app.
 */
import { PIECE_KINDS, type PieceKind } from "./types";
import { SHARE_EVENTS, type ShareEventName } from "./service";

const PIECE_REF_MAX = 99999999;

const kindProperty = { type: "string", enum: [...PIECE_KINDS] } as const;
const refProperty = {
  type: "integer",
  minimum: 0,
  maximum: PIECE_REF_MAX,
} as const;

/** Las seis claves del contexto, todas requeridas. */
export const shareContextResponseSchema = {
  type: "object",
  required: [
    "eligible",
    "code",
    "shareUrl",
    "instagramHandle",
    "accessesPerInvitation",
    "auraOffer",
  ],
  additionalProperties: false,
  properties: {
    eligible: { type: "boolean" },
    code: { type: ["string", "null"] },
    shareUrl: { type: ["string", "null"] },
    instagramHandle: { type: ["string", "null"] },
    accessesPerInvitation: { type: ["integer", "null"] },
    auraOffer: { type: ["integer", "null"] },
  },
} as const;

/**
 * Una tarjeta del resumen del año. Las seis tarjetas comparten un solo objeto con todas las
 * propiedades opcionales (una unión `oneOf` serializa mal en Fastify): cada tarjeta trae solo las
 * suyas y `additionalProperties: false` quita cualquier otra. Todo campo nuevo de una tarjeta
 * tiene que declararse acá o se pierde en silencio.
 */
export const shareYearCardSchema = {
  type: "object",
  required: ["n", "ref"],
  additionalProperties: false,
  properties: {
    n: { type: "integer" },
    ref: { type: "integer" },
    // 1 y 6
    sessions: { type: "integer" },
    weeks: { type: "integer" },
    // 1
    recordWeek: { type: ["integer", "null"] },
    // 2 y 6
    hour: { type: ["string", "null"] },
    // 2
    band: { type: ["string", "null"] },
    atHeroCount: { type: "integer" },
    weekday: { type: ["integer", "null"] },
    earlyLate: {
      type: ["object", "null"],
      additionalProperties: false,
      properties: {
        kind: { type: "string", enum: ["early", "late"] },
        count: { type: "integer" },
      },
    },
    // 3: porcentaje de la sede principal y del gimnasio (D-30)
    branch: {
      type: ["object", "null"],
      additionalProperties: false,
      properties: {
        percent: { type: "integer" },
        name: { type: "string" },
      },
    },
    all: { type: ["integer", "null"] },
    // 4: líneas «+ de N» de ejercicios (D-31, D-33)
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["family", "unit", "atLeast"],
        properties: {
          family: {
            type: "string",
            enum: ["pullUps", "vertical", "plank", "squats"],
          },
          unit: { type: "string", enum: ["reps", "minutes"] },
          atLeast: { type: "integer" },
        },
      },
    },
    // 5 y 6
    aura: { type: ["integer", "null"] },
    activities: { type: ["integer", "null"] },
    checkIns: { type: ["integer", "null"] },
    auraGiven: { type: ["integer", "null"] },
    auraReceived: { type: ["integer", "null"] },
  },
} as const;

/** Respuesta de `GET /year`: `{ eligible: false }` o `{ eligible: true, ...hechos }`. */
export const shareYearResponseSchema = {
  type: "object",
  required: ["eligible"],
  additionalProperties: false,
  properties: {
    eligible: { type: "boolean" },
    year: { type: "integer" },
    sessions: { type: "integer" },
    reachedFloor: { type: "boolean" },
    entry: { type: "string", enum: ["presentation", "welcome"] },
    tenure: {
      type: ["object", "null"],
      additionalProperties: false,
      properties: {
        months: { type: "integer" },
        weeks: { type: "integer" },
      },
    },
    cards: { type: "array", items: shareYearCardSchema },
  },
} as const;

/** `GET /year`: sin parámetros, el alumno sale del token. */
export const getShareYearSchema = {
  response: { 200: shareYearResponseSchema },
} as const;

/** `GET /context`: `kind` y `ref` juntos o ninguno (lo comprueba la ruta). */
export const getShareContextSchema = {
  querystring: {
    type: "object",
    additionalProperties: false,
    properties: { kind: kindProperty, ref: refProperty },
  },
  response: { 200: shareContextResponseSchema },
} as const;

/** `POST /events`. */
export const postShareEventSchema = {
  body: {
    type: "object",
    required: ["kind", "ref", "event"],
    additionalProperties: false,
    properties: {
      kind: kindProperty,
      ref: refProperty,
      event: { type: "string", enum: [...SHARE_EVENTS] },
      target: {
        type: "string",
        maxLength: 100,
        pattern: "^[A-Za-z0-9._:-]+$",
      },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["auraAwarded"],
      additionalProperties: false,
      properties: { auraAwarded: { type: "integer" } },
    },
  },
} as const;

export interface ShareContextQuery {
  kind?: PieceKind;
  ref?: number;
}

export interface ShareEventBody {
  kind: PieceKind;
  ref: number;
  event: ShareEventName;
  target?: string;
}
