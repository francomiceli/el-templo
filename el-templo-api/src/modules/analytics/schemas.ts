/**
 * Fastify JSON schemas for Analytics API request/response validation.
 */

// =============================================================================
// Shared fragments
// =============================================================================

const errorSchema = {
  type: "object",
  properties: {
    error: { type: "string" },
    message: { type: "string" },
    // 2026-09-09: los 403 BRANCH_OUT_OF_SCOPE / 400 BRANCH_REQUIRED de
    // `enforceBranchScope` (rol `admin_sede`) traen `code` — sin esta propiedad
    // Fastify lo descarta al serializar contra este schema y el frontend/tests
    // no pueden matchear el código exacto (mismo gap que finance, ver
    // test/admin-sede-scope.test.ts).
    code: { type: "string" },
  },
} as const;

const analyticsQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
  },
} as const;

const trendSchema = {
  type: "object",
  properties: {
    direction: { type: "string", enum: ["up", "down", "flat"] },
    percentage: { type: "number" },
  },
} as const;

const kpiValueSchema = {
  type: "object",
  properties: {
    value: { type: "number" },
    trend: trendSchema,
  },
} as const;

// KPI de activos con desglose (paga vs staff/bonificada/solo-pase). Los 4
// baldes suman `totalActive` (= "Activos" del listado de Miembros).
const activeMembersKpiSchema = {
  type: "object",
  properties: {
    value: { type: "number" },
    trend: trendSchema,
    breakdown: {
      type: "object",
      properties: {
        paying: { type: "integer" },
        staff: { type: "integer" },
        bonificada: { type: "integer" },
        onlyEspecial: { type: "integer" },
        totalActive: { type: "integer" },
      },
    },
    // Visitantes Wellhub del período sin membresía vigente (fuera del valor).
    wellhubVisitors: { type: "integer" },
  },
} as const;

// Phase 117 D-05: monetary KPI split per currency (ARS/EUR never summed).
const monetaryKpiByCurrencySchema = {
  type: "object",
  properties: {
    ARS: kpiValueSchema,
    EUR: kpiValueSchema,
  },
} as const;

// Phase 117 D-05: a pair of revenue totals keyed by currency.
const revenueByCurrencySchema = {
  type: "object",
  properties: {
    ARS: { type: "number" },
    EUR: { type: "number" },
  },
} as const;

// =============================================================================
// KPI Schema
// =============================================================================

export const kpiSchema = {
  querystring: analyticsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        activeMembers: activeMembersKpiSchema,
        monthlyRevenue: monetaryKpiByCurrencySchema,
        dailyAttendanceAvg: kpiValueSchema,
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Member Analytics Schema
// =============================================================================

export const memberAnalyticsSchema = {
  querystring: analyticsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        newMembers: { type: "integer" },
        churnedMembers: { type: "integer" },
        retentionRate: { type: "number" },
        planDistribution: {
          type: "array",
          items: {
            type: "object",
            properties: {
              planName: { type: "string" },
              country: { type: "string" },
              count: { type: "integer" },
            },
          },
        },
        attentionList: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              firstName: { type: ["string", "null"] },
              lastName: { type: ["string", "null"] },
              planName: { type: "string" },
              phone: { type: ["string", "null"] },
              // Phase 117 D-14: 'overdue' added alongside 'expiring'.
              type: { type: "string", enum: ["expiring", "overdue"] },
              daysUntilExpiry: { type: ["integer", "null"] },
              daysOverdue: { type: ["integer", "null"] },
              // Phase 117 D-16/D-17: fast-json-stringify STRIPS undeclared
              // fields — these MUST be declared or yaPago/segment vanish from
              // the wire (lesson Phase 106-04/109-02).
              yaPago: { type: "boolean" },
              segment: {
                type: ["string", "null"],
                enum: ["optima", "regular", "alerta", "ausente", null],
              },
            },
          },
        },
        // Phase 117 D-15: operational renewal rate 7/14/30.
        renewalRate: {
          type: "object",
          properties: {
            last7: { type: "integer" },
            last14: { type: "integer" },
            last30: { type: "integer" },
          },
        },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Attendance Analytics Schema
// =============================================================================

