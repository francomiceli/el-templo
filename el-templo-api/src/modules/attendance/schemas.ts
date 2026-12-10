/**
 * Fastify JSON schemas for Attendance API request/response validation.
 */

import { accionablesViewSchema } from "../accionables/schemas";

// =============================================================================
// Shared response fragments
// =============================================================================

const errorSchema = {
  type: "object",
  properties: {
    error: { type: "string" },
    message: { type: "string" },
  },
} as const;

const attendanceRecordSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    memberId: { type: "integer" },
    memberName: { type: "string" },
    branchId: { type: "integer" },
    branchName: { type: "string" },
    checkedInAt: { type: "string" },
    status: { type: "string", enum: ["confirmado"] },
    source: {
      type: "string",
      enum: ["qr", "manual", "wellhub", "wellhub_manual"],
    },
  },
} as const;

/**
 * Respuesta del check-in del SOCIO (fase 214, D-40, D-56): el registro de
 * asistencia más lo que esa asistencia acreditó de Aura. `attendanceRecordSchema`
 * no se toca porque lo comparten el check-in forzado y el del admin.
 * `auraAwarded`/`auraTotal` vienen en null si esa asistencia no acreditó (por
 * ejemplo un profe que se auto-registra) o el módulo está apagado.
 */
export const memberCheckInResponseSchema = {
  type: "object",
  properties: {
    ...attendanceRecordSchema.properties,
    auraAwarded: { type: ["integer", "null"] },
    auraTotal: { type: ["integer", "null"] },
  },
} as const;

// =============================================================================
// Admin Endpoints
// =============================================================================

export const memberAttendanceHistorySchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  querystring: {
    type: "object",
    properties: {
      page: { type: "integer", minimum: 1, default: 1 },
      limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        records: { type: "array", items: attendanceRecordSchema },
        total: { type: "integer" },
        page: { type: "integer" },
        limit: { type: "integer" },
      },
    },
  },
};

// =============================================================================
// Member Endpoints
// =============================================================================

export const memberCheckInSchema = {
  body: {
    type: "object",
    required: ["qrToken"],
    properties: {
      qrToken: { type: "string", minLength: 1 },
    },
  },
  response: {
    201: memberCheckInResponseSchema,
    400: errorSchema,
  },
};

// =============================================================================
// Force Check-in (Admin)
// =============================================================================

export const forceCheckInSchema = {
  body: {
    type: "object",
    required: ["memberId", "branchId", "reason"],
    properties: {
      memberId: { type: "integer" },
      branchId: { type: "integer" },
      reason: { type: "string", minLength: 1 },
    },
  },
  response: {
    201: attendanceRecordSchema,
    400: errorSchema,
  },
};

// =============================================================================
// Slot Attendance Endpoints (Admin)
// =============================================================================

