/**
 * Fastify JSON schemas for Scheduling API request/response validation.
 */
import { DERIVED_LABEL_DESCRIPTION_KEYS } from "./label-descriptions";
import { ACTIVITY_AURA_MAX } from "../aura/amounts";
import { accionablesViewSchema } from "../accionables/schemas";

/**
 * Fase 180 Plan 10 (RES-05, D-23, T-180-44): enum cerrado de modos
 * derivados, construido a partir de `DERIVED_LABEL_DESCRIPTION_KEYS`
 * (label-descriptions.ts) — no se repite la lista `["combos","tecnica"]` en
 * un segundo lugar. `mode` nunca se interpola en SQL: es clave de un
 * `Record` cerrado, validada acá por `enum`.
 */
const DERIVED_LABEL_MODES = Object.keys(DERIVED_LABEL_DESCRIPTION_KEYS);

// =============================================================================
// Shared response fragments
// =============================================================================

const errorSchema = {
  type: "object",
  properties: {
    error: { type: "string" },
    message: { type: "string" },
    // Phase 144-04 (D-12): distinguishable machine code (e.g. COVERAGE_EXPIRED)
    // that some 4xx branches attach so the app can branch the UX. fast-json-stringify
    // strips any property NOT declared here, so it MUST live in the response schema
    // or the handler-set `code` never reaches the client.
    code: { type: "string" },
  },
} as const;

const activityRecordSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    name: { type: "string" },
    description: { type: ["string", "null"] },
    isActive: { type: "boolean" },
    // D-08 (HOR-03): cupo por actividad (NULL = hereda la sucursal). Se
    // declara aquí o fast-json-stringify lo strippea y no llega al cliente.
    maxCapacity: { type: ["integer", "null"] },
    // ACT-01 (fase 161): flag de gating del pase. Declarado aquí o
    // fast-json-stringify lo strippea y no llega al cliente/admin.
    isSpecial: { type: "boolean" },
    // Línea del pase especial (2026-09-29). Declarada o se strippea.
    specialLine: { type: ["string", "null"] },
    // Cortes por actividad (0326). Declarados o se strippean.
    bookingCloseMinutes: { type: ["integer", "null"] },
    cancelCloseMinutes: { type: ["integer", "null"] },
    // Aura por asistencia (0358). Declarada o se strippea.
    auraAmount: { type: ["integer", "null"] },
    createdAt: { type: "string" },
    updatedAt: { type: "string" },
  },
} as const;

const scheduleSlotSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    branchId: { type: "integer" },
    branchName: { type: "string" },
    activityId: { type: "integer" },
    activityName: { type: "string" },
    dayOfWeek: { type: "integer" },
    startTime: { type: "string" },
    endTime: { type: "string" },
    isActive: { type: "boolean" },
    inactiveReason: { type: ["string", "null"] },
    deactivatedAt: { type: ["string", "null"] },
    deletedFrom: { type: ["string", "null"] },
    // 2026-09-29: línea del pase especial y profe propio del horario.
    // Declarados aquí o fast-json-stringify los strippea.
    specialLine: { type: ["string", "null"] },
    coachUserId: { type: ["integer", "null"] },
  },
} as const;

const weeklySlotViewSchema = {
  type: "object",
  properties: {
    ...scheduleSlotSchema.properties,
    bookedCount: { type: "integer" },
    trialCount: { type: "integer" },
    maxCapacity: { type: "integer" },
    isFull: { type: "boolean" },
    isHoliday: { type: "boolean" },
    // Per-date cancellation (schedule_exceptions). Declared here or
    // fast-json-stringify strips them and the admin grid can't flag the cell.
    cancelledForDate: { type: "boolean" },
    exceptionReason: { type: ["string", "null"] },
    // Phase 162-01 (APP-01): declared here or fast-json-stringify strips it
    // and the member badge never reaches the client.
    isSpecial: { type: "boolean" },
    // Fase 180 Plan 10 (RES-05, D-23): declarado aquí o fast-json-stringify
    // lo strippea y el bottom sheet de actividad nunca recibe el copy.
    activityDescription: { type: ["string", "null"] },
    // App 1.7.9 (reservas: profe por turno): nombre de pila del profe
    // atribuido al slot (class_coach_assignments, effective-dated), o null
    // sin roster vigente. Declarado aquí o fast-json-stringify lo strippea.
    coachFirstName: { type: ["string", "null"] },
    // 2026-09-29: coachFirstName viene del profe propio del horario.
    coachOverride: { type: "boolean" },
  },
} as const;

const bookingRecordSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    memberId: { type: "integer" },
    memberName: { type: "string" },
    scheduleId: { type: "integer" },
    activityName: { type: "string" },
    dayOfWeek: { type: "integer" },
    startTime: { type: "string" },
    bookingDate: { type: "string" },
    status: {
      type: "string",
      enum: [
        "reservado",
        "qr_escaneado",
        "confirmado",
        "cancelado",
        "lista_espera",
        "no_show",
      ],
    },
    waitlistPosition: { type: ["integer", "null"] },
    bookedAt: { type: "string" },
    cancelledAt: { type: ["string", "null"] },
    // Phase 102: isTrial is part of the public BookingRecord shape so the
    // admin UI can split the slot roster into Reservados vs Sesiones de
    // Prueba without a second fetch.
    isTrial: { type: "boolean" },
    segment: { type: ["string", "null"] },
    // Phase 136 D-06/D-12: tenure label (Antigüedad) replaces avatarType
    // in the slot roster. Computed on the fly from users.createdAt; null on
    // single-booking lookups where the profile/createdAt isn't joined.
    seniority: { type: ["string", "null"] },
    // Vencimiento countdown source: active/paused subscription end date
    // (YYYY-MM-DD) or null. The pill label is derived client-side.
    endDate: { type: ["string", "null"] },
    // Categoría de la actividad reservada (activities.is_special). El app la
    // usa para aplicar la regla diaria por categoría igual que la guarda 8b
    // del server — sin esta propiedad fast-json-stringify la strippea.
    isSpecial: { type: "boolean" },
    // Línea del pase especial (2026-09-29): la regla diaria es por línea.
    specialLine: { type: ["string", "null"] },
    // 2026-09-26 (feat/admin-sede-visitantes): sede DE ORIGEN del socio
    // reservado, para el chip "Visita · <Sede>" del roster admin. `null` en
    // los lookups de una sola reserva (adminAddBooking/adminRemoveBooking).
    memberBranchId: { type: ["integer", "null"] },
    memberBranchName: { type: ["string", "null"] },
    // Fase 204 D-10: origen de la reserva ('wellhub' o null). Declarado acá
    // porque fast-json-stringify descarta lo no declarado (mismo caso que
    // memberBranchName arriba). Va fuera de `required`.
    source: { type: ["string", "null"] },
  },
} as const;

// Fase 199 (D-03/D-04/D-06): my-bookings suma sede/zona/asistencia. Sin declarar
// estas properties acá, fast-json-stringify las recorta de la respuesta. El
// `bookingRecordSchema` compartido (roster admin, slot detail) NO se toca.
const myBookingRecordSchema = {
  type: "object",
  properties: {
    ...bookingRecordSchema.properties,
    branchId: { type: "integer" },
    branchName: { type: "string" },
    branchTimezone: { type: "string" },
    checkedInAt: { type: ["string", "null"] },
  },
} as const;

const holidayRecordSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    country: { type: "string" },
    date: { type: "string" },
    name: { type: "string" },
  },
} as const;

const attendanceWeekRecordSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    scheduleId: { type: "integer" },
    activityName: { type: "string" },
    dayOfWeek: { type: "integer" },
    startTime: { type: "string" },
    checkedInAt: { type: "string" },
    status: { type: "string", enum: ["confirmado"] },
  },
} as const;

// =============================================================================
// Admin Endpoints
// =============================================================================

export const createActivitySchema = {
  body: {
    type: "object",
    required: ["name"],
    properties: {
      name: { type: "string", minLength: 1 },
      description: { type: "string" },
      // T-155-04: validación server-side del cupo (entero positivo, techo
      // razonable). NULL permitido → hereda la sucursal.
      maxCapacity: { type: ["integer", "null"], minimum: 1, maximum: 500 },
      // ACT-01 (fase 161): marcar la actividad como especial (requiere pase).
      isSpecial: { type: "boolean" },
      // Línea del pase especial (2026-09-29). Vacío/null = Aura.
      specialLine: { type: ["string", "null"], maxLength: 50 },
      // Cortes por actividad (0326), minutos antes del inicio. `null` = default
      // global (5 reservar / 20 cancelar). Tope: un día.
      bookingCloseMinutes: {
        type: ["integer", "null"],
        minimum: 0,
        maximum: 1440,
      },
      cancelCloseMinutes: {
        type: ["integer", "null"],
        minimum: 0,
        maximum: 1440,
      },
      // Aura por asistencia (0358). `null` = la de su categoría (especial 10,
      // regular 5), 0 = no da Aura.
      auraAmount: {
        type: ["integer", "null"],
        minimum: 0,
        maximum: ACTIVITY_AURA_MAX,
      },
    },
  },
  response: {
    201: activityRecordSchema,
    400: errorSchema,
    // Phase 113 (D-16): name-uniqueness collision against active activities.
    409: errorSchema,
  },
};

export const listActivitiesSchema = {
  response: {
    200: {
      type: "object",
      properties: {
        activities: { type: "array", items: activityRecordSchema },
      },
    },
  },
};

