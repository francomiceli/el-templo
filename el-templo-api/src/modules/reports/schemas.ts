/**
 * Fastify JSON schemas for Reports API request/response validation.
 */

import { DEBT_PAYMENT_METHODS } from "../../db/schema/debt-management";
import { renewalNoteCreateSchema } from "../renewals/schemas";

// =============================================================================
// Shared fragments
// =============================================================================

const errorSchema = {
  type: "object",
  properties: {
    error: { type: "string" },
    message: { type: "string" },
  },
} as const;

/**
 * Cadencia de mensajes en Sesiones de Prueba (2026-09-26): los guardrails 409
 * del PATCH de followup viajan con un `code` estable (mismo patrón que
 * `REASON_REQUIRED` en Renovaciones) — `errorSchema` no lo serializaría
 * (fast-json-stringify solo emite propiedades declaradas).
 */
const errorSchemaWithCode = {
  type: "object",
  properties: {
    error: { type: "string" },
    message: { type: "string" },
    code: { type: "string" },
  },
} as const;

const paginationQuerystring = {
  page: { type: "integer", minimum: 1 },
  limit: { type: "integer", minimum: 1, maximum: 100 },
} as const;

/**
 * Métodos de pago que muestra el reporte de cobros — espejo de
 * `ChargeReportPaymentMethod` en ./types.ts. Vive en una constante única porque
 * se usa en el filtro (querystring) Y en la fila (response): cuando esto eran
 * dos literales sueltos, sumar un método al enum dejaba el response schema
 * corto y fast-json-stringify se comía la fila.
 */
const CHARGE_REPORT_PAYMENT_METHOD_ENUM = [
  "cash",
  "transfer",
  "card",
  "direct_debit",
] as const;

// =============================================================================
// Wellhub Report Schema (Fase 204, D-16)
// =============================================================================

export const wellhubReportSchema = {
  querystring: {
    type: "object",
    properties: {
      month: { type: "string", pattern: "^\\d{4}-\\d{2}$" },
      branchId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        month: { type: "string" },
        branchId: { type: ["integer", "null"] },
        validatedVisits: { type: "integer" },
        manualVisits: { type: "integer" },
        people: {
          type: "object",
          properties: {
            unique: { type: "integer" },
            nuevos: { type: "integer" },
            exAlumnos: { type: "integer" },
            socios: { type: "integer" },
            visitsPerPerson: { type: "number" },
          },
        },
        peopleList: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              name: { type: "string" },
              kind: { type: "string", enum: ["nuevo", "ex_alumno", "socio"] },
              validatedVisits: { type: "integer" },
              manualVisits: { type: "integer" },
            },
          },
        },
        bookings: {
          type: "object",
          properties: {
            confirmed: { type: "integer" },
            canceled: { type: "integer" },
            lateCanceled: { type: "integer" },
            rejected: { type: "integer" },
            noShows: { type: "integer" },
          },
        },
        conversions: {
          type: "object",
          properties: {
            count: { type: "integer" },
            ratePct: { type: "integer" },
            items: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  userId: { type: "integer" },
                  name: { type: "string" },
                  kind: { type: "string" },
                  planName: { type: "string" },
                  localDate: { type: "string" },
                  branchName: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Access Report Schema
// =============================================================================

export const accessReportSchema = {
  querystring: {
    type: "object",
    properties: {
      branchId: { type: "integer" },
      dateFrom: { type: "string", format: "date" },
      dateTo: { type: "string", format: "date" },
      search: { type: "string" },
      // Fase 204 (D-14): "wellhub" trae las visitas validadas Y las marcadas a mano.
      source: { type: "string", enum: ["qr", "manual", "wellhub"] },
      ...paginationQuerystring,
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        rows: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "integer" },
              checkedInAt: { type: "string" },
              memberName: { type: "string" },
              memberId: { type: "integer" },
              branchName: { type: "string" },
              source: {
                type: "string",
                enum: ["qr", "manual", "wellhub", "wellhub_manual"],
              },
              scheduleSlot: { type: ["string", "null"] },
            },
          },
        },
        total: { type: "integer" },
        page: { type: "integer" },
        limit: { type: "integer" },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Charge Report Schema
// =============================================================================

export const chargeReportSchema = {
  querystring: {
    type: "object",
    properties: {
      branchId: { type: "integer" },
      dateFrom: { type: "string", format: "date" },
      dateTo: { type: "string", format: "date" },
      search: { type: "string" },
      paymentMethod: {
        type: "string",
        enum: CHARGE_REPORT_PAYMENT_METHOD_ENUM,
      },
      ...paginationQuerystring,
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        rows: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "integer" },
              paymentDate: { type: "string" },
              memberName: { type: "string" },
              memberId: { type: "integer" },
              planName: { type: "string" },
              amount: { type: "number" },
              currency: { type: "string" },
              paymentMethod: {
                type: "string",
                enum: CHARGE_REPORT_PAYMENT_METHOD_ENUM,
              },
              recorderName: { type: "string" },
              voidedAt: { type: ["string", "null"] },
              chargeBranchName: { type: ["string", "null"] },
              memberBranchName: { type: "string" },
            },
          },
        },
        total: { type: "integer" },
        page: { type: "integer" },
        limit: { type: "integer" },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Expiring Report Schema