const slotAttendanceItemSchema = {
  type: "object",
  properties: {
    memberId: { type: "integer" },
    memberName: { type: "string" },
    bookingId: { type: ["integer", "null"] },
    bookingStatus: { type: ["string", "null"] },
    attendanceId: { type: ["integer", "null"] },
    checkedInAt: { type: ["string", "null"] },
    source: { type: ["string", "null"] },
    // Fase 204 D-10: chip Wellhub en Horarios desde la reserva. Declarado acá
    // porque fast-json-stringify descarta lo no declarado.
    isWellhub: { type: "boolean" },
    segment: { type: ["string", "null"] },
    // Phase 136 D-06/D-12: tenure label (Antigüedad) replaces avatarType
    // in the slot roster. Computed on the fly from users.createdAt.
    seniority: { type: ["string", "null"] },
    // Vencimiento countdown source: active/paused subscription end date
    // (YYYY-MM-DD) or null. The pill label is derived client-side.
    endDate: { type: ["string", "null"] },
    // Aniversario de permanencia: frase lista ("Cumple 1 año en El Templo") o
    // null. Aparece el día del hito o en la próxima clase si cayó en falta.
    anniversaryLabel: { type: ["string", "null"] },
    // Cumpleaños: frase lista ("Cumple 30 años") si la clase cae el día del
    // cumpleaños del alumno, null si no o si no cargó fecha de nacimiento.
    birthdayLabel: { type: ["string", "null"] },
    // Registro del día del alumno (energía/sueño/molestias), su dato más
    // reciente en los últimos 7 días. Sólo lo completa el server para coach +
    // admin/dueño; null para el resto del staff. `daysAgo` 0 = del día.
    checkIn: {
      type: ["object", "null"],
      properties: {
        date: { type: "string" },
        daysAgo: { type: "integer" },
        energy: { type: ["string", "null"] },
        soreness: { type: ["string", "null"] },
        sorenessBodyArea: { type: ["string", "null"] },
        sleep: { type: ["string", "null"] },
      },
    },
    // Fase 215 (D-15): estado del regalo del profe en esta fila. Solo lo
    // completa el server cuando quien mira es profe de la sede de la clase;
    // null para el resto y para quien no tiene asistencia. `disponible` es la
    // única que muestra botón. Declarado acá porque fast-json-stringify
    // descarta lo no declarado.
    gift: {
      type: ["object", "null"],
      properties: {
        state: {
          type: "string",
          enum: ["disponible", "dado", "anulado", "no_participa"],
        },
        amount: { type: "integer" },
        reason: { type: ["string", "null"] },
      },
    },
    // Invitado que todavía no compró (invitación activa sin convertir y users.status
    // 'prueba'): accesos usados / presupuesto, para la etiqueta del profe. Null para
    // cualquier otro alumno. Declarado acá porque fast-json-stringify descarta lo no declarado.
    invitation: {
      type: ["object", "null"],
      properties: {
        accessesUsed: { type: ["integer", "null"] },
        accessesBudget: { type: ["integer", "null"] },
      },
    },
    // Aura ganada del alumno, para el profe. Null si es 0 o si el gimnasio no tiene
    // `templo-gamification`. Declarado acá porque fast-json-stringify descarta lo no declarado.
    aura: { type: ["integer", "null"] },
    // Foto del alumno para el staff (la de la ficha o, si no hay, la propia aprobada,
    // ver `resolveStaffListPhotos`). Null sin foto. La agrega la ruta, no el servicio.
    photoUrl: { type: ["string", "null"] },
  },
} as const;

export const slotAttendanceSchema = {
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
        members: { type: "array", items: slotAttendanceItemSchema },
        // Fase 215 (D-11): valor vigente del regalo del profe, o null si quien
        // mira no regala como profe en esta clase.
        coachGiftAmount: { type: ["integer", "null"] },
        // Fase 218 (D-12): umbral del aviso y regalos del profe en esta sesión.
        // Null para quien no regala como profe. Sin declararlos Fastify los pierde.
        coachGiftWarnAfter: { type: ["integer", "null"] },
        coachGiftsInSession: { type: ["integer", "null"] },
        // Fase 222: grupos de accionables del profe. Sin declararlo Fastify lo descarta.
        accionables: accionablesViewSchema,
      },
    },
  },
};

export const slotCheckInSchema = {
  params: {
    type: "object",
    required: ["scheduleId", "date"],
    properties: {
      scheduleId: { type: "integer" },
      date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  body: {
    type: "object",
    required: ["memberId"],
    properties: {
      memberId: { type: "integer" },
      reason: { type: "string" },
    },
  },
  response: {
    201: {
      type: "object",
      properties: {
        attendance: attendanceRecordSchema,
        warnings: { type: "array", items: { type: "string" } },
      },
    },
    400: errorSchema,
  },
};

export const removeCheckInSchema = {
  params: {
    type: "object",
    required: ["attendanceId"],
    properties: {
      attendanceId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        removed: { type: "boolean" },
      },
    },
    400: errorSchema,
  },
};

// =============================================================================
// Member Endpoints
// =============================================================================

export const memberHistorySchema = {
  querystring: {
    type: "object",
    properties: {
      page: { type: "integer", minimum: 1, default: 1 },
      limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        records: { type: "array", items: attendanceRecordSchema },
        total: { type: "integer" },
        page: { type: "integer" },
        limit: { type: "integer" },
      },
    },
  },
};