export const updateActivitySchema = {
  params: {
    type: "object",
    required: ["activityId"],
    properties: {
      activityId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    properties: {
      name: { type: "string", minLength: 1 },
      description: { type: "string" },
      isActive: { type: "boolean" },
      // T-155-04: `null` explícito limpia el cupo; entero positivo con techo.
      maxCapacity: { type: ["integer", "null"], minimum: 1, maximum: 500 },
      // ACT-01 (fase 161): editar el flag de gating del pase.
      isSpecial: { type: "boolean" },
      // Línea del pase especial (2026-09-29). Vacío/null = Aura.
      specialLine: { type: ["string", "null"], maxLength: 50 },
      // Cortes por actividad (0326), minutos antes del inicio. `null` = default
      // global (5 reservar / 20 cancelar). Tope: un día.
      bookingCloseMinutes: {
        type: ["integer", "null"],
        minimum: 0,
        maximum: 1440,
      },
      cancelCloseMinutes: {
        type: ["integer", "null"],
        minimum: 0,
        maximum: 1440,
      },
      // Aura por asistencia (0358). `null` = la de su categoría (especial 10,
      // regular 5), 0 = no da Aura.
      auraAmount: {
        type: ["integer", "null"],
        minimum: 0,
        maximum: ACTIVITY_AURA_MAX,
      },
    },
  },
  response: {
    200: activityRecordSchema,
    404: errorSchema,
    // Phase 113 (D-13/D-16): conflict body carries optional affectedSchedules
    // when deactivation is blocked by referencing schedules. Fastify
    // fast-json-stringify strips properties not declared here, so the list
    // must be in the schema or it would arrive empty on the client.
    409: {
      type: "object",
      properties: {
        error: { type: "string" },
        message: { type: "string" },
        affectedSchedules: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "integer" },
              dayOfWeek: { type: "integer" },
              startTime: { type: "string" },
              endTime: { type: "string" },
              branchName: { type: "string" },
            },
          },
        },
      },
    },
  },
};

export const createScheduleSchema = {
  body: {
    type: "object",
    required: ["branchId", "activityId", "dayOfWeek", "startTime", "endTime"],
    properties: {
      branchId: { type: "integer" },
      activityId: { type: "integer" },
      dayOfWeek: { type: "integer", minimum: 1, maximum: 6 },
      startTime: { type: "string", pattern: "^\\d{2}:\\d{2}$" },
      endTime: { type: "string", pattern: "^\\d{2}:\\d{2}$" },
    },
  },
  response: {
    201: scheduleSlotSchema,
    400: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
};

export const weeklyGridSchema = {
  querystring: {
    type: "object",
    required: ["branchId", "weekStart"],
    properties: {
      branchId: { type: "integer" },
      weekStart: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        slots: { type: "array", items: weeklySlotViewSchema },
        holidays: { type: "array", items: holidayRecordSchema },
        branchTimezone: { type: "string" },
      },
    },
  },
};

export const slotDetailSchema = {
  params: {
    type: "object",
    required: ["scheduleId"],
    properties: {
      scheduleId: { type: "integer" },
    },
  },
  querystring: {
    type: "object",
    required: ["date"],
    properties: {
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        schedule: scheduleSlotSchema,
        date: { type: "string" },
        bookings: {
          type: "array",
          items: {
            ...bookingRecordSchema,
            properties: {
              ...bookingRecordSchema.properties,
              // Invitado que todavía no compró: accesos usados / presupuesto, para la
              // etiqueta del profe en el roster. Null para cualquier otro alumno.
              invitation: {
                type: ["object", "null"],
                properties: {
                  accessesUsed: { type: ["integer", "null"] },
                  accessesBudget: { type: ["integer", "null"] },
                },
              },
              // Aura ganada del alumno, para el profe. Null si es 0 o si el gimnasio
              // no tiene `templo-gamification`.
              aura: { type: ["integer", "null"] },
              // Foto del alumno para el staff (ficha o propia aprobada, ver
              // `resolveStaffListPhotos`). Null sin foto. La agrega la ruta.
              photoUrl: { type: ["string", "null"] },
            },
          },
        },
        maxCapacity: { type: "integer" },
        // Per-date cancellation state for this exact date. exceptionCreatedAt
        // is the restore cutoff the dialog uses to list "se restaurarán".
        cancelledForDate: { type: "boolean" },
        exceptionReason: { type: ["string", "null"] },
        exceptionCreatedAt: { type: ["string", "null"] },
        // Fase 222: grupos de accionables del profe. Sin declararlo Fastify lo descarta.
        accionables: accionablesViewSchema,
      },
    },
    404: errorSchema,
  },
};

