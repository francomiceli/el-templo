/**
 * Tu camino nuevo (fase 228, plan 07): schemas JSON de las rutas del alumno.
 *
 * Fastify descarta de la respuesta todo campo no declarado: el estado que ve la app tiene que
 * estar entero acá (las 10 claves de `CaminoState`, sin ids). Los cuerpos llevan
 * `additionalProperties: false`: Ajv quita cualquier campo de más (un `userId` o un `tenantId`
 * no llegan al handler). Los valores fuera de rango, de enum o demasiado largos dan 400.
 */
import { CAMINO_EVENT_KINDS } from "../../db/schema/camino-events";
import type { PainPoint } from "../onboarding/types";
import {
  CAMINO_GOALS,
  CAMINO_PAIN_POINTS,
  CAMINO_STEP_COUNT,
  type CaminoGoal,
} from "./rules";

/** Estados posibles de un paso (espejo de `CaminoStepStatus`). */
const STEP_STATUSES = [
  "completado",
  "salteado",
  "disponible",
  "bloqueado",
] as const;

/** Las 10 claves de `CaminoState`, todas requeridas. */
export const CAMINO_STATE_RESPONSE = {
  type: "object",
  required: [
    "eligible",
    "mode",
    "on",
    "card",
    "steps",
    "completedCount",
    "completed",
    "goal",
    "aura",
    "auraAwarded",
  ],
  additionalProperties: false,
  properties: {
    eligible: { type: "boolean" },
    mode: { type: "string", enum: ["nuevo", "viejo"] },
    on: { type: "boolean" },
    card: { type: "string", enum: ["pingpong", "viejo", "none"] },
    steps: {
      type: "array",
      items: {
        type: "object",
        required: ["step", "status"],
        additionalProperties: false,
        properties: {
          step: { type: "integer" },
          status: { type: "string", enum: STEP_STATUSES },
        },
      },
    },
    completedCount: { type: "integer", minimum: 0, maximum: CAMINO_STEP_COUNT },
    completed: { type: "boolean" },
    goal: { type: ["string", "null"], enum: [...CAMINO_GOALS, null] },
    aura: {
      type: "object",
      required: ["firstStep", "complete"],
      additionalProperties: false,
      properties: {
        firstStep: { type: ["integer", "null"] },
        complete: { type: ["integer", "null"] },
      },
    },
    auraAwarded: { type: "integer", minimum: 0 },
  },
} as const;

/** `:step` es un entero de 1 a 7 (0, 8 o "x" dan 400). */
const stepParams = {
  type: "object",
  required: ["step"],
  additionalProperties: false,
  properties: {
    step: { type: "integer", minimum: 1, maximum: CAMINO_STEP_COUNT },
  },
} as const;

/** Cuerpo vacío: acepta ningún campo (si llega alguno, Ajv lo quita). */
const emptyBody = {
  type: "object",
  additionalProperties: false,
  properties: {},
} as const;

/** `GET /state`. */
export const getCaminoStateSchema = {
  response: { 200: CAMINO_STATE_RESPONSE },
} as const;

/**
 * `GET /catalog` (plan 26): rutas y formatos de El método. `displayName` y `description` pueden
 * ser null (la app completa el nombre de HT, NC y QC con `route-labels.ts`).
 */
export const CAMINO_CATALOG_RESPONSE = {
  type: "object",
  required: ["routes", "formats"],
  additionalProperties: false,
  properties: {
    routes: {
      type: "array",
      items: {
        type: "object",
        required: ["code", "displayName", "description"],
        additionalProperties: false,
        properties: {
          code: { type: "string" },
          displayName: { type: ["string", "null"] },
          description: { type: ["string", "null"] },
        },
      },
    },
    formats: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "name", "description"],
        additionalProperties: false,
        properties: {
          id: { type: "integer" },
          name: { type: "string" },
          description: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

export const getCaminoCatalogSchema = {
  response: { 200: CAMINO_CATALOG_RESPONSE },
} as const;

/** `POST /steps/:step/complete`: objetivo (paso 1) y dolor principal (paso 3), opcionales. */
export const postCaminoCompleteSchema = {
  params: stepParams,
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      goal: { type: "string", enum: CAMINO_GOALS },
      painPoint: { type: "string", enum: CAMINO_PAIN_POINTS },
    },
  },
  response: { 200: CAMINO_STATE_RESPONSE },
} as const;

/** `POST /steps/:step/skip`: sin cuerpo útil. */
export const postCaminoSkipSchema = {
  params: stepParams,
  body: emptyBody,
  response: { 200: CAMINO_STATE_RESPONSE },
} as const;

/** `POST /splash/shown`: sin cuerpo útil. */
export const postCaminoSplashShownSchema = {
  body: emptyBody,
  response: { 200: CAMINO_STATE_RESPONSE },
} as const;

/** Un paso o pantalla: entero de 1 a 7. */
const oneToSeven = {
  type: "integer",
  minimum: 1,
  maximum: CAMINO_STEP_COUNT,
} as const;

/** `POST /events`: lote de 1 a 20 eventos por pantalla. Responde 204 sin cuerpo. */
export const postCaminoEventsSchema = {
  body: {
    type: "object",
    required: ["events"],
    additionalProperties: false,
    properties: {
      events: {
        type: "array",
        minItems: 1,
        maxItems: 20,
        items: {
          type: "object",
          required: ["event"],
          additionalProperties: false,
          properties: {
            event: { type: "string", enum: CAMINO_EVENT_KINDS },
            step: oneToSeven,
            screen: oneToSeven,
            choice: { type: "string", maxLength: 60 },
            correct: { type: "boolean" },
            errorCode: {
              type: "string",
              maxLength: 40,
              pattern: "^[a-z0-9_.-]+$",
            },
            appVersion: { type: "string", maxLength: 20 },
            platform: { type: "string", enum: ["ios", "android", "web"] },
          },
        },
      },
    },
  },
  response: { 204: { type: "null" } },
} as const;

export interface CaminoStepParams {
  step: number;
}

export interface CaminoCompleteBody {
  goal?: CaminoGoal;
  painPoint?: PainPoint;
}

export type CaminoEventKind = (typeof CAMINO_EVENT_KINDS)[number];

/** Un evento del lote (espejo del cuerpo de `POST /events`). */
export interface CaminoEventInput {
  event: CaminoEventKind;
  step?: number;
  screen?: number;
  choice?: string;
  correct?: boolean;
  errorCode?: string;
  appVersion?: string;
  platform?: "ios" | "android" | "web";
}

export interface CaminoEventsBody {
  events: CaminoEventInput[];
}