// =============================================================================

export const expiringReportSchema = {
  querystring: {
    type: "object",
    properties: {
      branchId: { type: "integer" },
      // Expiration date range (YYYY-MM-DD). When both are present the report
      // lists subscriptions whose end_date falls within [dateFrom, dateTo] and
      // daysWindow/includeExpired are ignored.
      dateFrom: { type: "string", format: "date" },
      dateTo: { type: "string", format: "date" },
      daysWindow: { type: "integer", minimum: 1 },
      includeExpired: { type: "boolean" },
      // When false/omitted, members who already have future coverage of the
      // same category (an active/paused/scheduled subscription ending after
      // the expiring one) are hidden — they already renewed, so they are not
      // a renewal target. Set true to surface them flagged.
      includeRenewed: { type: "boolean" },
    },
  },
  response: {
    200: {
      type: "array",
      items: {
        type: "object",
        properties: {
          userId: { type: "integer" },
          memberName: { type: "string" },
          branchId: { type: "integer" },
          branchName: { type: "string" },
          planName: { type: "string" },
          endDate: { type: "string" },
          daysRemaining: { type: "integer" },
          phone: { type: ["string", "null"] },
          currency: { type: "string" },
          hasFutureCoverage: { type: "boolean" },
        },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Inactive Report Schema
// =============================================================================

export const inactiveReportSchema = {
  querystring: {
    type: "object",
    properties: {
      branchId: { type: "integer" },
      daysThreshold: { type: "integer", minimum: 1 },
      maxDays: { type: "integer", minimum: 1 },
    },
  },
  response: {
    200: {
      type: "array",
      items: {
        type: "object",
        properties: {
          userId: { type: "integer" },
          memberName: { type: "string" },
          planName: { type: "string" },
          lastCheckIn: { type: ["string", "null"] },
          daysSinceCheckIn: { type: "integer" },
          phone: { type: ["string", "null"] },
          absentSince: { type: "string" },
          onePerWeek: { type: "boolean" },
          firstMonthDay: { type: ["integer", "null"] },
          messageCount: { type: "integer" },
          lastMessageAt: { type: ["string", "null"] },
          // Fase 228 (T-14): sin declararlo el serializador lo descarta.
          painPoint: { type: ["string", "null"] },
          // Observación (última nota de la ficha), como en Renovaciones.
          lastNote: {
            type: ["object", "null"],
            properties: {
              content: { type: "string" },
              createdAt: { type: "string" },
              authorName: { type: ["string", "null"] },
            },
          },
        },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// GET /inactive/pending-count — pelotita de ausentes sin contactar.
export const inactivePendingCountSchema = {
  response: {
    200: {
      type: "object",
      required: ["uncontacted"],
      properties: { uncontacted: { type: "integer" } },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// PATCH /inactive/:userId/followup — contador de mensajes del episodio actual.
// `absentSince` es el episodio que mostraba la pantalla: si el socio volvió,
// 409 en vez de anotar mensajes sobre una ausencia terminada.
export const inactiveFollowupPatchSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: { userId: { type: "integer", minimum: 1 } },
  },
  body: {
    type: "object",
    required: ["absentSince", "messageCount"],
    additionalProperties: false,
    properties: {
      absentSince: { type: "string", format: "date" },
      messageCount: { type: "integer", minimum: 0, maximum: 4 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        userId: { type: "integer" },
        absentSince: { type: "string" },
        messageCount: { type: "integer" },
        lastMessageAt: { type: ["string", "null"] },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    404: errorSchema,
    409: errorSchema,
    500: errorSchema,
  },
} as const;

// POST /inactive/:userId/notes — observación del seguimiento (nota de la
// ficha). Mismo cuerpo y respuesta que la nota de Renovaciones.
export const inactiveNoteSchema = {
  params: inactiveFollowupPatchSchema.params,
  body: renewalNoteCreateSchema.body,
  response: {
    201: renewalNoteCreateSchema.response[201],
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    404: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Trial Conversion Report Schema (Phase 102-07)
// =============================================================================

export const trialConversionReportSchema = {
  querystring: {
    type: "object",
    properties: {
      branchId: { type: "integer" },
      dateFrom: { type: "string", format: "date" },
      dateTo: { type: "string", format: "date" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["totals", "byBranch", "byHourSlot", "byShift", "pendingLeads"],
      properties: {
        totals: {
          type: "object",
          properties: {
            trialsCount: { type: "integer" },
            convertedCount: { type: "integer" },
            conversionRatePct: { type: "number" },
            medianDaysToConvert: { type: ["number", "null"] },
            revenueFromConverted: { type: "number" },
            revenuePerTrial: { type: "number" },
          },
        },
        byBranch: {
          type: "array",
          items: {
            type: "object",
            properties: {
              branchId: { type: "integer" },
              branchName: { type: "string" },
              trialsCount: { type: "integer" },
              convertedCount: { type: "integer" },
              conversionRatePct: { type: "number" },
            },
          },
        },
        byHourSlot: {
          type: "array",
          items: {
            type: "object",
            properties: {
              hour: { type: "string" },
              trialsCount: { type: "integer" },
              convertedCount: { type: "integer" },
              conversionRatePct: { type: "number" },
            },
          },
        },
        byShift: {
          type: "array",
          items: {
            type: "object",
            properties: {
              shift: { type: "string", enum: ["TM", "TT"] },
              trialsCount: { type: "integer" },
              convertedCount: { type: "integer" },
              conversionRatePct: { type: "number" },
            },
          },
        },
        pendingLeads: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              firstName: { type: "string" },
              lastName: { type: "string" },
              phone: { type: ["string", "null"] },
              branchId: { type: "integer" },
              branchName: { type: "string" },
              trialDate: { type: "string" },
              daysSinceTrial: { type: "integer" },
            },
          },
        },
      },
    },
    400: errorSchema,
  },
} as const;

// =============================================================================
// Export Schemas (same querystrings, binary response)
// =============================================================================

// =============================================================================
// Outstanding Balances Schema (CAJA-03 — Deudas / aging report)
// =============================================================================
//
// Phase 109-02. Querystring matches OutstandingBalancesFilters; response
// matches OutstandingBalancesResult. bucketTotals is intentionally typed as
// `object` (not a strict shape) because the value flips between flat
// BucketTotals (non-owner) and a per-currency keyed map (owner) per D-06.
// fast-json-stringify won't strip nested fields under `additionalProperties`
// by default for type:"object" with no `properties`, but to be safe we set
// additionalProperties:true so the per-currency keyed shape passes through.

export const outstandingBalancesSchema = {
  querystring: {
    type: "object",
    properties: {
      branchId: { type: "integer", minimum: 1 },
      // Owner-only override consumed by attachCountryScope; non-owners' value
      // is ignored by the hook (defense in depth per country-scope.ts).
      country: { type: "string", enum: ["AR", "ES"] },
      // balances.currency is varchar(3) ('ARS'|'EUR'). Schema permissive on
      // length (2-4) so future ISO 4217 additions don't require a migration
      // here.
      currency: { type: "string", minLength: 2, maxLength: 4 },
      search: { type: "string", maxLength: 100 },
      // Gestión de deudas (brief §4): estado (default 'activa' en el service),
      // promesa de pago, rangos de fecha (registro/devengo), fantasmas y orden.
      status: { type: "string", enum: ["activa", "cobrada", "incobrable"] },
      promise: { type: "string", enum: ["con", "sin", "vencida"] },
      registeredFrom: { type: "string", format: "date" },
      registeredTo: { type: "string", format: "date" },
      accruedFrom: { type: "string", format: "date" },
      accruedTo: { type: "string", format: "date" },
      minDaysSinceAttendance: { type: "integer", minimum: 1, maximum: 3650 },
      sortBy: {
        type: "string",
        enum: ["age", "amount", "lastAttendance", "membershipDays"],
      },
      sortDir: { type: "string", enum: ["asc", "desc"] },
      page: { type: "integer", minimum: 1 },
      limit: { type: "integer", minimum: 1, maximum: 200 },
    },
    additionalProperties: false,
  },
  response: {
    200: {
      type: "object",
      properties: {
        rows: {
          type: "array",
          items: {
            type: "object",
            properties: {
              memberId: { type: "integer" },
              memberName: { type: "string" },
              memberPhone: { type: ["string", "null"] },
              branchId: { type: ["integer", "null"] },
              branchName: { type: ["string", "null"] },
              targetKind: {
                type: "string",
                enum: ["subscription", "debt_balance"],
              },
              targetId: { type: "integer" },
              conceptLabel: { type: "string" },
              // Phase 153 (DEUDA-01/02/03) — enriched fields for "Por deuda".
              reasonLabel: { type: "string" },
              periodStart: { type: ["string", "null"] },
              periodEnd: { type: ["string", "null"] },
              registeredAt: { type: "string" },
              notes: { type: ["string", "null"] },
              amount: { type: "integer" },
              currency: { type: "string" },
              effectiveDate: { type: "string" },
              ageInDays: { type: "integer" },
              // Negativo = la membresía todavía no empezó; null = cobro suelto.
              membershipDays: { type: ["integer", "null"] },
              bucket: {
                type: "string",
                enum: ["0-5", "6-10", "11-15", "15+"],
              },
              // Gestión de deudas (brief §2) — sin estos campos acá,
              // fast-json-stringify los strippearía de la respuesta.
              balanceId: { type: "integer" },
              status: {
                type: "string",
                enum: ["activa", "cobrada", "incobrable"],
              },
              promisedPaymentDate: { type: ["string", "null"] },
              paymentMethod: { type: ["string", "null"] },
              managementNotes: { type: ["string", "null"] },
              lastAttendanceAt: { type: ["string", "null"] },
            },
          },
        },
        total: { type: "integer" },
        page: { type: "integer" },
        limit: { type: "integer" },
        // Owner: keyed by currency. Non-owner: flat per-bucket. Allow both.
        bucketTotals: { type: "object", additionalProperties: true },
        // Cobrable vs incobrable por moneda (brief §2.4).
        statusTotals: {
          type: "object",
          properties: {
            cobrable: { type: "object", additionalProperties: true },
            incobrable: { type: "object", additionalProperties: true },
          },
        },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

/**
 * PATCH /outstanding-balances/:balanceId/management — upsert de la capa de
 * gestión de una deuda (brief §2/§3). Body parcial: solo lo provisto se
 * actualiza; null explícito borra promesa/observaciones.
 */
export const debtManagementPatchSchema = {
  params: {
    type: "object",
    properties: {
      balanceId: { type: "integer", minimum: 1 },
    },
    required: ["balanceId"],
    additionalProperties: false,
  },
  body: {
    type: "object",
    properties: {
      status: { type: "string", enum: ["activa", "cobrada", "incobrable"] },
      promisedPaymentDate: { type: ["string", "null"], format: "date" },
      // null = volver a "sin elegir". `enum` con null porque ajv valida el
      // enum aparte del type.
      paymentMethod: {
        type: ["string", "null"],
        enum: [...DEBT_PAYMENT_METHODS, null],
      },
      notes: { type: ["string", "null"], maxLength: 2000 },
    },
    additionalProperties: false,
  },
  response: {
    200: {
      type: "object",
      properties: {
        balanceId: { type: "integer" },
        status: {
          type: "string",
          enum: ["activa", "cobrada", "incobrable"],
        },
        promisedPaymentDate: { type: ["string", "null"] },
        paymentMethod: { type: ["string", "null"] },
        notes: { type: ["string", "null"] },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    404: errorSchema,
    500: errorSchema,
  },
} as const;

/**
 * Phase 109-04 — Export schema for outstanding-balances. Mirrors the
 * listing querystring minus pagination (server returns full filtered
 * set in one .xlsx). Response is binary, so no `response: 200` schema.
 */
export const outstandingBalancesExportSchema = {
  querystring: {
    type: "object",
    properties: {
      branchId: { type: "integer", minimum: 1 },
      country: { type: "string", enum: ["AR", "ES"] },
      currency: { type: "string", minLength: 2, maxLength: 4 },
      search: { type: "string", maxLength: 100 },
      // Gestión de deudas (brief §4) — espeja el listado, sin paginación.
      status: { type: "string", enum: ["activa", "cobrada", "incobrable"] },
      promise: { type: "string", enum: ["con", "sin", "vencida"] },
      registeredFrom: { type: "string", format: "date" },
      registeredTo: { type: "string", format: "date" },
      accruedFrom: { type: "string", format: "date" },
      accruedTo: { type: "string", format: "date" },
      minDaysSinceAttendance: { type: "integer", minimum: 1, maximum: 3650 },
      sortBy: {
        type: "string",
        enum: ["age", "amount", "lastAttendance", "membershipDays"],
      },
      sortDir: { type: "string", enum: ["asc", "desc"] },
    },
    additionalProperties: false,
  },
  response: {
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Expired Members Schema (DEUDA-04 — "Vencidos" tab, Phase 153-02)
// =============================================================================
//
// Members whose plan expired within the last 60 days without renewing (D-05).
// Renewal leads, NOT debts — the row carries NO amount/currency (D-06). Mirrors
// outstandingBalancesSchema's querystring (minus currency) and paginated shape.

export const expiredMembersSchema = {
  querystring: {
    type: "object",
    properties: {
      branchId: { type: "integer", minimum: 1 },
      // Owner-only override consumed by attachCountryScope; non-owners' value
      // is ignored by the hook (defense in depth per country-scope.ts).
      country: { type: "string", enum: ["AR", "ES"] },
      search: { type: "string", maxLength: 100 },
      page: { type: "integer", minimum: 1 },
      limit: { type: "integer", minimum: 1, maximum: 200 },
    },
    additionalProperties: false,
  },
  response: {
    200: {
      type: "object",
      properties: {
        rows: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              memberName: { type: "string" },
              memberPhone: { type: ["string", "null"] },
              planName: { type: "string" },
              expiryDate: { type: "string" },
              daysOverdue: { type: "integer" },
            },
          },
        },
        total: { type: "integer" },
        page: { type: "integer" },
        limit: { type: "integer" },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Trial Sessions Report Schema (Phase 114-05)
// =============================================================================
//
// One row per lead (D-03 / D-42 / D-43). Listing endpoint is paginated;
// export endpoint shares the same filters minus pagination and returns
// binary CSV (response schema omitted on purpose).
//
// `leadStatus` is multi-value: accepted as a single string OR an array of
// strings via JSON Schema `anyOf` (the existing reports module uses Fastify's
// default AJV configuration; AJV's array coercion via `coerceTypes: 'array'`
// is not enabled here, so we accept both shapes explicitly).
//
// `gestionaUserId` (D-44): the schema accepts the value. The route handler
// silently strips it when the caller is not owner — schema-level rejection
// would leak the existence of an owner-only filter to non-owners.
//
// Row sub-objects use `additionalProperties: true` on `createdBy` so
// fast-json-stringify does not silently strip the `userId` / `name` fields
// (mirrors the Plan 106-04 SUMMARY note).

const TRIAL_SESSION_STATUS_VALUES = [
  "agendada",
  "asistio",
  "no_asistio",
  "reagendada",
  "ganada",
  "perdida",
] as const;

const trialSessionsQuerystringProps = {
  branchId: { type: "integer", minimum: 1 },
  country: { type: "string", enum: ["AR", "ES"] },
  dateFrom: { type: "string", format: "date" },
  dateTo: { type: "string", format: "date" },
  leadStatus: {
    anyOf: [
      { type: "string", enum: ["en_seguimiento", "ganado", "perdido"] },
      {
        type: "array",
        items: {
          type: "string",
          enum: ["en_seguimiento", "ganado", "perdido"],
        },
      },
    ],
  },
  attended: { type: "string", enum: ["true", "false", "pending"] },
  shift: { type: "string", enum: ["TM", "TT"] },
  gestionaUserId: { type: "integer", minimum: 1 },
  daysWithoutConvertingMin: { type: "integer", minimum: 0 },
  search: { type: "string", maxLength: 100 },
  leadStatusSource: { type: "string", enum: ["auto", "manual"] },
  origin: { type: "string", enum: ["app", "admin"] },
  pendingFollowup: { type: "boolean" },
  // Cadencia de mensajes (brief Nacho, 2026-09-26).
  sessionStatus: {
    anyOf: [
      { type: "string", enum: TRIAL_SESSION_STATUS_VALUES },
      {
        type: "array",
        items: { type: "string", enum: TRIAL_SESSION_STATUS_VALUES },
      },
    ],
  },
  pendingThisShift: { type: "boolean" },
} as const;

const trialRescheduleLinkedSessionSchema = {
  type: "object",
  properties: {
    bookingId: { type: "integer" },
    date: { type: "string" },
    startTime: { type: "string" },
    branchName: { type: "string" },
  },
} as const;

const trialSessionsRowSchema = {
  type: "object",
  properties: {
    bookingId: { type: "integer" },
    userId: { type: "integer" },
    lead: { type: "string" },
    bookingDate: { type: "string" },
    bookingCreatedAt: { type: "string" },
    startTime: { type: "string" },
    branchId: { type: "integer" },
    branchName: { type: "string" },
    attended: {
      anyOf: [{ type: "string", enum: ["si", "no"] }, { type: "null" }],
    },
    leadStatus: {
      anyOf: [
        {
          type: "string",
          enum: ["en_seguimiento", "ganado", "perdido"],
        },
        { type: "null" },
      ],
    },
    leadStatusEffective: {
      type: "string",
      enum: ["en_seguimiento", "ganado", "perdido"],
    },
    createdBy: {
      anyOf: [
        {
          type: "object",
          properties: {
            userId: { type: "integer" },
            name: { type: "string" },
          },
          additionalProperties: true,
        },
        { type: "null" },
      ],
    },
    leadNotes: { type: ["string", "null"] },
    purchasedPlanId: { type: ["integer", "null"] },
    purchasedPlanName: { type: ["string", "null"] },
    shift: { type: "string", enum: ["TM", "TT"] },
    period: { type: "string" },
    weekRange: { type: "string" },
    daysSinceTrial: { type: "integer" },
    converted: { type: "boolean" },
    reschedules: { type: "integer" },
    leadStatusSource: {
      anyOf: [{ type: "string", enum: ["auto", "manual"] }, { type: "null" }],
    },
    phone: { type: ["string", "null"] },
    origin: { type: "string", enum: ["app", "admin"] },
    followupStartedAt: { type: ["string", "null"] },
    // Cadencia de mensajes (brief Nacho, 2026-09-26).
    sessionStatus: { type: "string", enum: TRIAL_SESSION_STATUS_VALUES },
    followup: {
      anyOf: [
        {
          type: "object",
          properties: {
            lastMessage: {
              anyOf: [
                {
                  type: "object",
                  properties: {
                    code: {
                      type: "string",
                      enum: ["M1", "M2a", "M2b", "M3a", "M3b"],
                    },
                    sentAt: { type: "string" },
                    sentBy: {
                      anyOf: [
                        {
                          type: "object",
                          properties: {
                            userId: { type: "integer" },
                            name: { type: "string" },
                          },
                          additionalProperties: true,
                        },
                        { type: "null" },
                      ],
                    },
                  },
                  additionalProperties: true,
                },
                { type: "null" },
              ],
            },
            m2Kind: {
              anyOf: [
                { type: "string", enum: ["venta", "reagenda"] },
                { type: "null" },
              ],
            },
            respondedAt: { type: ["string", "null"] },
            respondedBy: {
              anyOf: [
                {
                  type: "object",
                  properties: {
                    userId: { type: "integer" },
                    name: { type: "string" },
                  },
                  additionalProperties: true,
                },
                { type: "null" },
              ],
            },
            lostReason: {
              anyOf: [
                {
                  type: "string",
                  enum: [
                    "no_responde",
                    "precio",
                    "horario",
                    "distancia",
                    "otro",
                  ],
                },
                { type: "null" },
              ],
            },
            lostNote: { type: ["string", "null"] },
          },
          additionalProperties: true,
        },
        { type: "null" },
      ],
    },
    nextAction: {
      anyOf: [
        {
          type: "object",
          properties: {
            code: { type: "string", enum: ["M1", "M2a", "M2b", "M3a", "M3b"] },
            dueAt: { type: "string" },
            windowEnd: { type: ["string", "null"] },
            status: { type: "string", enum: ["upcoming", "due", "overdue"] },
          },
          additionalProperties: true,
        },
        { type: "null" },
      ],
    },
    phoneE164: { type: ["string", "null"] },
    rescheduledTo: {
      anyOf: [trialRescheduleLinkedSessionSchema, { type: "null" }],
    },
    rescheduledFrom: {
      anyOf: [trialRescheduleLinkedSessionSchema, { type: "null" }],
    },
    rescheduleDepth: { type: "integer" },
    canReschedule: { type: "boolean" },
  },
} as const;

const trialSessionKpisSchema = {
  type: "object",
  properties: {
    pendingThisShift: { type: "integer" },
    reservations: { type: "integer" },
    attended: { type: "integer" },
    purchased: { type: "integer" },
    attendanceRate: { type: ["number", "null"] },
    closeRate: { type: ["number", "null"] },
    totalConversionRate: { type: ["number", "null"] },
  },
} as const;

export const trialSessionsReportSchema = {
  querystring: {
    type: "object",
    properties: {
      ...trialSessionsQuerystringProps,
      page: { type: "integer", minimum: 1 },
      limit: { type: "integer", minimum: 1, maximum: 200 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        rows: {
          type: "array",
          items: trialSessionsRowSchema,
        },
        total: { type: "integer" },
        page: { type: "integer" },
        limit: { type: "integer" },
        kpis: trialSessionKpisSchema,
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

export const trialSessionsExportSchema = {
  querystring: {
    type: "object",
    properties: trialSessionsQuerystringProps,
  },
  response: {
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Cadencia de mensajes — PATCH de followup + franjas por sede (2026-09-26)
// =============================================================================

export const trialFollowupUpdateSchema = {
  params: {
    type: "object",
    required: ["bookingId"],
    properties: { bookingId: { type: "integer" } },
  },
  body: {
    type: "object",
    required: ["action"],
    properties: {
      action: {
        type: "object",
        required: ["type"],
        properties: {
          type: {
            type: "string",
            enum: ["mark_sent", "unmark_sent", "responded", "lost"],
          },
          code: { type: "string", enum: ["M1", "M2a", "M2b", "M3a", "M3b"] },
          value: { type: "boolean" },
          reason: {
            type: "string",
            enum: ["no_responde", "precio", "horario", "distancia", "otro"],
          },
          note: { type: ["string", "null"], maxLength: 500 },
        },
      },
    },
  },
  response: {
    200: trialSessionsRowSchema,
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    404: errorSchema,
    409: errorSchemaWithCode,
    500: errorSchema,
  },
} as const;

const trialShiftsRowSchema = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    branchName: { type: "string" },
    morningStart: { type: "string" },
    morningEnd: { type: "string" },
    afternoonStart: { type: "string" },
    afternoonEnd: { type: "string" },
  },
} as const;

export const trialShiftsListSchema = {
  response: {
    200: { type: "array", items: trialShiftsRowSchema },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

export const trialShiftsUpdateSchema = {
  params: {
    type: "object",
    required: ["branchId"],
    properties: { branchId: { type: "integer" } },
  },
  body: {
    type: "object",
    properties: {
      morningStart: { type: "string", pattern: "^\\d{2}:\\d{2}(:\\d{2})?$" },
      morningEnd: { type: "string", pattern: "^\\d{2}:\\d{2}(:\\d{2})?$" },
      afternoonStart: { type: "string", pattern: "^\\d{2}:\\d{2}(:\\d{2})?$" },
      afternoonEnd: { type: "string", pattern: "^\\d{2}:\\d{2}(:\\d{2})?$" },
    },
  },
  response: {
    200: trialShiftsRowSchema,
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    404: errorSchema,
    500: errorSchema,
  },
} as const;

export const accessExportSchema = {
  querystring: accessReportSchema.querystring,
} as const;

export const chargeExportSchema = {
  querystring: chargeReportSchema.querystring,
} as const;

export const expiringExportSchema = {
  querystring: expiringReportSchema.querystring,
} as const;

export const inactiveExportSchema = {
  querystring: inactiveReportSchema.querystring,
} as const;

// =============================================================================
// Multibranch reassignments history (mig 0334)
// =============================================================================

const multibranchReassignmentsProps = {
  // Ventana en meses hacia atrás (default 12 en el handler).
  months: { type: "integer", minimum: 1, maximum: 24 },
} as const;

export const multibranchReassignmentsSchema = {
  querystring: {
    type: "object",
    properties: multibranchReassignmentsProps,
    additionalProperties: false,
  },
  response: {
    200: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "integer" },
          memberId: { type: "integer" },
          memberName: { type: "string" },
          fromBranchId: { type: ["integer", "null"] },
          fromBranchName: { type: ["string", "null"] },
          toBranchId: { type: "integer" },
          toBranchName: { type: "string" },
          toBranchAttendances: { type: "integer" },
          totalAttendances: { type: "integer" },
          source: { type: "string", enum: ["cron", "backfill"] },
          reassignedAt: { type: "string" },
        },
      },
    },
    400: errorSchema,
    403: errorSchema,
  },
} as const;

// Export a Excel del histórico: respuesta binaria (XLSX), sin schema de
// respuesta. `month` (AAAA-MM) acota el libro a ese mes; sin él, Total + una
// hoja por mes.
export const multibranchReassignmentsExportSchema = {
  querystring: {
    type: "object",
    properties: {
      ...multibranchReassignmentsProps,
      month: { type: "string", pattern: "^\\d{4}-(0[1-9]|1[0-2])$" },
    },
    additionalProperties: false,
  },
} as const;
