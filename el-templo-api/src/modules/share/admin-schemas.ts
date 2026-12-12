// Module: share
//
// JSON Schemas de las rutas de admin de la cuenta de Instagram de cada sede
// (fase 223, plan 04, D-16):
//   GET /api/admin/share/instagram              sedes activas con su cuenta
//   PUT /api/admin/share/instagram/:branchId    guarda o borra la cuenta de una sede
//
// El patrón fino de la cuenta se aplica DESPUÉS del schema, en
// `normalizeInstagramHandle`: acá solo un tope de entrada (31 = 30 de la cuenta
// más la arroba opcional).

export interface UpdateInstagramParams {
  branchId: number;
}

export interface UpdateInstagramBody {
  handle: string | null;
}

const branchInstagramItem = {
  type: "object",
  required: ["branchId", "name", "address", "isVirtual", "instagramHandle"],
  additionalProperties: false,
  properties: {
    branchId: { type: "integer" },
    name: { type: "string" },
    address: { type: ["string", "null"] },
    isVirtual: { type: "boolean" },
    instagramHandle: { type: ["string", "null"] },
  },
} as const;

export const listInstagramSchema = {
  response: {
    200: {
      type: "object",
      required: ["branches"],
      additionalProperties: false,
      properties: {
        branches: { type: "array", items: branchInstagramItem },
      },
    },
  },
} as const;

export const updateInstagramSchema = {
  params: {
    type: "object",
    required: ["branchId"],
    properties: { branchId: { type: "integer", minimum: 1 } },
  },
  body: {
    type: "object",
    required: ["handle"],
    additionalProperties: false,
    properties: {
      handle: { type: ["string", "null"], maxLength: 31 },
    },
  },
  response: {
    200: branchInstagramItem,
  },
} as const;

// Fase 227 (plan 03, D-15): grupo de prueba de compartir.
//   GET /api/admin/share/access   interruptor «abrir a todos» + alumnos de la lista
//   PUT /api/admin/share/access   guarda lo que venga (open y/o userIds)

export interface UpdateShareAccessBody {
  open?: boolean;
  userIds?: number[];
}

const shareAccessViewSchema = {
  type: "object",
  required: ["open", "members"],
  additionalProperties: false,
  properties: {
    open: { type: "boolean" },
    members: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "firstName", "lastName", "dni"],
        additionalProperties: false,
        properties: {
          id: { type: "integer" },
          firstName: { type: ["string", "null"] },
          lastName: { type: ["string", "null"] },
          dni: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

export const getShareAccessSchema = {
  response: { 200: shareAccessViewSchema },
} as const;

export const updateShareAccessSchema = {
  body: {
    type: "object",
    additionalProperties: false,
    minProperties: 1,
    properties: {
      open: { type: "boolean" },
      userIds: {
        type: "array",
        maxItems: 200,
        uniqueItems: true,
        items: { type: "integer", minimum: 1 },
      },
    },
  },
  response: { 200: shareAccessViewSchema },
} as const;
