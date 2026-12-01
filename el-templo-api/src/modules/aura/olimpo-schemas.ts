// Module: aura
//
// JSON Schemas de `GET /api/members/aura/olimpo` (fase 221, COM-01 a COM-05).
//
// Query: solo claves cerradas (tabla, sede, semana). Ningún id de usuario entra.
// Respuesta: cada nivel declara TODOS sus campos con `additionalProperties: false`
// (fast-json-stringify descarta lo que no está declarado, y el schema estricto
// garantiza que nada más salga del servidor).
import { OLIMPO_TABLE_KEYS } from "./olimpo-tables";
import { OLIMPO_WEEK_KEYS, type OlimpoWeekKey } from "./olimpo-week";

export interface OlimpoQuery {
  tabla?: string;
  sede?: string;
  semana?: OlimpoWeekKey;
}

/**
 * Misma función que `strictObject` de `encuentros/schemas.ts` (ahí no está
 * exportada y ese archivo no se toca en esta fase): todo requerido, sin
 * propiedades de más. `nullable` admite `null` en lugar del objeto.
 */
const strictObject = (
  properties: Record<string, unknown>,
  nullable = false,
) => ({
  type: nullable ? ["object", "null"] : "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const weekEnum = { type: "string", enum: [...OLIMPO_WEEK_KEYS] };

const olimpoQuerySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    tabla: { type: "string", enum: [...OLIMPO_TABLE_KEYS] },
    sede: { type: "string", pattern: "^(todas|[1-9][0-9]{0,9})$" },
    semana: weekEnum,
  },
} as const;

const rowSchema = strictObject({
  rank: { type: "integer" },
  shared: { type: "boolean" },
  repeat: { type: "boolean" },
  firstName: { type: "string" },
  lastInitial: { type: ["string", "null"] },
  photoUrl: { type: ["string", "null"] },
  aura: { type: "integer" },
  isMe: { type: "boolean" },
});

const cutSchema = strictObject(
  {
    more: { type: "integer" },
    aura: { type: "integer" },
  },
  true,
);

const meSchema = strictObject(
  {
    kind: { type: "string", enum: ["puesto", "sin_aura", "otra_sede"] },
    rank: { type: ["integer", "null"] },
    aura: { type: "integer" },
    tiedWith: { type: "integer" },
    branchName: { type: ["string", "null"] },
  },
  true,
);

const boardSchema = strictObject(
  {
    rows: { type: "array", items: rowSchema },
    cut: cutSchema,
    me: meSchema,
  },
  true,
);

const olimpoResponseSchema = strictObject({
  access: strictObject({
    canSee: { type: "boolean" },
    reason: { type: "string", enum: ["ok", "sin_plan", "menor", "oculto"] },
  }),
  tables: {
    type: "array",
    items: strictObject({
      key: { type: "string" },
      name: { type: "string" },
      blurb: { type: "string" },
      rule: { type: "string" },
    }),
  },
  scopes: {
    type: "array",
    items: strictObject({
      key: { type: "string" },
      name: { type: "string" },
      mine: { type: "boolean" },
    }),
  },
  weeks: {
    type: "array",
    items: strictObject({
      key: weekEnum,
      monday: { type: "string" },
    }),
  },
  selected: strictObject(
    {
      table: { type: "string" },
      scope: { type: "string" },
      week: weekEnum,
    },
    true,
  ),
  board: boardSchema,
});

export const olimpoSchema = {
  querystring: olimpoQuerySchema,
  response: { 200: olimpoResponseSchema },
};
