// Module: encuentros — schemas y tipos del admin (fase 219, plan 04)
//
// Contrato: "Contrato de la API del admin" de 219-EJECUTORES.md. Fastify corre
// Ajv con `removeAdditional`: un campo de respuesta que no está declarado acá se
// pierde al serializar, así que cada respuesta declara TODOS sus campos. Los
// cuerpos llevan `additionalProperties: false` (y `createdBy` no existe: sale
// siempre de `request.user.userId`).

import {
  PUSH_BODY_MAX,
  PUSH_TITLE_MAX,
  type ChangedField,
  type EncuentroMode,
  type WhoCanJoin,
} from "./rules";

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
  /** Enlace externo (por ejemplo comprar entradas): solo https, hasta 500. */
  linkUrl?: string | null;
  /** Texto del botón del enlace, hasta 40. Vacío: la app muestra "Comprar entradas". */
  linkLabel?: string | null;
  /** Botón del enlace destacado (oscuro). Por defecto false: el botón claro. */
  linkPremium?: boolean;
  /**
   * El botón del enlace ocupa el lugar de "Voy": al tocarlo abre el enlace y anota
   * (suma el Aura). Solo aplica con enlace y texto cargados. Por defecto false.
   */
  linkReplacesGoing?: boolean;
  /** Texto del botón de anotarse, hasta 40. Vacío: la app muestra "Quiero ir". */
  goingLabel?: string | null;
  /** Solo sin cupo: false oculta el número a los alumnos. Con cupo se guarda true. */
  showGoingCount?: boolean;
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
  /** Fase 221 (D-22): lo manda un panel viejo y se ignora. */
  scopeBranchIds?: number[];
  /** Fase 221 (DP-11): país del encuentro cuando el lugar no es una sede. */
  country?: "AR" | "ES";
  coverKind: "dibujo" | "foto";
  coverKey?: string | null;
  coverUrl?: string | null;
  notifyOnPublish: boolean;
  /**
   * Textos propios de los avisos (mig 0374). `null` o vacío = texto automático.
   * Título y cuerpo se pisan por separado.
   */
  publishPushTitle?: string | null;
  publishPushBody?: string | null;
  lastCallPushTitle?: string | null;
  lastCallPushBody?: string | null;
  reminderPushTitle?: string | null;
  reminderPushBody?: string | null;
  /** Mig 0380: cambio, cancelación y "conseguiste lugar". */
  changePushTitle?: string | null;
  changePushBody?: string | null;
  cancelPushTitle?: string | null;
  cancelPushBody?: string | null;
  promotedPushTitle?: string | null;
  promotedPushBody?: string | null;
  /** Borrador desde el que se publica: se borra en la misma transacción del alta. */
  draftId?: number;
}

/** Lo único que se edita de UNA fecha (DP-36): modo, horario, Aura y "quién puede anotarse" quedan fijos. */
export type UpdateEncuentroBody = Partial<
  Pick<
    CreateEncuentroBody,
    | "title"
    | "description"
    | "whatToBring"
    | "linkUrl"
    | "linkLabel"
    | "linkPremium"
    | "linkReplacesGoing"
    | "goingLabel"
    | "showGoingCount"
    | "startTime"
    | "arrivalTime"
    | "placeBranchId"
    | "placeName"
    | "placeAddress"
    | "capacity"
    | "scopeBranchIds"
    | "coverKind"
    | "coverKey"
    | "coverUrl"
    | "lastCallPushTitle"
    | "lastCallPushBody"
    | "reminderPushTitle"
    | "reminderPushBody"
    | "changePushTitle"
    | "changePushBody"
    | "cancelPushTitle"
    | "cancelPushBody"
    | "promotedPushTitle"
    | "promotedPushBody"
  >
> & { date?: string };

export interface AdminCancelResult {
  id: number;
  status: "cancelado";
  notified: number;
}

export interface AdminAddDatesBody {
  dates: string[];
}