export const attendanceAnalyticsSchema = {
  querystring: analyticsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        dailyCheckins: {
          type: "array",
          items: {
            type: "object",
            properties: {
              date: { type: "string" },
              count: { type: "integer" },
            },
          },
        },
        peakHoursHeatmap: {
          type: "array",
          items: {
            type: "object",
            properties: {
              dayOfWeek: { type: "integer" },
              hour: { type: "integer" },
              averageOccupancy: { type: "number" },
            },
          },
        },
        slotOccupancy: {
          type: "array",
          items: {
            type: "object",
            properties: {
              scheduleId: { type: "integer" },
              activityName: { type: "string" },
              dayOfWeek: { type: "integer" },
              startTime: { type: "string" },
              averageOccupancy: { type: "number" },
            },
          },
        },
        noShowRate: { type: "number" },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Attendance Metrics Schemas (Phase 117 D-11 / D-13)
// =============================================================================

// GET /attendance/unique-members — { last7, last14, last30 }
export const uniqueMembersSchema = {
  querystring: analyticsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        last7: { type: "integer" },
        last14: { type: "integer" },
        last30: { type: "integer" },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// GET /attendance/checkin-adoption — array of per-branch rows
export const checkInAdoptionSchema = {
  querystring: analyticsQuerystring,
  response: {
    200: {
      type: "array",
      items: {
        type: "object",
        properties: {
          branchId: { type: "integer" },
          branchName: { type: "string" },
          confirmados: { type: "integer" },
          conCheckin: { type: "integer" },
          ratio: { type: "number" },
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
// Engagement Schema (Phase 117 D-12)
// =============================================================================

// GET /engagement — { counts: SegmentCounts, nominalList: EngagementMember[] }
export const engagementSchema = {
  querystring: analyticsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        counts: {
          type: "object",
          properties: {
            optima: { type: "integer" },
            regular: { type: "integer" },
            alerta: { type: "integer" },
            ausente: { type: "integer" },
            sinSegmento: { type: "integer" },
          },
        },
        nominalList: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              firstName: { type: ["string", "null"] },
              lastName: { type: ["string", "null"] },
              planName: { type: ["string", "null"] },
              phone: { type: ["string", "null"] },
              segment: { type: "string", enum: ["alerta", "ausente"] },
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
// Retention Schema (Phase 118 D-04/D-05/D-06)
// =============================================================================

// Querystring extends the shared analytics querystring with an optional plan
// filter (follow-up): exact match on subscriptions.plan_id. Absent → no filter.
const retentionQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
    planId: { type: "integer" },
  },
} as const;

// GET /retention — cohorts of plan cycles + cycle distribution.
export const retentionSchema = {
  querystring: retentionQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        cohorts: {
          type: "array",
          items: {
            type: "object",
            properties: {
              cohort: { type: "string" },
              size: { type: "integer" },
              cycleRetention: {
                type: "array",
                items: { type: "number" },
              },
            },
          },
        },
        maxCycle: { type: "integer" },
        cycleDistribution: {
          type: "object",
          properties: {
            ciclo1: { type: "integer" },
            ciclo2: { type: "integer" },
            ciclo3plus: { type: "integer" },
          },
        },
        invalidWindowSubs: { type: "integer" },
        availablePlans: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "integer" },
              name: { type: "string" },
              durationDays: { type: ["integer", "null"] },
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
// Funnel Schema (Phase 118 D-01/D-03)
// =============================================================================

// Querystring extends the shared analytics querystring with an optional
// entry-origin segment (funnel follow-up). `all` (or absent) = classic 3-stage
// funnel; `directo`/`freemium` = 2-stage prueba → activo by trial origin;
// `wellhub` (Fase 204) = 2-stage Wellhub → socio.
const funnelQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
    entryOrigin: {
      type: "string",
      enum: ["all", "directo", "freemium", "wellhub"],
    },
  },
} as const;

// GET /funnel — conversion funnel freemium → prueba → activo by cohort. Medians
// are nullable integers (null when a cohort had no converters — never NaN).
export const funnelSchema = {
  querystring: funnelQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        cohorts: {
          type: "array",
          items: {
            type: "object",
            properties: {
              cohortMonth: { type: "string" },
              size: { type: "integer" },
              toPruebaPct: { type: "number" },
              toActivoPct: { type: "number" },
              medianDaysFreemiumToPrueba: { type: ["number", "null"] },
              medianDaysPruebaToActivo: { type: ["number", "null"] },
            },
          },
        },
        entryOrigin: {
          type: "string",
          enum: ["all", "directo", "freemium", "wellhub"],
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
// Advanced Finance Schema (Phase 118 D-07/D-08)
// =============================================================================

// A per-month series item carrying both currencies (never summed).
const monthlyByCurrencyItem = {
  type: "object",
  properties: {
    month: { type: "string" },
    ARS: { type: "number" },
    EUR: { type: "number" },
  },
} as const;

// GET /advanced-finance — caja + devengado prorrateado + ARPU, por moneda.
export const advancedFinanceSchema = {
  querystring: analyticsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        cashTrend: { type: "array", items: monthlyByCurrencyItem },
        accruedTrend: { type: "array", items: monthlyByCurrencyItem },
        arpu: { type: "array", items: monthlyByCurrencyItem },
        excludedInvalidWindow: { type: "integer" },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Ticket promedio Schema (Phase 120 Block 6 — TICKET-01..04)
// =============================================================================

// CRITICAL (lesson 106-04/109-02, schemas.ts:119-121): fast-json-stringify STRIPS
// any field not declared here — every ticket field below (incl. the cohort split,
// nullable discount/average fields, and excludedNoLink) MUST be declared or it
// vanishes from the wire.

// A `{ average, n }` cohort figure; `average` is nullable (null when empty cohort).
const ticketCohortAverageSchema = {
  type: "object",
  properties: {
    average: { type: ["number", "null"] },
    n: { type: "integer" },
  },
} as const;

// The list-price vs discounted/customized split.
const ticketCohortSplitSchema = {
  type: "object",
  properties: {
    listPrice: ticketCohortAverageSchema,
    discounted: ticketCohortAverageSchema,
  },
} as const;

// The `{ nominal, percentage, n }` envelope (FUND-02) used for every ticket figure.
const ticketMetricShapeSchema = {
  type: "object",
  properties: {
    nominal: { type: "number" },
    percentage: { type: "number" },
    n: { type: "integer" },
  },
} as const;

// One per-currency block: global + cohorts + zero + discount + breakdowns.
const ticketCurrencyBlockSchema = {
  type: "object",
  properties: {
    global: ticketMetricShapeSchema,
    globalCohorts: ticketCohortSplitSchema,
    zeroCount: { type: "integer" },
    zeroPct: { type: "number" },
    discountMean: { type: ["number", "null"] },
    discountMedian: { type: ["number", "null"] },
    perPlan: {
      type: "array",
      items: {
        type: "object",
        properties: {
          planName: { type: "string" },
          country: { type: "string" },
          durationTier: {
            type: ["string", "null"],
            enum: ["monthly", "long_term", null],
          },
          ticket: ticketMetricShapeSchema,
          discountMean: { type: ["number", "null"] },
          discountMedian: { type: ["number", "null"] },
          zeroCount: { type: "integer" },
          zeroPct: { type: "number" },
          cohorts: ticketCohortSplitSchema,
        },
      },
    },
    byBranch: {
      type: "array",
      items: {
        type: "object",
        properties: {
          branchName: { type: "string" },
          ticket: ticketMetricShapeSchema,
          discountMean: { type: ["number", "null"] },
          discountMedian: { type: ["number", "null"] },
        },
      },
    },
    byDuration: {
      type: "array",
      items: {
        type: "object",
        properties: {
          durationTier: { type: "string", enum: ["monthly", "long_term"] },
          ticket: ticketMetricShapeSchema,
        },
      },
    },
  },
} as const;

// Local querystring extension (Phase 132 D-10): adds the optional `planId` plan
// INPUT filter to the shared analytics querystring WITHOUT mutating the shared
// const (ticket otherwise reuses analyticsQuerystring). `planId` is an integer →
// a non-integer value is rejected with 400 before the service (T-132-02).
// branchId/dateFrom/dateTo carry over.
const ticketQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
    planId: { type: "integer" },
  },
} as const;

// GET /ticket — per-currency ticket from linked price_paid, cohort split,
// excludedNoLink. ADMIN_ROLES-only (gestion gets 403). errorSchema covers
// 400/401/403/500.
export const ticketSchema = {
  querystring: ticketQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        byCurrency: {
          type: "object",
          properties: {
            ARS: ticketCurrencyBlockSchema,
            EUR: ticketCurrencyBlockSchema,
          },
        },
        historicalFallbackCount: { type: "integer" },
        excludedNoLink: { type: "integer" },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Churn de no renovación Schema (Phase 121 Block 1 — CHURN-01..06)
// =============================================================================

// Local querystring extension (T-121-04): adds the `window` param to the shared
// analytics querystring WITHOUT mutating the shared const. `window` is an integer
// bounded 1..365 so a malformed / oversized N is rejected before it reaches the
// service. branchId/dateFrom/dateTo carry over from analyticsQuerystring.
const churnQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
    window: { type: "integer", minimum: 1, maximum: 365 },
    // Phase 132 D-10: optional plan INPUT filter (T-132-02 — non-integer → 400).
    planId: { type: "integer" },
  },
} as const;

// The canonical `{ nominal, percentage, n }` envelope (FUND-02 / metric-shape.ts).
// Declared here so every churn MetricShape on the wire is fully described
// (fast-json-stringify STRIPS undeclared fields).
const churnMetricShapeSchema = {
  type: "object",
  properties: {
    nominal: { type: "integer" },
    percentage: { type: "number" },
    n: { type: "integer" },
  },
} as const;

// One multi-N comparative column / the official window result.
const churnWindowResultSchema = {
  type: "object",
  properties: {
    windowDays: { type: "integer" },
    churn: churnMetricShapeSchema,
  },
} as const;

// GET /churn — person-based churn (CHURN-01) with the official window, multi-N
// comparison (5/10/15), enGracia, monthly provisional series, and 4-axis
// breakdowns. ADMIN_ROLES-only (gestion gets 403). errorSchema covers
// 400/401/403/500.
export const churnSchema = {
  querystring: churnQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        window: churnWindowResultSchema,
        comparison: {
          type: "array",
          items: churnWindowResultSchema,
        },
        enGracia: { type: "integer" },
        series: {
          type: "array",
          items: {
            type: "object",
            properties: {
              bucket: { type: "string" },
              churn: churnMetricShapeSchema,
              provisional: { type: "boolean" },
            },
          },
        },
        breakdowns: {
          type: "array",
          items: {
            type: "object",
            properties: {
              axis: {
                type: "string",
                enum: ["branch", "country", "duration", "plan"],
              },
              key: { type: "string" },
              churn: churnMetricShapeSchema,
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
// Member flows (altas vs bajas) + detalle de bajas — pedido staff 2026-07-10
// =============================================================================

// Shared querystring: same shape as churn minus planId (flows are not
// plan-filtered — the tab shows the whole gym's movement).
const memberFlowsQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
    window: { type: "integer", minimum: 1, maximum: 365 },
  },
} as const;

export const memberFlowsSchema = {
  querystring: memberFlowsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        windowDays: { type: "integer" },
        series: {
          type: "array",
          items: {
            type: "object",
            properties: {
              bucket: { type: "string" },
              altas: { type: "integer" },
              bajas: { type: "integer" },
              bajasEnGracia: { type: "integer" },
              bajasProvisional: { type: "boolean" },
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

// One churned member row (ficha context). Declared in full — fast-json-stringify
// strips undeclared fields.
const churnedMemberRowSchema = {
  type: "object",
  properties: {
    userId: { type: "integer" },
    firstName: { type: "string" },
    lastName: { type: "string" },
    phone: { type: ["string", "null"] },
    branchName: { type: "string" },
    planName: { type: "string" },
    pricePaid: { type: "integer" },
    currency: { type: "string" },
    memberSince: { type: "string" },
    tenureMonths: { type: "integer" },
    membershipsPaid: { type: "integer" },
    lastEndDate: { type: "string" },
    endedByCancellation: { type: "boolean" },
    returnedOn: { type: ["string", "null"] },
    followupStatus: { type: ["string", "null"] },
    followupReason: { type: ["string", "null"] },
    followupNote: { type: ["string", "null"] },
    followupReturnDate: { type: ["string", "null"] },
  },
} as const;

export const churnedMembersSchema = {
  querystring: memberFlowsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        members: { type: "array", items: churnedMemberRowSchema },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// Export variant: binary XLSX response — no response schema (the reply is a
// buffer, mirrors the reports module's export endpoints).
export const churnedMembersExportSchema = {
  querystring: memberFlowsQuerystring,
} as const;

// =============================================================================
// Especiales Schema (Phase 162-03 — REP-01 / D-04 / D-05)
// =============================================================================

// `month` (YYYY-MM) es obligatorio y validado por pattern ANTES del service
// (T-162-03-04: no llega string arbitrario al armado del rango). branchId
// opcional para acotar por sede.
const especialesQuerystring = {
  type: "object",
  required: ["month"],
  properties: {
    month: { type: "string", pattern: "^\\d{4}-\\d{2}$" }, // YYYY-MM
    branchId: { type: "integer" },
  },
} as const;

const especialActivityRowSchema = {
  type: "object",
  properties: {
    activityId: { type: "integer" },
    activityName: { type: "string" },
    socioCount: { type: "integer" },
    externoCount: { type: "integer" },
    total: { type: "integer" },
  },
} as const;

export const especialesSchema = {
  querystring: especialesQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        month: { type: "string" },
        kpis: {
          type: "object",
          properties: {
            sociosActivos: { type: "integer" },
            externosActivos: { type: "integer" },
          },
        },
        rows: { type: "array", items: especialActivityRowSchema },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// Export variant: binary XLSX response — no response schema (buffer reply).
export const especialesExportSchema = {
  querystring: especialesQuerystring,
} as const;

// =============================================================================
// Frecuencia de asistencia Schema (Phase 123 Block 4 — FREQ-01..04)
// =============================================================================

// Reusable `{ nominal, percentage, n }` envelope for frequency band counts
// (FUND-02 / metric-shape.ts). Declared so every MetricShape on the wire is
// fully described (fast-json-stringify STRIPS undeclared fields).
const frequencyMetricShapeSchema = {
  type: "object",
  properties: {
    nominal: { type: "integer" },
    percentage: { type: "number" },
    n: { type: "integer" },
  },
} as const;

// The four frequency bands.
const frequencyBandEnum = {
  type: "string",
  enum: ["inactivo", "bajo", "medio", "alto"],
} as const;

// Local querystring extension (Phase 132 D-10): adds the optional `planId`
// (plan INPUT filter) and `turno` (shift INPUT filter, mañana/tarde only) to the
// shared analytics querystring WITHOUT mutating the shared const. `planId` is an
// integer; `turno` enum EXCLUDES "otro" (not a selectable input — T-132-03). A
// malformed planId/turno is rejected with 400 before the service (T-132-06).
// branchId/dateFrom/dateTo carry over.
const frequencyQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
    planId: { type: "integer" },
    turno: { type: "string", enum: ["manana", "tarde"] },
  },
} as const;

// GET /frequency — visits/week bands, distribution (incl. active-0-visits),
// cooling-down list (band drop + % variación), reused per-branch check-in
// adoption, and 4-axis breakdowns. Accepts planId + turno INPUT filters (D-10)
// AND-ed after scope. ADMIN_ROLES-only (gestion gets 403). errorSchema covers
// 400/401/403/500. EVERY field declared.
export const frequencySchema = {
  querystring: frequencyQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        distribution: {
          type: "array",
          items: {
            type: "object",
            properties: {
              band: frequencyBandEnum,
              count: frequencyMetricShapeSchema,
            },
          },
        },
        coolingDown: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              // PII enrichment (Phase 132 D-12): name+phone so the cooling-down
              // list is export-ready in one call. fast-json-stringify STRIPS
              // undeclared fields → both MUST be declared here. phone is
              // ["string","null"] (null-safe, never NaN on the wire).
              name: { type: "string" },
              phone: { type: ["string", "null"] },
              currentBand: frequencyBandEnum,
              priorBand: frequencyBandEnum,
              pctVariacion: { type: ["number", "null"] },
            },
          },
        },
        checkInAdoption: {
          type: "array",
          items: {
            type: "object",
            properties: {
              branchId: { type: "integer" },
              branchName: { type: "string" },
              confirmados: { type: "integer" },
              conCheckin: { type: "integer" },
              ratio: { type: "number" },
            },
          },
        },
        breakdowns: {
          type: "array",
          items: {
            type: "object",
            properties: {
              axis: {
                type: "string",
                enum: ["branch", "country", "duration", "plan"],
              },
              key: { type: "string" },
              band: frequencyBandEnum,
              count: frequencyMetricShapeSchema,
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
// Funnel de sesiones de prueba Schema (Phase 123 Block 3 — FUNNEL-01..05)
// =============================================================================

// Local querystring extension (T-123-08): adds the `window` (attribution window)
// param to the shared analytics querystring WITHOUT mutating the shared const,
// mirroring churnQuerystring. `window` is an integer bounded 1..365 so a
// malformed / oversized N is rejected before it reaches the service. The bounded
// value reaches the predicate as a SERVICE-controlled typed integer.
// branchId/dateFrom/dateTo carry over from analyticsQuerystring.
const trialFunnelQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
    window: { type: "integer", minimum: 1, maximum: 365 },
    // Phase 132 D-10: optional plan INPUT filter (plan BOUGHT axis, D-123-09) +
    // turno INPUT filter. `turno` enum EXCLUDES "otro" (not a selectable input —
    // T-132-03); a malformed planId/turno is rejected with 400 (T-132-02).
    planId: { type: "integer" },
    turno: { type: "string", enum: ["manana", "tarde"] },
  },
} as const;

// The canonical `{ nominal, percentage, n }` envelope (FUND-02 / metric-shape.ts),
// declared so every funnel MetricShape on the wire is fully described
// (fast-json-stringify STRIPS undeclared fields).
const trialFunnelMetricShapeSchema = {
  type: "object",
  properties: {
    nominal: { type: "integer" },
    percentage: { type: "number" },
    n: { type: "integer" },
  },
} as const;

// The three cascade counts (reservaron/asistieron/compraron — D-123-08/07/09).
const trialFunnelCountsSchema = {
  type: "object",
  properties: {
    reservaron: { type: "integer" },
    asistieron: { type: "integer" },
    compraron: { type: "integer" },
  },
} as const;

// The three cascade rates (tasa_show / tasa_cierre / punta_a_punta — D-123-11).
const trialFunnelRatesSchema = {
  type: "object",
  properties: {
    tasaShow: trialFunnelMetricShapeSchema,
    tasaCierre: trialFunnelMetricShapeSchema,
    puntaAPunta: trialFunnelMetricShapeSchema,
  },
} as const;

// GET /trial-funnel — trial-session cascade reservó→asistió→compró over the
// new-lead cohort, with the three rates, the weekly+monthly provisional series,
// the branch/country/turno/plan-bought breakdowns, and the effective attribution
// window. ADMIN_ROLES-only (gestion gets 403). errorSchema covers
// 400/401/403/500. EVERY field declared (fast-json-stringify STRIPS undeclared).
export const trialFunnelSchema = {
  querystring: trialFunnelQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        counts: trialFunnelCountsSchema,
        rates: trialFunnelRatesSchema,
        series: {
          type: "array",
          items: {
            type: "object",
            properties: {
              bucket: { type: "string" },
              counts: trialFunnelCountsSchema,
              rates: trialFunnelRatesSchema,
              provisional: { type: "boolean" },
            },
          },
        },
        breakdowns: {
          type: "array",
          items: {
            type: "object",
            properties: {
              axis: {
                type: "string",
                enum: ["branch", "country", "turno", "plan"],
              },
              key: { type: "string" },
              counts: trialFunnelCountsSchema,
              rates: trialFunnelRatesSchema,
            },
          },
        },
        attributionWindowDays: { type: "integer" },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Tasa de renovación Schema (Phase 121 Block 2 — RENOV-01..04)
// =============================================================================

// Local querystring extension (T-121-08): adds the `window` param to the shared
// analytics querystring WITHOUT mutating the shared const, mirroring
// churnQuerystring. `window` is an integer bounded 1..365 so a malformed /
// oversized N is rejected before it reaches the service. branchId/dateFrom/dateTo
// carry over from analyticsQuerystring.
const renewalQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
    window: { type: "integer", minimum: 1, maximum: 365 },
    // Phase 132 D-10: optional plan INPUT filter (T-132-02 — non-integer → 400).
    planId: { type: "integer" },
  },
} as const;

// The canonical `{ nominal, percentage, n }` envelope (FUND-02 / metric-shape.ts),
// declared here so every renewal MetricShape on the wire is fully described
// (fast-json-stringify STRIPS undeclared fields — lesson 106-04/109-02).
const renewalMetricShapeSchema = {
  type: "object",
  properties: {
    nominal: { type: "integer" },
    percentage: { type: "number" },
    n: { type: "integer" },
  },
} as const;

// GET /renewal — person-based renovación (renovados ÷ vencidos) over the SAME
// matured expiry cohort as churn (RENOV-01), with the configurable window
// (default 15, RENOV-02), the enGracia número vivo (RENOV-03), and 4-axis
// breakdowns (RENOV-04). ADMIN_ROLES-only (gestion gets 403). errorSchema covers
// 400/401/403/500.
export const renewalSchema = {
  querystring: renewalQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        windowDays: { type: "integer" },
        renewal: renewalMetricShapeSchema,
        enGracia: { type: "integer" },
        breakdowns: {
          type: "array",
          items: {
            type: "object",
            properties: {
              axis: {
                type: "string",
                enum: ["branch", "country", "duration", "plan"],
              },
              key: { type: "string" },
              renewal: renewalMetricShapeSchema,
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
// LTV / vida del cliente Schema (Phase 122 Block 5 — LTV-01..05)
// =============================================================================

// Local querystring extension (T-122-04): adds the `window` param to the shared
// analytics querystring WITHOUT mutating the shared const, mirroring
// churnQuerystring / renewalQuerystring. `window` is an integer bounded 1..365 so a
// malformed / oversized N is rejected before it reaches the service.
// branchId/dateFrom/dateTo carry over from analyticsQuerystring.
const ltvQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
    window: { type: "integer", minimum: 1, maximum: 365 },
    // Phase 132 D-10: optional plan INPUT filter (T-132-02 — non-integer → 400).
    planId: { type: "integer" },
  },
} as const;

// One per-currency monetary LTV block (D-122-07/09). Every monetary figure is
// `["number","null"]` because the underlying cohort can be empty (null = no data,
// NEVER NaN on the wire). Declared so fast-json-stringify does not STRIP these fields.
const ltvCurrencyBlockSchema = {
  type: "object",
  properties: {
    projected: { type: ["number", "null"] },
    observed: { type: ["number", "null"] },
    monthlyRealRevenue: { type: ["number", "null"] },
    n: { type: "integer" },
  },
} as const;

// The per-currency monetary surface — ARS / EUR never summed (D-122-09).
const ltvMonetarySchema = {
  type: "object",
  properties: {
    ARS: ltvCurrencyBlockSchema,
    EUR: ltvCurrencyBlockSchema,
  },
} as const;

// GET /ltv — LTV / vida del cliente (LTV-01..05). The `1 ÷ churn` headline +
// Kaplan-Meier survival median (both `["number","null"]`, D-122-05) + per-currency
// monetary block (projected/observed, real-payment based) + branch/country/plan
// breakdowns, each segment carrying its own headline / median / monetary block.
// ADMIN_ROLES-only (gestion gets 403). errorSchema covers 400/401/403/500.
export const ltvSchema = {
  querystring: ltvQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        lifetimeHeadlineMonths: { type: ["number", "null"] },
        survivalMedianMonths: { type: ["number", "null"] },
        monetary: ltvMonetarySchema,
        breakdowns: {
          type: "array",
          items: {
            type: "object",
            properties: {
              axis: {
                type: "string",
                enum: ["branch", "country", "duration", "plan"],
              },
              key: { type: "string" },
              lifetimeHeadlineMonths: { type: ["number", "null"] },
              survivalMedianMonths: { type: ["number", "null"] },
              monetary: ltvMonetarySchema,
              n: { type: "integer" },
            },
          },
        },
        n: { type: "integer" },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Financial Analytics Schema
// =============================================================================

export const financialAnalyticsSchema = {
  querystring: analyticsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        revenueTrend: {
          type: "array",
          items: {
            type: "object",
            properties: {
              month: { type: "string" },
              ARS: { type: "number" },
              EUR: { type: "number" },
            },
          },
        },
        revenueByMethod: {
          type: "object",
          properties: {
            cash: revenueByCurrencySchema,
            transfer: revenueByCurrencySchema,
            card: revenueByCurrencySchema,
            direct_debit: revenueByCurrencySchema,
          },
        },
        revenueByBranch: {
          type: "array",
          items: {
            type: "object",
            properties: {
              branchId: { type: "integer" },
              branchName: { type: "string" },
              ARS: { type: "number" },
              EUR: { type: "number" },
            },
          },
        },
        outstandingByCurrency: {
          type: "object",
          properties: {
            ARS: { type: "number" },
            EUR: { type: "number" },
          },
        },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// GET /class-ratings — the "Clases" analytics tab: global class-rating average +
// count, weekly trend, per-branch and per-turno (mañana/tarde split at 12:00)
// averages. Reads coach_ratings.class_stars (non-null only). ADMIN_ROLES-only
// (requireAdminAnalytics). No planId/turno INPUT filters (turno is a breakdown
// axis here, not a filter). errorSchema covers 401/403/500. EVERY field declared
// (fast-json-stringify STRIPS undeclared).
const classRatingsQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    dateFrom: { type: "string", format: "date" },
    dateTo: { type: "string", format: "date" },
  },
} as const;

export const classRatingsSchema = {
  querystring: classRatingsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        overall: {
          type: "object",
          properties: {
            avgStars: { type: ["number", "null"] },
            count: { type: "integer" },
          },
        },
        trend: {
          type: "array",
          items: {
            type: "object",
            properties: {
              period: { type: "string" },
              avgStars: { type: "number" },
              count: { type: "integer" },
            },
          },
        },
        byBranch: {
          type: "array",
          items: {
            type: "object",
            properties: {
              branchId: { type: "integer" },
              branchName: { type: "string" },
              avgStars: { type: "number" },
              count: { type: "integer" },
            },
          },
        },
        byTurno: {
          type: "array",
          items: {
            type: "object",
            properties: {
              turno: { type: "string", enum: ["manana", "tarde"] },
              avgStars: { type: "number" },
              count: { type: "integer" },
            },
          },
        },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// -----------------------------------------------------------------------------
// GET /community — pestaña "Comunidad" (números agregados, sin nombres ni ids de
// alumnos). Mismo querystring que las demás rutas de KPIs. TODOS los campos
// declarados: fast-json-stringify descarta lo que no figura acá.
// -----------------------------------------------------------------------------
export const communitySchema = {
  querystring: analyticsQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        participation: {
          type: "object",
          properties: {
            activeMembers: { type: "integer" },
            appearing: { type: "integer" },
            hidden: { type: "integer" },
            minors: { type: "integer" },
            consentPending: { type: "integer" },
            photosApproved: { type: "integer" },
            photosPending: { type: "integer" },
          },
        },
        aura: {
          type: "object",
          properties: {
            weeks: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  weekStart: { type: "string" },
                  studentGifts: { type: "integer" },
                  coachGifts: { type: "integer" },
                  grants: { type: "integer" },
                  grantsAura: { type: "integer" },
                  givers: { type: "integer" },
                  receivers: { type: "integer" },
                },
              },
            },
            totals: {
              type: "object",
              properties: {
                studentGifts: { type: "integer" },
                coachGifts: { type: "integer" },
                grants: { type: "integer" },
                grantsAura: { type: "integer" },
                givers: { type: "integer" },
                receivers: { type: "integer" },
              },
            },
          },
        },
        encuentros: {
          type: "array",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              date: { type: "string" },
              cancelled: { type: "boolean" },
              going: { type: "integer" },
              waiting: { type: "integer" },
              left: { type: "integer" },
              capacity: { type: ["integer", "null"] },
            },
          },
        },
        agora: {
          type: "object",
          properties: {
            visitedLast7Days: { type: "integer" },
            visitedLast30Days: { type: "integer" },
            listOpeners: { type: "integer" },
          },
        },
      },
    },
    401: errorSchema,
    403: errorSchema,
    500: errorSchema,
  },
} as const;

// =============================================================================
// Comunidad (fase 231): /community/numbers y /community/people
// =============================================================================
// La respuesta pasa por fast-json-stringify, que descarta en silencio todo
// campo que no esté declarado: cada campo de cada bloque va acá (el test
// `expectHttpMatchesService` compara la respuesta entera contra el servicio).

/** `Ratio`: todo porcentaje viaja con su numerador y su denominador (P-04). */
const ratioSchema = {
  type: "object",
  properties: {
    numerator: { type: "integer" },
    denominator: { type: "integer" },
    pct: { type: ["integer", "null"] },
  },
} as const;

const quincenaSchema = {
  type: "object",
  properties: {
    start: { type: "string" },
    end: { type: "string" },
    label: { type: "string" },
  },
} as const;

/** `AdjustedRate`: la tasa de un lado de una comparación, con su base. */
const adjustedRateSchema = {
  type: "object",
  properties: {
    numerator: { type: "integer" },
    denominator: { type: "integer" },
    pct: { type: "integer" },
    pctExact: { type: "number" },
  },
} as const;

/** `Comparison`: el grupo contra el resto, ajustados a la misma mezcla de franjas. */
const comparisonProperties = {
  group: adjustedRateSchema,
  rest: adjustedRateSchema,
  difference: { type: "number" },
  excluded: { type: "integer" },
} as const;

const comparisonSchema = {
  type: "object",
  properties: comparisonProperties,
} as const;

/** `Ratio` que puede ser null: lo que no se mide viaja con todos sus valores en null (P-03). */
const nullableRatioSchema = {
  type: ["object", "null"],
  properties: ratioSchema.properties,
} as const;

/** `StepValue`: cuántos llegaron a un paso y qué parte es del paso anterior (null en la base). */
const stepValueProperties = {
  count: { type: "integer" },
  ratio: nullableRatioSchema,
} as const;

const stepValueSchema = {
  type: "object",
  properties: stepValueProperties,
} as const;

/** Un `StepValue` que puede ser null: el paso todavía no se mide. */
const nullableStepValueSchema = {
  type: ["object", "null"],
  properties: stepValueProperties,
} as const;

/** `Mark`: la calcula la API, la pantalla no decide nada. */
const markSchema = {
  type: "object",
  properties: {
    code: { type: "string", enum: ["sustained", "not_sustained", "few"] },
    label: { type: "string" },
  },
} as const;

/** `{ current, previous }` de cantidades de personas. */
const periodCountsSchema = {
  type: "object",
  properties: {
    current: { type: "integer" },
    previous: { type: "integer" },
  },
} as const;

/** `CutPeriod`: la mezcla de una fila en una quincena; la comparación puede ser null. */
const cutPeriodSchema = {
  type: "object",
  properties: {
    total: { type: "integer" },
    gives: ratioSchema,
    watches: ratioSchema,
    appOnly: ratioSchema,
    comparison: { type: ["object", "null"], properties: comparisonProperties },
  },
} as const;

const communityNumbersQuerystring = {
  type: "object",
  properties: {
    branchId: { type: "integer" },
    // Sin `format`: la valida el servicio, que responde 400 con su mensaje.
    quincena: { type: "string" },
  },
} as const;

const communityGroupKeySchema = {
  type: "string",
  enum: ["gives", "watches", "app_only", "no_app"],
} as const;

export const communityNumbersSchema = {
  querystring: communityNumbersQuerystring,
  response: {
    200: {
      type: "object",
      properties: {
        quincena: quincenaSchema,
        previous: quincenaSchema,
        options: { type: "array", items: quincenaSchema },
        scope: {
          type: "object",
          properties: {
            branchId: { type: ["integer", "null"] },
            branchName: { type: ["string", "null"] },
            country: { type: ["string", "null"] },
          },
        },
        currentStateNote: { type: "string" },
        groups: {
          type: "object",
          properties: {
            attended: {
              type: "object",
              properties: {
                current: { type: "integer" },
                previous: { type: "integer" },
              },
            },
            items: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: communityGroupKeySchema,
                  label: { type: "string" },
                  definition: { type: "string" },
                  listKey: { type: "string" },
                  current: ratioSchema,
                  previous: ratioSchema,
                },
              },
            },
          },
        },
        movement: {
          type: "object",
          properties: {
            moved: ratioSchema,
            rows: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: communityGroupKeySchema,
                  label: { type: "string" },
                  total: { type: "integer" },
                  cells: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        key: communityGroupKeySchema,
                        label: { type: "string" },
                        count: { type: "integer" },
                        listKey: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        traits: {
          type: "object",
          properties: {
            gives: periodCountsSchema,
            watches: periodCountsSchema,
            rows: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: { type: "string" },
                  label: { type: "string" },
                  current: comparisonSchema,
                  previous: comparisonSchema,
                  mark: markSchema,
                },
              },
            },
          },
        },
        near: {
          type: "object",
          properties: {
            rows: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: {
                    type: "string",
                    enum: ["accepted", "unanswered", "watchers", "declined"],
                  },
                  label: { type: "string" },
                  definition: { type: "string" },
                  aside: { type: "boolean" },
                  listKey: { type: "string" },
                  current: { type: "integer" },
                  previous: { type: "integer" },
                },
              },
            },
          },
        },
        comeback: {
          type: "object",
          properties: {
            rows: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: { type: "string" },
                  label: { type: "string" },
                  measured: { type: "boolean" },
                  reason: { type: ["string", "null"] },
                  since: { type: ["string", "null"] },
                  current: nullableRatioSchema,
                  previous: nullableRatioSchema,
                  dropped: nullableRatioSchema,
                },
              },
            },
          },
        },
        giftFunnel: {
          type: "object",
          properties: {
            previousGave: ratioSchema,
            steps: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: {
                    type: "string",
                    enum: [
                      "attended",
                      "has_app",
                      "opened_app",
                      "gift_sheet",
                      "gave",
                    ],
                  },
                  label: { type: "string" },
                  worst: { type: "boolean" },
                  lost: { type: ["integer", "null"] },
                  measured: { type: "boolean" },
                  reason: { type: ["string", "null"] },
                  since: { type: ["string", "null"] },
                  all: nullableStepValueSchema,
                  qr: nullableStepValueSchema,
                  manual: nullableStepValueSchema,
                  wellhub: nullableStepValueSchema,
                },
              },
            },
          },
        },
        listFunnel: {
          type: "object",
          properties: {
            steps: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: {
                    type: "string",
                    enum: ["attended", "has_app", "opened_app", "opened_list"],
                  },
                  label: { type: "string" },
                  worst: { type: "boolean" },
                  lost: { type: ["integer", "null"] },
                  current: stepValueSchema,
                  previous: stepValueSchema,
                },
              },
            },
          },
        },
        shareFunnel: {
          type: "object",
          properties: {
            since: { type: "string" },
            rows: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: { type: "string" },
                  label: { type: "string" },
                  steps: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        key: {
                          type: "string",
                          enum: ["saw", "opened", "shared"],
                        },
                        label: { type: "string" },
                        measured: { type: "boolean" },
                        reason: { type: ["string", "null"] },
                        since: { type: ["string", "null"] },
                        value: nullableStepValueSchema,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        encuentros: {
          type: "object",
          properties: {
            rows: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: { type: "string" },
                  title: { type: "string" },
                  date: { type: "string" },
                  notNotified: { type: ["integer", "null"] },
                  steps: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        key: {
                          type: "string",
                          enum: [
                            "notified",
                            "read",
                            "viewed",
                            "signed",
                            "listed",
                            "attended",
                          ],
                        },
                        label: { type: "string" },
                        measured: { type: "boolean" },
                        reason: { type: ["string", "null"] },
                        since: { type: ["string", "null"] },
                        value: nullableStepValueSchema,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        cuts: {
          type: "object",
          properties: {
            dimensions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  key: {
                    type: "string",
                    enum: ["branch", "tenure", "plan", "platform"],
                  },
                  label: { type: "string" },
                  note: { type: ["string", "null"] },
                  rows: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        key: { type: "string" },
                        label: { type: "string" },
                        listKey: { type: "string" },
                        few: { type: "boolean" },
                        current: cutPeriodSchema,
                        previous: cutPeriodSchema,
                        mark: markSchema,
                      },
                    },
                  },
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
    404: errorSchema,
    500: errorSchema,
  },
} as const;

export const communityPeopleSchema = {
  querystring: {
    type: "object",
    properties: {
      ...communityNumbersQuerystring.properties,
      // Obligatoria: una clave que no se reconoce da 400 en el servicio.
      list: { type: "string" },
    },
    required: ["list"],
  },
  response: {
    200: {
      type: "object",
      properties: {
        listKey: { type: "string" },
        title: { type: "string" },
        subtitle: { type: "string" },
        total: { type: "integer" },
        people: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              name: { type: "string" },
              branchName: { type: "string" },
              attendances: { type: "integer" },
              reason: { type: "string" },
            },
          },
        },
      },
    },
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    404: errorSchema,
    500: errorSchema,
  },
} as const;