export const toggleScheduleSchema = {
  params: {
    type: "object",
    required: ["scheduleId"],
    properties: {
      scheduleId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["isActive"],
    properties: {
      isActive: { type: "boolean" },
      // Optional: shown to members in the booking error toast when they try
      // to reserve a deactivated slot. Ignored when isActive=true (the
      // service clears the stored reason on reactivation).
      inactiveReason: { type: ["string", "null"], maxLength: 255 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        ...scheduleSlotSchema.properties,
        // Number of upcoming bookings cancelled as part of deactivation.
        // Always 0 when reactivating.
        cancelledBookings: { type: "integer" },
        // Number of bookings (cancelled during the deactivation window)
        // that were restored as part of reactivation. Always 0 when
        // deactivating.
        restoredBookings: { type: "integer" },
      },
    },
    // Reactivar un horario eliminado (deleted_from) se rechaza con 400.
    400: errorSchema,
    404: errorSchema,
    // Phase 155 (WR-01): reactivation re-runs the activity-scoped overlap check
    // and can reject with 409 if the freed window was taken by another slot.
    409: errorSchema,
  },
};

/**
 * POST /schedules/:scheduleId/cancel-date — cancel ONE occurrence (a single
 * date) of a recurring slot, leaving the template and every other week
 * untouched. Cancels that date's active bookings and grants replacement
 * credits to affected fixed-plan members (same policy as delete-from-date).
 */
export const cancelScheduleDateSchema = {
  params: {
    type: "object",
    required: ["scheduleId"],
    properties: {
      scheduleId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["date"],
    properties: {
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      // Optional: shown to members that try to reserve this slot-date.
      reason: { type: ["string", "null"], maxLength: 255 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        exceptionDate: { type: "string" },
        cancelledBookings: { type: "integer" },
        affectedFixedMembers: { type: "integer" },
        creditsGranted: { type: "integer" },
      },
    },
    400: errorSchema,
    404: errorSchema,
    // Date already cancelled.
    409: errorSchema,
  },
};

/**
 * DELETE /schedules/:scheduleId/cancel-date/:date — undo a per-date
 * cancellation. Restores the bookings auto-cancelled by it.
 */
export const restoreScheduleDateSchema = {
  params: {
    type: "object",
    required: ["scheduleId", "date"],
    properties: {
      scheduleId: { type: "integer" },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        restored: { type: "boolean" },
        restoredBookings: { type: "integer" },
      },
    },
    404: errorSchema,
  },
};

export const previewScheduleDeletionSchema = {
  params: {
    type: "object",
    required: ["scheduleId"],
    properties: {
      scheduleId: { type: "integer" },
    },
  },
  querystring: {
    type: "object",
    required: ["fromDate"],
    properties: {
      fromDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        cancelledBookings: { type: "integer" },
        affectedFixedMembers: { type: "integer" },
        affectedFlexibleMembers: { type: "integer" },
        creditsToGrant: { type: "integer" },
        sampleMembers: {
          type: "array",
          items: {
            type: "object",
            properties: {
              memberName: { type: "string" },
              planType: { type: "string", enum: ["fixed", "flexible"] },
            },
          },
        },
      },
    },
    404: errorSchema,
  },
};

export const deleteScheduleFromDateSchema = {
  params: {
    type: "object",
    required: ["scheduleId"],
    properties: {
      scheduleId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["fromDate"],
    properties: {
      fromDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        cancelledBookings: { type: "integer" },
        affectedFixedMembers: { type: "integer" },
        creditsGranted: { type: "integer" },
      },
    },
    400: errorSchema,
    404: errorSchema,
    // El horario ya estaba eliminado.
    409: errorSchema,
  },
};