export interface AdminAttendeesView {
  going: Array<{
    userId: number;
    firstName: string;
    lastName: string;
    branchName: string;
    signedAt: string;
    hidden: boolean;
  }>;
  waitlist: Array<{
    userId: number;
    firstName: string;
    lastName: string;
    branchName: string;
    position: number;
  }>;
}

export interface AdminEncuentroDetail extends AdminEncuentroSummary {
  description: string;
  whatToBring: string | null;
  linkUrl: string | null;
  linkLabel: string | null;
  linkPremium: boolean;
  linkReplacesGoing: boolean;
  goingLabel: string | null;
  showGoingCount: boolean;
  coverKind: "dibujo" | "foto";
  coverKey: string | null;
  coverUrl: string | null;
  arrivalTime: string | null;
  placeBranchId: number | null;
  placeName: string | null;
  placeAddress: string | null;
  scopeBranchIds: number[];
  /** Fase 221 (D-22): país del encuentro. */
  country: string;
  auraAmount: number;
  whoCanJoin: WhoCanJoin;
  notifyOnPublish: boolean;
  /** Textos propios de los avisos del grupo; `null` = texto automático. */
  publishPushTitle: string | null;
  publishPushBody: string | null;
  lastCallPushTitle: string | null;
  lastCallPushBody: string | null;
  reminderPushTitle: string | null;
  reminderPushBody: string | null;
  changePushTitle: string | null;
  changePushBody: string | null;
  cancelPushTitle: string | null;
  cancelPushBody: string | null;
  promotedPushTitle: string | null;
  promotedPushBody: string | null;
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

// ── Borradores del asistente (mig 0374) ──

export interface DraftBody {
  form: Record<string, unknown>;
}

export interface DraftListItem {
  id: number;
  title: string | null;
  updatedAt: string;
  updatedByName: string | null;
}

export interface DraftDetail {
  id: number;
  title: string | null;
  form: Record<string, unknown>;
  updatedAt: string;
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

// ── Tipos del alumno: lecturas (plan 06) ──

export type ListReason = "ok" | "sin_plan" | "oculto";

export interface MemberEncuentroFace {
  firstName: string;
  lastInitial: string | null;
  photoUrl: string | null;
  photoId: number | null;
  isMe: boolean;
}

export interface MemberEncuentro {
  id: number;
  groupId: number;
  groupSize: number;
  title: string;
  description: string;
  whatToBring: string | null;
  linkUrl: string | null;
  linkLabel: string | null;
  /** true: el botón del enlace se dibuja oscuro ("destacado"). */
  linkPremium: boolean;
  /** true: el botón del enlace va en el lugar de "Voy" y anota al tocarlo. */
  linkReplacesGoing: boolean;
  /** Texto del botón de anotarse. null: la app muestra "Quiero ir". */
  goingLabel: string | null;
  /** false: el alumno ve las caras y "en lista" sin el número. Con cupo siempre true. */
  showGoingCount: boolean;
  cover: { kind: "dibujo" | "foto"; key: string | null; url: string | null };
  date: string;
  startTime: string;
  arrivalTime: string | null;
  timezone: string;
  place: {
    branchId: number | null;
    name: string;
    address: string | null;
    previousName: string | null;
  };
  mode: EncuentroMode;
  scheduleId: number | null;
  auraAmount: number;
  whoCanJoin: WhoCanJoin;
  capacity: number | null;
  goingCount: number;
  waitlistCount: number;
  status: "activo" | "cancelado";
  started: boolean;
  change: { fields: ChangedField[]; at: string } | null;
  viewer: {
    state: "none" | "asiste" | "espera" | "reservado";
    waitlistPosition: number | null;
    eligible: boolean;
    auraEarned: number;
    visible: boolean;
    canSeeList: boolean;
    listReason: ListReason;
  };
  faces: MemberEncuentroFace[];
  listAvailable: boolean;
  otherDates: Array<{
    id: number;
    date: string;
    startTime: string;
    status: "activo" | "cancelado";
    viewerState: "none" | "asiste" | "espera";
    full: boolean;
  }>;
}

export interface EncuentroAttendeesView {
  total: number;
  canSeeList: boolean;
  reason: ListReason;
  attendees: Array<{
    firstName: string;
    lastInitial: string | null;
    photoUrl: string | null;
    photoId: number | null;
    aura: number | null;
    isMe: boolean;
  }>;
  hiddenCount: number;
  viewer: { visible: boolean; noticeSeen: boolean };
  capacity: number | null;
  waitlistCount: number;
  title: string;
  date: string;
}

// ── Piezas reutilizadas ──

const nullableInt = { type: ["integer", "null"] } as const;
const nullableString = { type: ["string", "null"] } as const;

const pushTitleProperty = {
  type: ["string", "null"],
  maxLength: PUSH_TITLE_MAX,
} as const;
const pushBodyProperty = {
  type: ["string", "null"],
  maxLength: PUSH_BODY_MAX,
} as const;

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
  linkUrl: nullableString,
  linkLabel: nullableString,
  linkPremium: { type: "boolean" },
  linkReplacesGoing: { type: "boolean" },
  goingLabel: nullableString,
  showGoingCount: { type: "boolean" },
  coverKind: { type: "string", enum: ["dibujo", "foto"] },
  coverKey: nullableString,
  coverUrl: nullableString,
  arrivalTime: nullableString,
  placeBranchId: nullableInt,
  placeName: nullableString,
  placeAddress: nullableString,
  scopeBranchIds: { type: "array", items: { type: "integer" } },
  country: { type: "string" },
  auraAmount: { type: "integer" },
  whoCanJoin: { type: "string", enum: ["activos", "todos"] },
  notifyOnPublish: { type: "boolean" },
  publishPushTitle: nullableString,
  publishPushBody: nullableString,
  lastCallPushTitle: nullableString,
  lastCallPushBody: nullableString,
  reminderPushTitle: nullableString,
  reminderPushBody: nullableString,
  changePushTitle: nullableString,
  changePushBody: nullableString,
  cancelPushTitle: nullableString,
  cancelPushBody: nullableString,
  promotedPushTitle: nullableString,
  promotedPushBody: nullableString,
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
      "coverKind",
      "notifyOnPublish",
    ],
    properties: {
      title: { type: "string", maxLength: 80 },
      description: { type: "string", maxLength: 600 },
      whatToBring: { type: ["string", "null"], maxLength: 200 },
      linkUrl: { type: ["string", "null"], maxLength: 500 },
      linkLabel: { type: ["string", "null"], maxLength: 40 },
      linkPremium: { type: "boolean" },
      linkReplacesGoing: { type: "boolean" },
      goingLabel: { type: ["string", "null"], maxLength: 40 },
      showGoingCount: { type: "boolean" },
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
      // 221 D-22: se acepta de un panel viejo y se ignora.
      scopeBranchIds: {
        type: "array",
        items: { type: "integer" },
        maxItems: 100,
      },
      country: { type: "string", enum: ["AR", "ES"] },
      coverKind: { type: "string", enum: ["dibujo", "foto"] },
      coverKey: { type: ["string", "null"], maxLength: 20 },
      coverUrl: { type: ["string", "null"], maxLength: 500 },
      notifyOnPublish: { type: "boolean" },
      publishPushTitle: pushTitleProperty,
      publishPushBody: pushBodyProperty,
      lastCallPushTitle: pushTitleProperty,
      lastCallPushBody: pushBodyProperty,
      reminderPushTitle: pushTitleProperty,
      reminderPushBody: pushBodyProperty,
      changePushTitle: pushTitleProperty,
      changePushBody: pushBodyProperty,
      cancelPushTitle: pushTitleProperty,
      cancelPushBody: pushBodyProperty,
      promotedPushTitle: pushTitleProperty,
      promotedPushBody: pushBodyProperty,
      draftId: { type: "integer", minimum: 1 },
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

export const adminUpdateSchema = {
  params: idParams,
  body: {
    type: "object",
    properties: {
      title: { type: "string", maxLength: 80 },
      description: { type: "string", maxLength: 600 },
      whatToBring: { type: ["string", "null"], maxLength: 200 },
      linkUrl: { type: ["string", "null"], maxLength: 500 },
      linkLabel: { type: ["string", "null"], maxLength: 40 },
      linkPremium: { type: "boolean" },
      linkReplacesGoing: { type: "boolean" },
      goingLabel: { type: ["string", "null"], maxLength: 40 },
      showGoingCount: { type: "boolean" },
      date: { type: "string", pattern: DATE_PATTERN },
      startTime: { type: "string", pattern: TIME_PATTERN },
      arrivalTime: { type: ["string", "null"], pattern: TIME_PATTERN },
      placeBranchId: nullableInt,
      placeName: { type: ["string", "null"], maxLength: 80 },
      placeAddress: { type: ["string", "null"], maxLength: 120 },
      capacity: { type: ["integer", "null"], minimum: 1, maximum: 999 },
      // 221 D-22: se acepta de un panel viejo y se ignora.
      scopeBranchIds: {
        type: "array",
        items: { type: "integer" },
        maxItems: 100,
      },
      coverKind: { type: "string", enum: ["dibujo", "foto"] },
      coverKey: { type: ["string", "null"], maxLength: 20 },
      coverUrl: { type: ["string", "null"], maxLength: 500 },
      // Solo los textos de los avisos que todavía pueden salir: el aviso de
      // publicación ya salió y Ajv rechaza sus campos (400).
      lastCallPushTitle: pushTitleProperty,
      lastCallPushBody: pushBodyProperty,
      reminderPushTitle: pushTitleProperty,
      reminderPushBody: pushBodyProperty,
      changePushTitle: pushTitleProperty,
      changePushBody: pushBodyProperty,
      cancelPushTitle: pushTitleProperty,
      cancelPushBody: pushBodyProperty,
      promotedPushTitle: pushTitleProperty,
      promotedPushBody: pushBodyProperty,
    },
    // Modo, horario, Aura y "quién puede anotarse" no se editan (DP-36): Ajv los descarta.
    additionalProperties: false,
    minProperties: 1,
  },
  response: { 200: adminDetailResponseSchema },
};

export const adminCancelSchema = {
  params: idParams,
  response: {
    200: {
      type: "object",
      properties: {
        id: { type: "integer" },
        status: { type: "string", enum: ["cancelado"] },
        notified: { type: "integer" },
      },
      required: ["id", "status", "notified"],
      additionalProperties: false,
    },
  },
};

export const adminAddDatesSchema = {
  params: idParams,
  body: {
    type: "object",
    required: ["dates"],
    properties: {
      dates: {
        type: "array",
        items: { type: "string", pattern: DATE_PATTERN },
        minItems: 1,
        maxItems: 5,
      },
    },
    additionalProperties: false,
  },
  response: {
    201: {
      type: "object",
      properties: {
        encuentroIds: { type: "array", items: { type: "integer" } },
      },
      required: ["encuentroIds"],
      additionalProperties: false,
    },
  },
};

export const adminAttendeesSchema = {
  params: idParams,
  response: {
    200: {
      type: "object",
      properties: {
        going: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              firstName: { type: "string" },
              lastName: { type: "string" },
              branchName: { type: "string" },
              signedAt: { type: "string" },
              hidden: { type: "boolean" },
            },
            required: [
              "userId",
              "firstName",
              "lastName",
              "branchName",
              "signedAt",
              "hidden",
            ],
            additionalProperties: false,
          },
        },
        waitlist: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              firstName: { type: "string" },
              lastName: { type: "string" },
              branchName: { type: "string" },
              position: { type: "integer" },
            },
            required: [
              "userId",
              "firstName",
              "lastName",
              "branchName",
              "position",
            ],
            additionalProperties: false,
          },
        },
      },
      required: ["going", "waitlist"],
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

