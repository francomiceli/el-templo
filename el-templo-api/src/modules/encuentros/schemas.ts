// Module: encuentros — schemas y tipos del admin (fase 219, plan 04)
//
// Contrato: "Contrato de la API del admin" de 219-EJECUTORES.md. Fastify corre
// Ajv con `removeAdditional`: un campo de respuesta que no está declarado acá se
// pierde al serializar, así que cada respuesta declara TODOS sus campos. Los
// cuerpos llevan `additionalProperties: false` (y `createdBy` no existe: sale
// siempre de `request.user.userId`).

import type { EncuentroMode, WhoCanJoin } from "./rules";

const DATE_PATTERN = "^\\d{4}-\\d{2}-\\d{2}$";
const TIME_PATTERN = "^([01]\\d|2[0-3]):[0-5]\\d$";

// ── Tipos del contrato ──

export interface AdminEncuentroSummary {
  id: number;
  groupId: number;
  groupSize: number;
  title: string;
  date: string;
  startTime: string;
  mode: EncuentroMode;
  status: "activo" | "cancelado";
  capacity: number | null;
  goingCount: number;
  waitlistCount: number;
  placeLabel: string;
  scheduleId: number | null;
}

export interface CreateEncuentroBody {
  title: string;
  description: string;
  whatToBring?: string | null;
  mode: EncuentroMode;
  scheduleId?: number | null;
  capacity?: number | null;
  auraAmount: number;
  whoCanJoin: WhoCanJoin;
  dates: string[];
  startTime: string;
  arrivalTime?: string | null;
  placeBranchId?: number | null;
  placeName?: string | null;
  placeAddress?: string | null;
  scopeBranchIds: number[];
  coverKind: "dibujo" | "foto";
  coverKey?: string | null;
  coverUrl?: string | null;
  notifyOnPublish: boolean;
}

export interface AdminEncuentroDetail extends AdminEncuentroSummary {
  description: string;
  whatToBring: string | null;
  coverKind: "dibujo" | "foto";
  coverKey: string | null;
  coverUrl: string | null;
  arrivalTime: string | null;
  placeBranchId: number | null;
  placeName: string | null;
  placeAddress: string | null;
  scopeBranchIds: number[];
  auraAmount: number;
  whoCanJoin: WhoCanJoin;
  notifyOnPublish: boolean;
  timezone: string;
  groupDates: Array<{
    id: number;
    date: string;
    status: "activo" | "cancelado";
  }>;
  scheduleDayOfWeek: number | null;
}

export interface AdminScheduleOption {
  id: number;
  activityName: string;
  branchId: number;
  branchName: string;
  dayOfWeek: number;
  startTime: string;
  capacity: number;
}

export interface AdminListQuery {
  from: string;
  to: string;
}

export interface AdminIdParams {
  id: number;
}

export interface CoverUploadBody {
  filename: string;
}

// ── Tipos del alumno (plan 05) ──

export interface AttendBody {
  waitlist?: boolean;
}

export interface AttendResult {
  state: "asiste" | "espera";
  waitlistPosition: number | null;
  auraAwarded: number;
  goingCount: number;
  waitlistCount: number;
}

export interface LeaveResult {
  auraRemoved: number;
  goingCount: number;
  waitlistCount: number;
}

// ── Piezas reutilizadas ──

const nullableInt = { type: ["integer", "null"] } as const;
const nullableString = { type: ["string", "null"] } as const;

const summaryProperties = {
  id: { type: "integer" },
  groupId: { type: "integer" },
  groupSize: { type: "integer" },
  title: { type: "string" },
  date: { type: "string" },
  startTime: { type: "string" },
  mode: { type: "string", enum: ["asisto", "reservable"] },
  status: { type: "string", enum: ["activo", "cancelado"] },
  capacity: nullableInt,
  goingCount: { type: "integer" },
  waitlistCount: { type: "integer" },
  placeLabel: { type: "string" },
  scheduleId: nullableInt,
} as const;

const summaryRequired = Object.keys(summaryProperties);

const summarySchema = {
  type: "object",
  properties: summaryProperties,
  required: summaryRequired,
  additionalProperties: false,
} as const;

const detailProperties = {
  ...summaryProperties,
  description: { type: "string" },
  whatToBring: nullableString,
  coverKind: { type: "string", enum: ["dibujo", "foto"] },
  coverKey: nullableString,
  coverUrl: nullableString,
  arrivalTime: nullableString,
  placeBranchId: nullableInt,
  placeName: nullableString,
  placeAddress: nullableString,
  scopeBranchIds: { type: "array", items: { type: "integer" } },
  auraAmount: { type: "integer" },
  whoCanJoin: { type: "string", enum: ["activos", "todos"] },
  notifyOnPublish: { type: "boolean" },
  timezone: { type: "string" },
  groupDates: {
    type: "array",
    items: {
      type: "object",
      properties: {
        id: { type: "integer" },
        date: { type: "string" },
        status: { type: "string", enum: ["activo", "cancelado"] },
      },
      required: ["id", "date", "status"],
      additionalProperties: false,
    },
  },
  // DP-46: 1..6 del horario en un reservable, null en "Asisto".
  scheduleDayOfWeek: nullableInt,
} as const;