export const updateScheduleActivitySchema = {
  params: {
    type: "object",
    required: ["scheduleId"],
    properties: {
      scheduleId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["activityId"],
    properties: {
      activityId: { type: "integer" },
    },
  },
  response: {
    200: scheduleSlotSchema,
    400: errorSchema,
    404: errorSchema,
  },
};

// Feedback profes (2026-09): Open Gym es de las pocas actividades con
// cambio de sucursal/horario editable, pero no había forma de tocar la
// HORA de un slot ya creado — solo desactivalo y creá uno nuevo. Mismo
// molde que updateScheduleActivitySchema (params.scheduleId + body +
// scheduleSlotSchema de vuelta), agregando el 409 que createScheduleSchema
// ya declara (solapamiento) y que acá también cubre "tiene reservas futuras".
export const updateScheduleTimeSchema = {
  params: {
    type: "object",
    required: ["scheduleId"],
    properties: {
      scheduleId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["startTime", "endTime"],
    properties: {
      startTime: { type: "string", pattern: "^\\d{2}:\\d{2}$" },
      endTime: { type: "string", pattern: "^\\d{2}:\\d{2}$" },
    },
  },
  response: {
    200: scheduleSlotSchema,
    400: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
};

// 2026-09-29: profe propio del horario. `null` vuelve a heredar el del turno.
export const updateScheduleCoachSchema = {
  params: {
    type: "object",
    required: ["scheduleId"],
    properties: {
      scheduleId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["coachUserId"],
    properties: {
      coachUserId: { type: ["integer", "null"] },
    },
  },
  response: {
    200: scheduleSlotSchema,
    400: errorSchema,
    403: errorSchema,
    404: errorSchema,
  },
};

export const seedSchedulesSchema = {
  body: {
    type: "object",
    required: ["branchId"],
    properties: {
      branchId: { type: "integer" },
    },
  },
  response: {
    201: {
      type: "object",
      properties: {
        created: { type: "integer" },
      },
    },
    400: errorSchema,
    404: errorSchema,
  },
};

export const adminAddBookingSchema = {
  body: {
    type: "object",
    required: ["scheduleId", "memberId", "date"],
    properties: {
      scheduleId: { type: "integer" },
      memberId: { type: "integer" },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  response: {
    201: {
      type: "object",
      properties: {
        booking: bookingRecordSchema,
        warnings: { type: "array", items: { type: "string" } },
      },
    },
    400: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
};

/**
 * Phase 103: bookTrialSchema
 *
 * POST /api/admin/scheduling/trials
 * Books an existing prueba user into a class slot. The user must be created
 * via /admin/members first (which defaults status='prueba'); this endpoint
 * only attaches the booking. Validation/conflict logic lives in TrialService.
 */
export const bookTrialSchema = {
  body: {
    type: "object",
    required: ["userId", "scheduleId", "bookingDate"],
    properties: {
      userId: { type: "integer", minimum: 1 },
      scheduleId: { type: "integer", minimum: 1 },
      bookingDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
    additionalProperties: false,
  },
  response: {
    201: {
      type: "object",
      required: ["bookingId"],
      properties: {
        bookingId: { type: "integer" },
      },
    },
    400: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
} as const;

/**
 * Phase 164 (REPRO-01, D-01): rescheduleTrialSchema
 *
 * POST /api/admin/scheduling/trials/:bookingId/reschedule
 * Cancels the old trial booking and creates a new one in a single transaction.
 * Body mirrors reserveTrialSelfService's `{scheduleId, date, branchId}` shape
 * (field is `date`, NOT `bookingDate`). Response is 200 (mutating an existing
 * lead's trial, not creating a fresh resource).
 */
export const rescheduleTrialSchema = {
  params: {
    type: "object",
    required: ["bookingId"],
    properties: {
      bookingId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["scheduleId", "date", "branchId"],
    properties: {
      scheduleId: { type: "integer", minimum: 1 },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      branchId: { type: "integer", minimum: 1 },
    },
    additionalProperties: false,
  },
  response: {
    200: {
      type: "object",
      required: ["bookingId"],
      properties: {
        bookingId: { type: "integer" },
      },
    },
    400: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
} as const;

/**
 * Phase 103: listEligibleTrialsSchema
 *
 * GET /api/admin/scheduling/trials/eligible?branchId=X
 * Returns prueba users in the given branch who have not yet booked a trial.
 * Used by the SlotDetailDialog inline trial picker.
 */
export const listEligibleTrialsSchema = {
  querystring: {
    type: "object",
    required: ["branchId"],
    properties: {
      branchId: { type: "integer", minimum: 1 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["users"],
      properties: {
        users: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "firstName", "lastName", "phone", "dni"],
            properties: {
              id: { type: "integer" },
              firstName: { type: "string" },
              lastName: { type: "string" },
              phone: { type: ["string", "null"] },
              dni: { type: ["string", "null"] },
            },
          },
        },
      },
    },
  },
} as const;

/**
 * Phase 102-06: listTrialsSchema
 *
 * GET /api/admin/scheduling/trials?date=YYYY-MM-DD&shift=TM|TT|all&branchId?
 * Returns trials grouped by branch for a coach-facing shift briefing.
 */
export const listTrialsSchema = {
  querystring: {
    type: "object",
    required: ["date"],
    properties: {
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      shift: { type: "string", enum: ["TM", "TT", "all"] },
      branchId: { type: "integer", minimum: 1 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["date", "shift", "groups"],
      properties: {
        date: { type: "string" },
        shift: { type: "string", enum: ["TM", "TT", "all"] },
        groups: {
          type: "array",
          items: {
            type: "object",
            required: ["branchId", "branchName", "trials"],
            properties: {
              branchId: { type: "integer" },
              branchName: { type: "string" },
              trials: {
                type: "array",
                items: {
                  type: "object",
                  required: [
                    "bookingId",
                    "userId",
                    "firstName",
                    "lastName",
                    "phone",
                    "scheduleId",
                    "startTime",
                    "endTime",
                    "activityName",
                    "status",
                  ],
                  properties: {
                    bookingId: { type: "integer" },
                    userId: { type: "integer" },
                    firstName: { type: "string" },
                    lastName: { type: "string" },
                    phone: { type: ["string", "null"] },
                    scheduleId: { type: "integer" },
                    startTime: { type: "string" },
                    endTime: { type: "string" },
                    activityName: { type: "string" },
                    status: { type: "string" },
                  },
                },
              },
            },
          },
        },
      },
    },
    400: errorSchema,
  },
} as const;

export const adminRemoveBookingSchema = {
  params: {
    type: "object",
    required: ["bookingId"],
    properties: {
      bookingId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        cancelled: { type: "boolean" },
      },
    },
    404: errorSchema,
  },
};

export const addHolidaySchema = {
  body: {
    type: "object",
    required: ["country", "date", "name"],
    properties: {
      country: { type: "string", minLength: 2, maxLength: 2 },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      name: { type: "string", minLength: 1 },
    },
  },
  response: {
    201: holidayRecordSchema,
    400: errorSchema,
    409: errorSchema,
  },
};

export const removeHolidaySchema = {
  params: {
    type: "object",
    required: ["holidayId"],
    properties: {
      holidayId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        deleted: { type: "boolean" },
      },
    },
    404: errorSchema,
  },
};

export const listHolidaysSchema = {
  querystring: {
    type: "object",
    properties: {
      country: { type: "string", minLength: 2, maxLength: 2 },
      year: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        holidays: { type: "array", items: holidayRecordSchema },
      },
    },
  },
};

// =============================================================================
// Member Endpoints
// =============================================================================

export const memberWeeklyGridSchema = {
  querystring: {
    type: "object",
    required: ["weekStart"],
    properties: {
      weekStart: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      branchId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        slots: { type: "array", items: weeklySlotViewSchema },
        holidays: { type: "array", items: holidayRecordSchema },
        myBookings: { type: "array", items: bookingRecordSchema },
        myAttendance: { type: "array", items: attendanceWeekRecordSchema },
        branchTimezone: { type: "string" },
      },
    },
  },
};

export const reserveSchema = {
  body: {
    type: "object",
    required: ["scheduleId", "date"],
    properties: {
      scheduleId: { type: "integer" },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  response: {
    201: bookingRecordSchema,
    400: errorSchema,
    409: errorSchema,
  },
};

export const cancelBookingSchema = {
  params: {
    type: "object",
    required: ["bookingId"],
    properties: {
      bookingId: { type: "integer" },
    },
  },
  response: {
    200: bookingRecordSchema,
    400: errorSchema,
    404: errorSchema,
  },
};

/**
 * Phase 119 (D-01/D-05/D-06/D-21): reserveTrialSchema
 *
 * POST /api/members/scheduling/reserve-trial
 * A freemium member reserves their own single trial session. The handler
 * delegates to TrialService.reserveTrialSelfService(request.user.userId, body):
 * eligibility is revalidated server-side, so the body never carries any token
 * (D-21). additionalProperties:false rejects extra fields (e.g. a smuggled
 * userId or token).
 */
export const reserveTrialSchema = {
  body: {
    type: "object",
    required: ["scheduleId", "date", "branchId"],
    properties: {
      scheduleId: { type: "integer", minimum: 1 },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      branchId: { type: "integer", minimum: 1 },
      // Fase 165 (D-04): teléfono OPCIONAL. Requerido solo si el perfil no tiene
      // uno (guard en el service → 400 PHONE_REQUIRED). maxLength:30 espeja
      // createTrialMemberSchema.phone. WR-03: el pattern exige al menos 6 dígitos
      // para que "formato laxo" no admita basura sin dígitos (cierra CR-01 en el
      // borde). Se sanea preservando país al persistir (WR-02).
      phone: {
        type: "string",
        minLength: 1,
        maxLength: 30,
        pattern: "(\\D*\\d){6,}",
      },
    },
    additionalProperties: false,
  },
  response: {
    201: {
      type: "object",
      required: ["bookingId"],
      properties: {
        bookingId: { type: "integer" },
      },
    },
    400: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
} as const;

/**
 * Fase 219.1: respuesta compartida de las dos rutas de comunidad del alumno
 * (PUT visibility y POST consent). Todo campo que viaja se declara: Ajv corre
 * con `removeAdditional` y descarta el que falte.
 */
export const communityStateResponseSchema = {
  type: "object",
  required: [
    "visible",
    "noticeSeen",
    "general",
    "attendees",
    "olimpo",
    "olimpoAllowed",
    "allowed",
    "consent",
  ],
  properties: {
    visible: { type: "boolean" },
    noticeSeen: { type: "boolean" },
    general: { type: "boolean" },
    attendees: { type: "boolean" },
    olimpo: { type: "boolean" },
    olimpoAllowed: { type: "boolean" },
    allowed: { type: "boolean" },
    consent: {
      type: "object",
      required: ["required", "answer"],
      properties: {
        required: { type: "boolean" },
        answer: {
          type: ["string", "null"],
          enum: ["acepto", "no_acepto", null],
        },
      },
    },
  },
} as const;

/**
 * Fase 214 (D-05, D-06) y fase 218 (D-01, D-02): preferencia de visibilidad del
 * alumno. `visible` es el contrato de la app 1.9.x; los otros tres son los
 * interruptores de la 218. El id sale del JWT, nunca del body. Sin `required`:
 * el servidor rechaza con 400 un cuerpo vacío o que mezcle los dos contratos.
 * Fase 219.1: `appVersion` (opcional) queda en el historial (VIS-06).
 */
export const communityVisibilitySchema = {
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      visible: { type: "boolean" },
      general: { type: "boolean" },
      attendees: { type: "boolean" },
      olimpo: { type: "boolean" },
      appVersion: { type: ["string", "null"], maxLength: 32 },
    },
  },
  response: {
    200: communityStateResponseSchema,
  },
};

/**
 * Fase 219.1 (D-01, D-04): respuesta al pop-up de la comunidad. El id sale del
 * JWT, nunca del body (`additionalProperties: false` descarta un `userId`).
 */
export const communityConsentSchema = {
  body: {
    type: "object",
    additionalProperties: false,
    required: ["answer", "textVersion"],
    properties: {
      answer: { type: "string", enum: ["acepto", "no_acepto"] },
      textVersion: { type: "string", minLength: 1, maxLength: 32 },
      appVersion: { type: ["string", "null"], maxLength: 32 },
    },
  },
  response: {
    200: communityStateResponseSchema,
    400: errorSchema,
    403: errorSchema,
  },
};

/** Fase 214 (D-06): el alumno vio el aviso de visibilidad. Sin body. */
export const communityNoticeSeenSchema = {
  response: {
    204: { type: "null" },
  },
};

/**
 * Fase 214 (D-01..D-09, D-52): anotados de un horario y fecha.
 *
 * GET /api/members/scheduling/slots/:scheduleId/:date/attendees
 * El objeto, cada fila y `viewer` declaran SOLO los campos permitidos con
 * `additionalProperties: false`: no hay ningun campo de tipo de persona (ni
 * rol, ni staff, ni origen de la reserva) ni id de usuario.
 */
export const slotAttendeesSchema = {
  params: {
    type: "object",
    required: ["scheduleId", "date"],
    properties: {
      scheduleId: { type: "integer", minimum: 1 },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  response: {
    200: {
      type: "object",
      required: [
        "total",
        "canSeeList",
        "reason",
        "attendees",
        "hiddenCount",
        "viewer",
      ],
      additionalProperties: false,
      properties: {
        total: { type: "integer" },
        canSeeList: { type: "boolean" },
        reason: { type: "string", enum: ["ok", "sin_plan", "oculto"] },
        attendees: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: [
              "firstName",
              "lastInitial",
              "photoUrl",
              "photoId",
              "aura",
              "isMe",
            ],
            properties: {
              firstName: { type: "string" },
              lastInitial: { type: ["string", "null"] },
              photoUrl: { type: ["string", "null"] },
              photoId: { type: ["integer", "null"] },
              aura: { type: ["integer", "null"] },
              isMe: { type: "boolean" },
            },
          },
        },
        hiddenCount: { type: "integer" },
        viewer: {
          type: "object",
          additionalProperties: false,
          required: ["visible", "noticeSeen"],
          properties: {
            visible: { type: "boolean" },
            noticeSeen: { type: "boolean" },
          },
        },
      },
    },
    400: errorSchema,
    404: errorSchema,
  },
};

/**
 * Phase 119 (D-20): trialEligibilitySchema
 *
 * GET /api/members/scheduling/trial-eligibility
 * Drives the 3 ReservasPage states. `/me` does NOT expose users.status, so the
 * app needs this endpoint to know whether the caller can reserve a trial.
 * Auth is the member JWT (applied by the section-level onRequest hook).
 */
export const trialEligibilitySchema = {
  response: {
    200: {
      type: "object",
      required: ["eligible", "alreadyBooked", "phoneRequired"],
      properties: {
        eligible: { type: "boolean" },
        alreadyBooked: { type: "boolean" },
        // Fase 165 (D-04): true si el perfil no tiene teléfono → la app lo pide
        // en el diálogo de confirmación de la reserva de prueba.
        phoneRequired: { type: "boolean" },
        booking: {
          type: "object",
          properties: {
            bookingId: { type: "integer" },
            date: { type: "string" },
            startTime: { type: "string" },
            branchId: { type: "integer" },
            branchName: { type: "string" },
            branchAddress: { type: ["string", "null"] },
            // Fase 180-07: mismo buildMapsUrl (shared/maps.ts) que ya usa GET /branches.
            mapsUrl: { type: ["string", "null"] },
            // Fase 180-07: IANA timezone de la sede reservada (schema.branches.timezone),
            // ya se consultaba internamente para canModify — se expone para que el
            // botón "Agregar al calendario" no dependa del ref de página branchTimezone
            // (que queda en su default AR cuando el estado "prueba reservada" nunca
            // corre loadGrid — bug real, no un edge case: cualquier sede fuera de AR).
            branchTimezone: { type: "string" },
            canModify: { type: "boolean" },
          },
        },
      },
    },
  },
} as const;

/**
 * Fase 179-08 (D-06/D-07): partnerBenefitSchema
 *
 * GET /api/members/scheduling/partner-benefit
 * Devuelve si el socio puede activar su semana de regalo de partner.
 * `eligible: true` trae `partnerName`/`expiresAt`; `eligible: false` trae
 * `reason` (`sin_beneficio` | `expirado` | `consumido` | `con_plan_activo`).
 * Mismo shape base que `trialEligibilitySchema` (unión discriminada por
 * `eligible`), consumido por la app en el plan 179-16.
 */
export const partnerBenefitSchema = {
  response: {
    200: {
      type: "object",
      required: ["eligible"],
      properties: {
        eligible: { type: "boolean" },
        partnerName: { type: "string" },
        expiresAt: { type: "string" },
        reason: {
          type: "string",
          enum: ["sin_beneficio", "expirado", "consumido", "con_plan_activo"],
        },
      },
    },
  },
} as const;

/**
 * Fase 179-08 (D-05/D-06/D-19): reservePartnerWeekSchema
 *
 * POST /api/members/scheduling/reserve-partner-week
 * Activa la semana de regalo (7 días, 3 clases, precio 0) Y reserva la
 * primera clase en un solo request. `additionalProperties: false` rechaza
 * campos extra (T-179-32: el `planId` NUNCA viaja en el body, se resuelve
 * server-side).
 */
export const reservePartnerWeekSchema = {
  body: {
    type: "object",
    required: ["scheduleId", "date", "branchId"],
    properties: {
      scheduleId: { type: "integer", minimum: 1 },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      branchId: { type: "integer", minimum: 1 },
    },
    additionalProperties: false,
  },
  response: {
    201: {
      type: "object",
      required: ["subscriptionId", "bookingId"],
      properties: {
        subscriptionId: { type: "integer" },
        bookingId: { type: "integer" },
        endDate: { type: ["string", "null"] },
        classesRemaining: { type: ["integer", "null"] },
      },
    },
    400: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
} as const;

/**
 * POST /api/members/scheduling/especial-trial (2026-09-29, yoga de Moreno)
 *
 * "Probá una clase gratis": asigna el pase de prueba de la línea del horario
 * y reserva ese turno en un solo request. La línea y el plan salen del
 * horario, server-side: el body no lleva planId ni línea
 * (`additionalProperties: false`). Devuelve el mismo booking que `/reserve`.
 */
export const reserveEspecialTrialSchema = {
  body: {
    type: "object",
    required: ["scheduleId", "date"],
    properties: {
      scheduleId: { type: "integer", minimum: 1 },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
    additionalProperties: false,
  },
  response: {
    201: bookingRecordSchema,
    400: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
} as const;

/**
 * Phase 119 (D-03 revised): POST /cancel-trial — no body; the caller is
 * identified by the member JWT. Reverts prueba→freemium when outside 24h.
 */
export const cancelTrialSchema = {
  response: {
    200: {
      type: "object",
      required: ["cancelled"],
      properties: {
        cancelled: { type: "boolean" },
      },
    },
    400: errorSchema,
    409: errorSchema,
  },
} as const;

export const myBookingsSchema = {
  querystring: {
    type: "object",
    required: ["weekStart"],
    properties: {
      weekStart: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      // Fase 203 (D-15): una sola consulta para la semana actual y la
      // siguiente (app 1.8.x). Default 1 para las versiones viejas.
      weeks: { type: "integer", minimum: 1, maximum: 2 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        bookings: { type: "array", items: myBookingRecordSchema },
      },
    },
  },
};

/**
 * Fase 180 Plan 10 (RES-05, D-23) — GET /api/admin/scheduling/class-label-descriptions
 * Lee las descripciones de las etiquetas derivadas (Combos/Técnica) para el
 * tenant del admin autenticado.
 */
export const classLabelDescriptionsSchema = {
  response: {
    200: {
      type: "object",
      properties: {
        descriptions: {
          type: "object",
          properties: Object.fromEntries(
            DERIVED_LABEL_MODES.map((mode) => [
              mode,
              { type: ["string", "null"] },
            ]),
          ),
        },
      },
    },
  },
};

/**
 * Fase 180 Plan 10 (RES-05, D-23, T-180-44) — PUT /api/admin/scheduling/class-label-descriptions
 * `mode` valida por `enum` cerrado (nunca se interpola en SQL); un
 * `description` vacío o solo espacios borra el copy cargado (equivale a
 * "sin descripción").
 */
export const updateClassLabelDescriptionSchema = {
  body: {
    type: "object",
    required: ["mode", "description"],
    properties: {
      mode: { type: "string", enum: DERIVED_LABEL_MODES },
      description: { type: "string", maxLength: 2000 },
    },
    additionalProperties: false,
  },
  response: {
    200: {
      type: "object",
      properties: {
        descriptions: {
          type: "object",
          properties: Object.fromEntries(
            DERIVED_LABEL_MODES.map((mode) => [
              mode,
              { type: ["string", "null"] },
            ]),
          ),
        },
      },
    },
    400: errorSchema,
  },
};

/**
 * 2026-11-20 (D-59 revisada): primeras caras de los anotados de todos los
 * horarios de una sede en un dia.
 *
 * GET /api/members/scheduling/day-attendees?date=YYYY-MM-DD&branchId=N
 * Cada cara declara SOLO nombre de pila, inicial, foto firmada e `isMe`: ni id
 * de usuario ni apellido completo.
 */
export const dayAttendeesSchema = {
  querystring: {
    type: "object",
    required: ["date"],
    properties: {
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      branchId: { type: "integer", minimum: 1 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["canSeeFaces", "slots"],
      additionalProperties: false,
      properties: {
        canSeeFaces: { type: "boolean" },
        slots: {
          type: "array",
          items: {
            type: "object",
            required: ["scheduleId", "total", "faces"],
            additionalProperties: false,
            properties: {
              scheduleId: { type: "integer" },
              total: { type: "integer" },
              faces: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["firstName", "lastInitial", "photoUrl", "isMe"],
                  properties: {
                    firstName: { type: "string" },
                    lastInitial: { type: ["string", "null"] },
                    photoUrl: { type: ["string", "null"] },
                    isMe: { type: "boolean" },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};