// ── Schemas de ruta del alumno: lecturas (plan 06) ──
//
// Cada nivel de la respuesta declara TODOS sus campos con `additionalProperties:
// false` (T-219-26): nada que no esté acá sale del servidor.

const strictObject = (
  properties: Record<string, unknown>,
  nullable = false,
) => ({
  type: nullable ? ["object", "null"] : "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const faceProperties = {
  firstName: { type: "string" },
  lastInitial: nullableString,
  photoUrl: nullableString,
  photoId: nullableInt,
  isMe: { type: "boolean" },
} as const;

const memberEncuentroProperties = {
  id: { type: "integer" },
  groupId: { type: "integer" },
  groupSize: { type: "integer" },
  title: { type: "string" },
  description: { type: "string" },
  whatToBring: nullableString,
  linkUrl: nullableString,
  linkLabel: nullableString,
  linkPremium: { type: "boolean" },
  linkReplacesGoing: { type: "boolean" },
  goingLabel: nullableString,
  showGoingCount: { type: "boolean" },
  cover: strictObject({
    kind: { type: "string", enum: ["dibujo", "foto"] },
    key: nullableString,
    url: nullableString,
  }),
  date: { type: "string" },
  startTime: { type: "string" },
  arrivalTime: nullableString,
  timezone: { type: "string" },
  place: strictObject({
    branchId: nullableInt,
    name: { type: "string" },
    address: nullableString,
    previousName: nullableString,
  }),
  mode: { type: "string", enum: ["asisto", "reservable"] },
  scheduleId: nullableInt,
  auraAmount: { type: "integer" },
  whoCanJoin: { type: "string", enum: ["activos", "todos"] },
  capacity: nullableInt,
  goingCount: { type: "integer" },
  waitlistCount: { type: "integer" },
  status: { type: "string", enum: ["activo", "cancelado"] },
  started: { type: "boolean" },
  change: strictObject(
    {
      fields: {
        type: "array",
        items: { type: "string", enum: ["fecha", "hora", "lugar"] },
      },
      at: { type: "string" },
    },
    true,
  ),
  viewer: strictObject({
    state: {
      type: "string",
      enum: ["none", "asiste", "espera", "reservado"],
    },
    waitlistPosition: nullableInt,
    eligible: { type: "boolean" },
    auraEarned: { type: "integer" },
    visible: { type: "boolean" },
    canSeeList: { type: "boolean" },
    listReason: { type: "string", enum: ["ok", "sin_plan", "oculto"] },
  }),
  faces: { type: "array", items: strictObject(faceProperties) },
  listAvailable: { type: "boolean" },
  otherDates: {
    type: "array",
    items: strictObject({
      id: { type: "integer" },
      date: { type: "string" },
      startTime: { type: "string" },
      status: { type: "string", enum: ["activo", "cancelado"] },
      viewerState: { type: "string", enum: ["none", "asiste", "espera"] },
      full: { type: "boolean" },
    }),
  },
} as const;

/** Respuesta con todos los campos de `MemberEncuentro`. */
export const memberEncuentroResponse = strictObject(memberEncuentroProperties);

/** `GET /next`: la tarjeta de Mi Templo (sin encuentros: `encuentro: null`). */
export const memberNextSchema = {
  response: {
    200: strictObject({
      encuentro: { ...memberEncuentroResponse, type: ["object", "null"] },
    }),
  },
};

/** `GET /:id`: la página de un encuentro. */
export const memberDetailSchema = {
  params: idParams,
  response: { 200: memberEncuentroResponse },
};

/** `GET /:id/attendees`: copia de `slotAttendeesSchema` más cupo, espera, título y fecha. */
export const memberAttendeesSchema = {
  params: idParams,
  response: {
    200: strictObject({
      total: { type: "integer" },
      canSeeList: { type: "boolean" },
      reason: { type: "string", enum: ["ok", "sin_plan", "oculto"] },
      attendees: {
        type: "array",
        items: strictObject({
          ...faceProperties,
          aura: nullableInt,
        }),
      },
      hiddenCount: { type: "integer" },
      viewer: strictObject({
        visible: { type: "boolean" },
        noticeSeen: { type: "boolean" },
      }),
      capacity: nullableInt,
      waitlistCount: { type: "integer" },
      title: { type: "string" },
      date: { type: "string" },
    }),
  },
};

// ── Schemas de ruta del alumno: lo nuevo de Ágora (fase 221, plan 08) ──

/** `POST /seen`: marca que el alumno entró a Ágora. Sin cuerpo; responde 204. */
export const memberSeenSchema = {
  response: {
    204: { type: "null" },
  },
};

/** `GET /unseen-count`: cuántos encuentros próximos de su país no vio (el punto del botón). */
export const memberUnseenCountSchema = {
  response: {
    200: strictObject({ count: { type: "integer" } }),
  },
};

/** `GET /upcoming`: la lista de próximos de Ágora (fase 221, plan 11). */
export interface UpcomingEncuentroItem {
  encuentro: MemberEncuentro;
  /** Nuevo para quien mira (D-24): sale de `unseenEncuentroIds`. */
  isNew: boolean;
}

export interface UpcomingEncuentros {
  items: UpcomingEncuentroItem[];
  unseenCount: number;
}

/**
 * `GET /upcoming`: cada elemento lleva el MISMO objeto de encuentro que `GET /:id`
 * y, aparte, si es nuevo (`isNew` va en el objeto que envuelve, no en el encuentro).
 */
export const memberUpcomingSchema = {
  response: {
    200: strictObject({
      items: {
        type: "array",
        items: strictObject({
          encuentro: memberEncuentroResponse,
          isNew: { type: "boolean" },
        }),
      },
      unseenCount: { type: "integer" },
    }),
  },
};

/** Un encuentro que ya pasó (fase 221, plan 09). Solo números, ninguna persona. */
export interface PastEncuentro {
  id: number;
  title: string;
  date: string;
  cover: { kind: "dibujo" | "foto"; key: string | null; url: string | null };
  /** Anotados o asistentes, según `countKind`. */
  count: number;
  countKind: "anotados" | "fueron";
}

/** `GET /past`: los últimos encuentros que ya pasaron, con cuántos fueron o se anotaron. */
export const memberPastSchema = {
  response: {
    200: strictObject({
      items: {
        type: "array",
        items: strictObject({
          id: { type: "integer" },
          title: { type: "string" },
          date: { type: "string" },
          cover: strictObject({
            kind: { type: "string", enum: ["dibujo", "foto"] },
            key: nullableString,
            url: nullableString,
          }),
          count: { type: "integer" },
          countKind: { type: "string", enum: ["anotados", "fueron"] },
        }),
      },
    }),
  },
};

// ── Borradores del asistente (mig 0374) ──

const draftBodySchema = {
  type: "object",
  required: ["form"],
  properties: {
    // Opaco para el servidor: lo arma y lo lee el admin. El tope de tamaño se
    // valida a mano (largo del JSON), `maxProperties` solo corta lo absurdo.
    form: { type: "object", additionalProperties: true, maxProperties: 200 },
  },
  additionalProperties: false,
} as const;

export const adminDraftListSchema = {
  response: {
    200: {
      type: "array",
      items: strictObject({
        id: { type: "integer" },
        title: nullableString,
        updatedAt: { type: "string" },
        updatedByName: nullableString,
      }),
    },
  },
};

export const adminDraftDetailSchema = {
  params: idParams,
  response: {
    200: strictObject({
      id: { type: "integer" },
      title: nullableString,
      // La respuesta lleva el objeto tal cual (sin recorte de propiedades).
      form: { type: "object", additionalProperties: true },
      updatedAt: { type: "string" },
    }),
  },
};

export const adminDraftCreateSchema = {
  body: draftBodySchema,
  response: {
    201: strictObject({ id: { type: "integer" } }),
  },
};

export const adminDraftUpdateSchema = {
  params: idParams,
  body: draftBodySchema,
  response: {
    200: strictObject({ id: { type: "integer" } }),
  },
};

export const adminDraftDeleteSchema = {
  params: idParams,
  response: { 204: { type: "null" } },
};
