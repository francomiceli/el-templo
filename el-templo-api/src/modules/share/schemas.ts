// deploy: el push de la fase 229 (a297cb4d5) murió en CI por dos tests unitarios, este fuerza el build de la API (2026-12-21)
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
import {
  SHARE_EVENTS,
  SHARE_MEDIA,
  type ShareEventName,
  type ShareMedia,
} from "./service";
import { EXERCISE_LINE_SCHEMA } from "./year-exercise-lines";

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
    // Todas: el alumno ya compartió esta tarjeta (la pone la ruta, no los hechos).
    shared: { type: "boolean" },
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
    lines: { type: "array", items: EXERCISE_LINE_SCHEMA },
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

/**
 * Un período de la tarjeta de Ágora (fase 227, D-09): los seis campos son requeridos y el objeto
 * es cerrado. Todo campo que devuelva `loadSharePeriodView` tiene que declararse acá o Fastify lo
 * descarta en silencio.
 */
export const sharePeriodItemSchema = {
  type: ["object", "null"],
  required: ["ref", "start", "end", "sessions", "exercises", "shared"],
  additionalProperties: false,
  properties: {
    ref: { type: "integer" },
    start: { type: "string" },
    end: { type: "string" },
    sessions: { type: "integer" },
    // 2026-12-18: la tira de días de «Mi semana». No va en `required`: es un agregado.
    days: { type: "array", items: { type: "string" } },
    exercises: { type: "array", maxItems: 4, items: EXERCISE_LINE_SCHEMA },
    shared: { type: "boolean" },
  },
} as const;

/**
 * Respuesta de `GET /period`: `{ eligible: false }` o `{ eligible: true, today, auraPerShare,
 * week, month }` con `week` y `month` `null` cuando no llegan al mínimo (D-04, D-11).
 */
export const sharePeriodResponseSchema = {
  type: "object",
  required: ["eligible"],
  additionalProperties: false,
  properties: {
    eligible: { type: "boolean" },
    today: { type: "string" },
    auraPerShare: { type: ["integer", "null"] },
    week: sharePeriodItemSchema,
    month: sharePeriodItemSchema,
  },
} as const;

/** `GET /period`: sin parámetros, el alumno y el gimnasio salen del token. */
export const getSharePeriodSchema = {
  response: { 200: sharePeriodResponseSchema },
} as const;

/**
 * Una medallita de escalones (antigüedad, sesiones, especiales). Solo hechos: nada de textos ni de
 * quién es el alumno. `months` va en la antigüedad y `count` en sesiones y especiales.
 */
const stepMedalProperties = {
  step: { type: ["integer", "null"] },
  nextStep: { type: ["integer", "null"] },
  missing: { type: ["integer", "null"] },
  shareRef: { type: ["integer", "null"] },
  shared: { type: "boolean" },
  isNew: { type: "boolean" },
} as const;

const stepMedalRequired = [
  "step",
  "nextStep",
  "missing",
  "shareRef",
  "shared",
  "isNew",
] as const;

/** Un podio cerrado del alumno: su `ref` es solo un identificador de la hazaña. */
export const shareAchievementPodiumSchema = {
  type: "object",
  required: ["ref", "kind", "start", "end", "place", "shared", "isNew"],
  additionalProperties: false,
  properties: {
    ref: { type: "integer" },
    kind: { type: "string", enum: ["week", "month"] },
    start: { type: "string" },
    end: { type: "string" },
    place: { type: "integer" },
    shared: { type: "boolean" },
    isNew: { type: "boolean" },
  },
} as const;

/**
 * Respuesta de `GET /achievements`: `{ eligible: false }` o las cuatro medallitas. Cada campo
 * tiene que declararse acá o Fastify lo descarta en silencio. Sin `userId`, nombre ni sede.
 */
export const shareAchievementsResponseSchema = {
  type: "object",
  required: ["eligible"],
  additionalProperties: false,
  properties: {
    eligible: { type: "boolean" },
    canShare: { type: "boolean" },
    podiumsEnabled: { type: "boolean" },
    auraPerShare: { type: ["integer", "null"] },
    today: { type: "string" },
    medals: {
      type: "object",
      required: ["tenure", "sessions", "specials", "podium"],
      additionalProperties: false,
      properties: {
        tenure: {
          type: "object",
          required: ["months", ...stepMedalRequired],
          additionalProperties: false,
          properties: { months: { type: "integer" }, ...stepMedalProperties },
        },
        sessions: {
          type: "object",
          required: ["count", ...stepMedalRequired],
          additionalProperties: false,
          properties: { count: { type: "integer" }, ...stepMedalProperties },
        },
        specials: {
          type: "object",
          required: ["count", ...stepMedalRequired],
          additionalProperties: false,
          properties: { count: { type: "integer" }, ...stepMedalProperties },
        },
        podium: {
          type: "object",
          required: ["count", "recent"],
          additionalProperties: false,
          properties: {
            count: { type: "integer" },
            recent: { type: "array", items: shareAchievementPodiumSchema },
          },
        },
      },
    },
  },
} as const;

/** `GET /achievements`: sin parámetros, el alumno y el gimnasio salen del token. */
export const getShareAchievementsSchema = {
  response: { 200: shareAchievementsResponseSchema },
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
      // Con qué salió la pieza (solo una etiqueta, la imagen no viaja).
      media: { type: "string", enum: [...SHARE_MEDIA] },
      background: {
        type: "string",
        maxLength: 20,
        pattern: "^[a-z0-9_-]+$",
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
  media?: ShareMedia;
  background?: string;
}