/** Respuesta con todos los campos de `AdminEncuentroDetail` (la reusa el PATCH del plan 05). */
export const adminDetailResponseSchema = {
  type: "object",
  properties: detailProperties,
  required: Object.keys(detailProperties),
  additionalProperties: false,
} as const;

const idParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "integer", minimum: 1 } },
  additionalProperties: false,
} as const;

// ── Schemas de ruta ──

export const adminListSchema = {
  querystring: {
    type: "object",
    required: ["from", "to"],
    properties: {
      from: { type: "string", pattern: DATE_PATTERN },
      to: { type: "string", pattern: DATE_PATTERN },
    },
    additionalProperties: false,
  },
  response: {
    200: {
      type: "object",
      properties: { encuentros: { type: "array", items: summarySchema } },
      required: ["encuentros"],
      additionalProperties: false,
    },
  },
};

export const adminScheduleListSchema = {
  response: {
    200: {
      type: "object",
      properties: {
        schedules: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "integer" },
              activityName: { type: "string" },
              branchId: { type: "integer" },
              branchName: { type: "string" },
              dayOfWeek: { type: "integer" },
              startTime: { type: "string" },
              capacity: { type: "integer" },
            },
            required: [
              "id",
              "activityName",
              "branchId",
              "branchName",
              "dayOfWeek",
              "startTime",
              "capacity",
            ],
            additionalProperties: false,
          },
        },
      },
      required: ["schedules"],
      additionalProperties: false,
    },
  },
};

export const adminDetailSchema = {
  params: idParams,
  response: { 200: adminDetailResponseSchema },
};

export const adminCreateSchema = {
  body: {
    type: "object",
    required: [
      "title",
      "description",
      "mode",
      "auraAmount",
      "whoCanJoin",
      "dates",
      "startTime",
      "scopeBranchIds",
      "coverKind",
      "notifyOnPublish",
    ],
    properties: {
      title: { type: "string", maxLength: 80 },
      description: { type: "string", maxLength: 600 },
      whatToBring: { type: ["string", "null"], maxLength: 200 },
      mode: { type: "string", enum: ["asisto", "reservable"] },
      scheduleId: nullableInt,
      capacity: { type: ["integer", "null"], minimum: 1, maximum: 999 },
      auraAmount: { type: "integer", minimum: 0, maximum: 5 },
      whoCanJoin: { type: "string", enum: ["activos", "todos"] },
      dates: {
        type: "array",
        items: { type: "string", pattern: DATE_PATTERN },
        minItems: 1,
        maxItems: 6,
      },
      startTime: { type: "string", pattern: TIME_PATTERN },
      arrivalTime: { type: ["string", "null"], pattern: TIME_PATTERN },
      placeBranchId: nullableInt,
      placeName: { type: ["string", "null"], maxLength: 80 },
      placeAddress: { type: ["string", "null"], maxLength: 120 },
      scopeBranchIds: {
        type: "array",
        items: { type: "integer" },
        minItems: 1,
        maxItems: 100,
      },
      coverKind: { type: "string", enum: ["dibujo", "foto"] },
      coverKey: { type: ["string", "null"], maxLength: 20 },
      coverUrl: { type: ["string", "null"], maxLength: 500 },
      notifyOnPublish: { type: "boolean" },
    },
    additionalProperties: false,
  },
  response: {
    201: {
      type: "object",
      properties: {
        groupId: { type: "integer" },
        encuentroIds: { type: "array", items: { type: "integer" } },
      },
      required: ["groupId", "encuentroIds"],
      additionalProperties: false,
    },
  },
};

export const coverUploadSchema = {
  body: {
    type: "object",
    required: ["filename"],
    properties: {
      filename: {
        type: "string",
        minLength: 1,
        maxLength: 200,
        // `(?i)` no está soportado: se expande a mano cada letra.
        pattern:
          "\\.([jJ][pP][eE]?[gG]|[pP][nN][gG]|[wW][eE][bB][pP]|[aA][vV][iI][fF])$",
      },
    },
    additionalProperties: false,
  },
  response: {
    200: {
      type: "object",
      properties: {
        uploadUrl: { type: "string" },
        publicUrl: { type: "string" },
      },
      required: ["uploadUrl", "publicUrl"],
      additionalProperties: false,
    },
  },
};

// ── Schemas de ruta del alumno ──

/** Pedido de anotarse: el cuerpo es opcional y solo conoce `waitlist`. */
export const memberAttendSchema = {
  params: idParams,
  body: {
    type: "object",
    properties: { waitlist: { type: "boolean" } },
    additionalProperties: false,
  },
  response: {
    200: {
      type: "object",
      properties: {
        state: { type: "string", enum: ["asiste", "espera"] },
        waitlistPosition: nullableInt,
        auraAwarded: { type: "integer" },
        goingCount: { type: "integer" },
        waitlistCount: { type: "integer" },
      },
      required: [
        "state",
        "waitlistPosition",
        "auraAwarded",
        "goingCount",
        "waitlistCount",
      ],
      additionalProperties: false,
    },
  },
};

export const memberLeaveSchema = {
  params: idParams,
  response: {
    200: {
      type: "object",
      properties: {
        auraRemoved: { type: "integer" },
        goingCount: { type: "integer" },
        waitlistCount: { type: "integer" },
      },
      required: ["auraRemoved", "goingCount", "waitlistCount"],
      additionalProperties: false,
    },
  },
};
