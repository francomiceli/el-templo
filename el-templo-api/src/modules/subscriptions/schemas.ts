/**
 * Fastify JSON schemas for Subscriptions API request/response validation.
 */

import { DEBT_PAYMENT_METHODS } from "../../db/schema/debt-management";

// =============================================================================
// Shared body fragments
// =============================================================================

/**
 * Gestión de la deuda que nace de un cobro parcial (renovar, cargar plan y
 * cambiar plan). Mismos contratos que el PATCH de Deudas: `format: "date"` y el
 * enum de modos de pago de la deuda. Solo roles de caja (la ruta responde 403 al
 * resto); se ignoran si la operación no deja saldo pendiente. `enum` con null
 * porque ajv valida el enum aparte del type.
 */
const debtManagementOnChargeProperties = {
  promisedPaymentDate: { type: ["string", "null"], format: "date" },
  debtPaymentMethod: {
    type: ["string", "null"],
    enum: [...DEBT_PAYMENT_METHODS, null],
  },
};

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

const planSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    name: { type: "string" },
    description: { type: ["string", "null"] },
    planTier: { type: "string" },
    bookingMode: { type: "string" },
    priceRegular: { type: "integer" },
    priceZero: { type: "integer" },
    priceCreditCard: { type: ["integer", "null"] },
    durationDays: { type: "integer" },
    classesPerWeek: { type: ["integer", "null"] },
    monthlyClassBudget: { type: ["integer", "null"] },
    requiresPresencial: { type: "boolean" },
    // Línea del pase especial (2026-09-29). NULL = Aura.
    specialLine: { type: ["string", "null"] },
    multiBranch: { type: "boolean" },
    isTrial: { type: "boolean" },
    allowsInvitationDiscount: { type: "boolean" },
    isGroup: { type: "boolean" },
    planCategory: {
      type: "string",
      enum: [
        "presencial",
        "online_regular",
        "online_goal",
        "online_coach",
        "especial",
        "paquete",
      ],
    },
    goalPlanType: { type: ["string", "null"] },
    linkedProgramId: { type: ["integer", "null"] },
    groupMaxMembers: { type: ["integer", "null"] },
    isActive: { type: "boolean" },
    isArchived: { type: "boolean" },
    country: { type: "string" },
    currency: { type: "string" },
    grantsAllPrograms: { type: "boolean" },
    programIds: { type: "array", items: { type: "integer" } },
    createdAt: { type: "string" },
    updatedAt: { type: "string" },
  },
} as const;

const subscriptionDetailSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    userId: { type: "integer" },
    planId: { type: "integer" },
    planName: { type: "string" },
    planTier: { type: "string" },
    planCategory: { type: "string" },
    specialLine: { type: ["string", "null"] },
    branchId: { type: "integer" },
    branchName: { type: "string" },
    status: { type: "string" },
    startDate: { type: "string" },
    endDate: { type: ["string", "null"] },
    pricePaid: { type: "integer" },
    priceTypeApplied: { type: "string" },
    auraDiscount: { type: ["integer", "null"] },
    auraDiscountPercent: { type: ["integer", "null"] },
    referralDiscountPercent: { type: ["integer", "null"] },
    referralDiscountAmount: { type: ["integer", "null"] },
    boardingPassUsed: { type: "boolean" },
    priceOverrideAmount: { type: ["integer", "null"] },
    priceOverrideReason: { type: ["string", "null"] },
    pausedAt: { type: ["string", "null"] },
    pauseEndDate: { type: ["string", "null"] },
    resumedAt: { type: ["string", "null"] },
    cancelledAt: { type: ["string", "null"] },
    classesRemaining: { type: ["integer", "null"] },
    classesBudget: { type: ["integer", "null"] },
    previousSubscriptionId: { type: ["integer", "null"] },
    replacementCredits: { type: "integer" },
    scheduleIds: { type: "array", items: { type: "integer" } },
    notes: { type: ["string", "null"] },
    createdAt: { type: "string" },
    updatedAt: { type: "string" },
    // Solo en la respuesta de assign: SP pendientes resueltas al cargar la
    // membresía (trial-bookings-on-assign.ts). Declarado o fast-json-stringify
    // lo strippea.
    trialBookings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          bookingId: { type: "integer" },
          date: { type: "string" },
          startTime: { type: "string" },
          activityName: { type: "string" },
          branchName: { type: "string" },
          outcome: { type: "string", enum: ["converted", "cancelled", "kept"] },
          reason: { type: ["string", "null"] },
        },
      },
    },
  },
} as const;

/**
 * Explicación del descuento por invitación de un preview de cobro (solo staff).
 * `null` si el pagador no tiene vínculos. Sin esta entrada en el schema de respuesta
 * fast-json-stringify descarta el campo (Pitfall 4).
 */
const invitationDiscountDetailSchema = {
  type: ["object", "null"],
  properties: {
    applied: { type: "boolean" },
    reason: {
      type: ["string", "null"],
      enum: [
        "counterparty_not_covered",
        "plan_not_eligible",
        "prorated",
        "price_override",
        "other_discount_won",
        null,
      ],
    },
    links: {
      type: "array",
      items: {
        type: "object",
        properties: {
          userId: { type: "integer" },
          name: { type: "string" },
          side: { type: "string", enum: ["invitador", "invitado"] },
          percent: { type: "integer" },
          coveredUntil: { type: ["string", "null"] },
          active: { type: "boolean" },
          daysLeft: { type: ["integer", "null"] },
          expiresSoon: { type: "boolean" },
        },
      },
    },
  },
} as const;

const pricingPreviewResponseSchema = {
  type: "object",
  properties: {
    basePrice: { type: "integer" },
    discountType: { type: "string" },
    discountAmount: { type: "integer" },
    finalPrice: { type: "integer" },
    auraToSpend: { type: "integer" },
    auraBalance: { type: "integer" },
    boardingPassEligible: { type: "boolean" },
    availableTiers: {
      type: "array",
      items: {
        type: "object",
        properties: {
          spend: { type: "integer" },
          percent: { type: "integer" },
        },
      },
    },
    // Partners (fase 179, D-09/D-10/D-20): desglose del descuento de partner
    // ya aplicado en finalPrice cuando gana "el mayor" vs AURA. `null` en el
    // resto de los casos (sin candidato, o AURA ganó). Sin esta entrada
    // fast-json-stringify descarta el campo del body aunque el service lo
    // devuelva (mismo tipo de bug que motivó Pitfall 4 con referidos).
    partnerDiscountPercent: { type: ["integer", "null"] },
    partnerDiscountAmount: { type: ["integer", "null"] },
    // Fase 194-15 (D-08/D-10c/D-21): descuento por invitación que se cobra (% nominal,
    // monto ya recortado por el tope en dinero) y cuál de los descuentos ganó. Mismo
    // motivo que arriba: sin la entrada el serializador descarta el campo.
    invitationDiscountPercent: { type: "integer" },
    invitationDiscountAmount: { type: "integer" },
    invitationDiscountCapped: { type: "boolean" },
    invitationDiscountDetail: invitationDiscountDetailSchema,
    winningDiscount: {
      type: "string",
      enum: ["none", "aura", "partner", "invitation", "boarding_pass"],
    },
  },
} as const;

// =============================================================================
// Plans Endpoints
// =============================================================================

export const listPlansSchema = {
  querystring: {
    type: "object",
    properties: {
      isActive: { type: "boolean" },
      includeArchived: { type: "boolean" },
      branchId: { type: "integer" },
      country: { type: "string", enum: ["AR", "ES"] },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        plans: { type: "array", items: planSchema },
      },
    },
  },
};

export const getPlanSchema = {
  params: {
    type: "object",
    required: ["planId"],
    properties: {
      planId: { type: "integer" },
    },
  },
  response: {
    200: planSchema,
    404: errorSchema,
  },
};

export const createPlanSchema = {
  body: {
    type: "object",
    required: [
      "name",
      "planTier",
      "bookingMode",
      "priceRegular",
      "priceZero",
      "durationDays",
    ],
    properties: {
      name: { type: "string", minLength: 1 },
      description: { type: "string" },
      planTier: {
        type: "string",
        enum: ["flex", "foundation", "performance", "other"],
      },
      bookingMode: { type: "string", enum: ["fixed", "flexible"] },
      priceRegular: { type: "integer", minimum: 0 },
      priceZero: { type: "integer", minimum: 0 },
      priceCreditCard: { type: "integer", minimum: 0 },
      durationDays: { type: "integer", minimum: 1 },
      classesPerWeek: { type: "integer", minimum: 1 },
      monthlyClassBudget: { type: "integer", minimum: 1 },
      requiresPresencial: { type: "boolean" },
      specialLine: { type: ["string", "null"], maxLength: 50 },
      multiBranch: { type: "boolean" },
      isTrial: { type: "boolean" },
      allowsInvitationDiscount: { type: "boolean" },
      isGroup: { type: "boolean" },
      planCategory: {
        type: "string",
        enum: [
          "presencial",
          "online_regular",
          "online_goal",
          "online_coach",
          "especial",
        ],
      },
      linkedProgramId: { type: "integer" },
      groupMaxMembers: { type: "integer", minimum: 1 },
      grantsAllPrograms: { type: "boolean" },
      programIds: { type: "array", items: { type: "integer" } },
      country: { type: "string", enum: ["AR", "ES"] },
    },
  },
  response: {
    201: planSchema,
  },
};

export const updatePlanSchema = {
  params: {
    type: "object",
    required: ["planId"],
    properties: {
      planId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    properties: {
      name: { type: "string", minLength: 1 },
      description: { type: ["string", "null"] },
      planTier: {
        type: "string",
        enum: ["flex", "foundation", "performance", "other"],
      },
      bookingMode: { type: "string", enum: ["fixed", "flexible"] },
      priceRegular: { type: "integer", minimum: 0 },
      priceZero: { type: "integer", minimum: 0 },
      priceCreditCard: { type: ["integer", "null"] },
      durationDays: { type: "integer", minimum: 1 },
      classesPerWeek: { type: ["integer", "null"] },
      monthlyClassBudget: { type: ["integer", "null"], minimum: 1 },
      requiresPresencial: { type: "boolean" },
      specialLine: { type: ["string", "null"], maxLength: 50 },
      multiBranch: { type: "boolean" },
      isTrial: { type: "boolean" },
      allowsInvitationDiscount: { type: "boolean" },
      isGroup: { type: "boolean" },
      planCategory: {
        type: "string",
        enum: [
          "presencial",
          "online_regular",
          "online_goal",
          "online_coach",
          "especial",
        ],
      },
      linkedProgramId: { type: ["integer", "null"] },
      groupMaxMembers: { type: ["integer", "null"] },
      grantsAllPrograms: { type: "boolean" },
      programIds: { type: "array", items: { type: "integer" } },
    },
  },
  response: {
    200: planSchema,
    404: errorSchema,
  },
};

export const deactivatePlanSchema = {
  params: {
    type: "object",
    required: ["planId"],
    properties: {
      planId: { type: "integer" },
    },
  },
  response: {
    200: planSchema,
    404: errorSchema,
  },
};

// =============================================================================
// Subscription Endpoints
// =============================================================================

/**
 * D-05 (fase 199): respuesta de GET /me/plan-status. Todas las claves son
 * obligatorias para que la app distinga "nunca tuvo plan" de "venció".
 */
export const memberPlanStatusSchema = {
  response: {
    200: {
      type: "object",
      additionalProperties: false,
      required: [
        "hasActivePlan",
        "hasScheduledPlan",
        "scheduledStartDate",
        "hadPlan",
        "lastPlan",
        "hasUnseenPlanUpdate",
      ],
      properties: {
        hasActivePlan: { type: "boolean" },
        hasScheduledPlan: { type: "boolean" },
        scheduledStartDate: { type: ["string", "null"] },
        hadPlan: { type: "boolean" },
        lastPlan: {
          type: ["object", "null"],
          properties: {
            planName: { type: "string" },
            endDate: { type: ["string", "null"] },
            status: { type: "string" },
          },
        },
        // Pelotita de la tab Planes: el staff cargó una membresía que el socio
        // todavía no vio. fast-json-stringify descarta lo no declarado.
        hasUnseenPlanUpdate: { type: "boolean" },
      },
    },
  },
} as const;

const planSummaryItemSchema = {
  type: ["object", "null"],
  additionalProperties: false,
  required: [
    "id",
    "planId",
    "planName",
    "planCategory",
    "status",
    "startDate",
    "endDate",
    "pauseEndDate",
    "classesPerWeek",
    "classesRemaining",
    "classesBudget",
    "isNew",
  ],
  properties: {
    id: { type: "integer" },
    planId: { type: "integer" },
    planName: { type: "string" },
    planCategory: { type: "string" },
    status: { type: "string", enum: ["active", "paused", "scheduled"] },
    startDate: { type: "string" },
    endDate: { type: ["string", "null"] },
    pauseEndDate: { type: ["string", "null"] },
    classesPerWeek: { type: ["integer", "null"] },
    classesRemaining: { type: ["integer", "null"] },
    classesBudget: { type: ["integer", "null"] },
    isNew: { type: "boolean" },
  },
} as const;

/**
 * Resumen de Planes del socio: GET /me/plan-summary. El historial NO lleva
 * precio ni montos (`additionalProperties: false` + lista cerrada de claves).
 */
export const memberPlanSummarySchema = {
  response: {
    200: {
      type: "object",
      additionalProperties: false,
      required: ["current", "next", "history", "hasUnseen"],
      properties: {
        current: planSummaryItemSchema,
        next: planSummaryItemSchema,
        history: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["id", "planName", "startDate", "endDate"],
            properties: {
              id: { type: "integer" },
              planName: { type: "string" },
              startDate: { type: "string" },
              endDate: { type: ["string", "null"] },
            },
          },
        },
        hasUnseen: { type: "boolean" },
      },
    },
  },
} as const;

/** POST /me/plan-summary/seen: cuántas membresías se marcaron como vistas. */
export const memberPlanSummarySeenSchema = {
  response: {
    200: {
      type: "object",
      additionalProperties: false,
      required: ["updated"],
      properties: {
        updated: { type: "integer" },
      },
    },
  },
} as const;

/**
 * Phase 162-02 (APP-02): response schema for GET /me/especial-pass.
 * fast-json-stringify strips any property not declared here, so all 5 fields
 * must be whitelisted or the member's x/2 counter (classesRemaining/isSocio)
 * silently disappears from the payload. The `hasPass:false` case only emits
 * `hasPass` — the other props are simply absent (optional in the schema).
 */
export const especialPassSchema = {
  response: {
    200: {
      type: "object",
      properties: {
        hasPass: { type: "boolean" },
        // null = pase de acceso ilimitado (monthly_class_budget NULL). Los tiers
        // con cupo (2/4 accesos) devuelven el entero. Nullable como endDate.
        classesRemaining: { type: ["integer", "null"] },
        classesBudget: { type: ["integer", "null"] },
        endDate: { type: ["string", "null"] },
        isSocio: { type: "boolean" },
        // 2026-09-29 (clase de prueba de Yoga): líneas de pase especial donde
        // el socio puede tomar UNA clase de prueba gratis (ej. ["Yoga"]).
        trialLines: { type: "array", items: { type: "string" } },
        // 2026-09-29 (línea del pase): TODOS los pases activos del socio, uno
        // por línea (Aura, Yoga...). Los campos de arriba siguen describiendo
        // el primero para los builds viejos del app.
        passes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              specialLine: { type: ["string", "null"] },
              lineLabel: { type: "string" },
              planName: { type: "string" },
              classesRemaining: { type: ["integer", "null"] },
              classesBudget: { type: ["integer", "null"] },
              endDate: { type: ["string", "null"] },
              isSocio: { type: "boolean" },
            },
          },
        },
      },
    },
  },
} as const;

export const getMemberSubscriptionSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  response: {
    200: subscriptionDetailSchema,
    404: errorSchema,
  },
};

export const getMemberSubscriptionHistorySchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        subscriptions: { type: "array", items: subscriptionDetailSchema },
      },
    },
  },
};

export const assignPlanSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    // Cerrado: Ajv (removeAdditional) descarta en silencio las claves que no
    // están declaradas, así recorderRole/idempotencyKey/cashRegisterIdOverride/
    // createdMemberId (solo server) no pueden llegar del body.
    additionalProperties: false,
    required: [
      "planId",
      "branchId",
      "startDate",
      "priceTypeApplied",
      "paymentMethod",
    ],
    properties: {
      planId: { type: "integer" },
      branchId: { type: "integer" },
      startDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      priceTypeApplied: {
        type: "string",
        enum: ["regular", "zero", "credit_card"],
      },
      paymentMethod: {
        type: "string",
        enum: ["cash", "transfer", "card", "direct_debit"],
      },
      scheduleIds: { type: "array", items: { type: "integer" }, minItems: 1 },
      // Per-slot deferred start dates from the picker (slot full this week).
      scheduleStartDates: {
        type: "object",
        additionalProperties: {
          type: "string",
          pattern: "^\\d{4}-\\d{2}-\\d{2}$",
        },
      },
      // Declarado solo para rechazarlo con 400 (D-14 de la 218), ver rejectLegacyAuraSpend
      auraSpend: { type: "integer", minimum: 0 },
      priceOverrideAmount: { type: "integer", minimum: 0 },
      amountReceived: { type: "integer", minimum: 0 },
      // Phase 146 (COBRO-03): cobro suelto pendiente a imputar al alta.
      appliedMiscChargeId: { type: "integer", minimum: 1 },
      priceOverrideReason: { type: "string" },
      boardingPass: { type: "boolean" },
      // Alta prorrateada hasta fin de mes: vigencia al último día del mes del
      // startDate y precio proporcional (priceOverrideAmount = monto editado).
      prorateToMonthEnd: { type: "boolean" },
      notes: { type: "string" },
      ...debtManagementOnChargeProperties,
    },
  },
  response: {
    201: subscriptionDetailSchema,
    400: errorSchema,
    403: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
};

export const changePlanSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    // Cerrado: Ajv (removeAdditional) descarta en silencio las claves que no
    // están declaradas, así recorderRole/idempotencyKey/cashRegisterIdOverride/
    // createdMemberId (solo server) no pueden llegar del body.
    additionalProperties: false,
    required: [
      "planId",
      "branchId",
      "startDate",
      "priceTypeApplied",
      "paymentMethod",
    ],
    properties: {
      planId: { type: "integer" },
      branchId: { type: "integer" },
      startDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      priceTypeApplied: {
        type: "string",
        enum: ["regular", "zero", "credit_card"],
      },
      paymentMethod: {
        type: "string",
        enum: ["cash", "transfer", "card", "direct_debit"],
      },
      scheduleIds: { type: "array", items: { type: "integer" }, minItems: 1 },
      // Declarado solo para rechazarlo con 400 (D-14 de la 218), ver rejectLegacyAuraSpend
      auraSpend: { type: "integer", minimum: 0 },
      priceOverrideAmount: { type: "integer", minimum: 0 },
      amountReceived: { type: "integer", minimum: 0 },
      priceOverrideReason: { type: "string" },
      boardingPass: { type: "boolean" },
      notes: { type: "string" },
      startMode: {
        type: "string",
        enum: ["now", "after_current"],
      },
      // "Mantener vencimiento": when present, the new sub inherits this expiry
      // (the current sub's endDate) instead of starting a fresh full period.
      // Only honored by changePlanNow (startMode='now' / startDate<=today).
      endDateOverride: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      ...debtManagementOnChargeProperties,
    },
  },
  response: {
    201: subscriptionDetailSchema,
    400: errorSchema,
    403: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
};

export const renewSubscriptionSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    // Cerrado: Ajv (removeAdditional) descarta en silencio las claves que no
    // están declaradas, así recorderRole/idempotencyKey/cashRegisterIdOverride/
    // createdMemberId (solo server) no pueden llegar del body.
    additionalProperties: false,
    required: ["paymentMethod"],
    properties: {
      paymentMethod: {
        type: "string",
        enum: ["cash", "transfer", "card", "direct_debit"],
      },
      amountReceived: { type: "integer", minimum: 0 },
      priceOverrideAmount: { type: "integer", minimum: 0 },
      priceOverrideReason: { type: "string" },
      // Fase 161 (PASE-04): discriminador explícito de QUÉ sub renovar. Opcional
      // (backward-compat): omitido → selección active-first histórica. Provisto →
      // renueva ESA sub tras validar que pertenece al userId (T-161-04). Resuelve
      // la ambigüedad presencial+pase, ambos activos.
      subscriptionId: { type: "integer" },
      startDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      // Turnos del nuevo período. Omitido → se heredan los del período
      // anterior; provisto → reemplaza la herencia (minItems 0 permite
      // limpiar anclas en planes flexibles).
      scheduleIds: { type: "array", items: { type: "integer" }, minItems: 0 },
      scheduleStartDates: {
        type: "object",
        additionalProperties: {
          type: "string",
          pattern: "^\\d{4}-\\d{2}-\\d{2}$",
        },
      },
      // Renovación prorrateada hasta fin de mes (alineación a domiciliación):
      // vigencia al último día del mes del inicio + precio proporcional
      // (priceOverrideAmount = monto editado, sin razón). Excluyente con referido.
      prorateToMonthEnd: { type: "boolean" },
      ...debtManagementOnChargeProperties,
    },
  },
  response: {
    201: subscriptionDetailSchema,
    400: errorSchema,
    403: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
};

export const pauseSubscriptionSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    anyOf: [
      {
        type: "object",
        properties: {
          pauseEndDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        },
      },
      { type: "null" },
    ],
  },
  response: {
    200: subscriptionDetailSchema,
    400: errorSchema,
    404: errorSchema,
  },
};

export const resumeSubscriptionSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  response: {
    200: subscriptionDetailSchema,
    400: errorSchema,
    404: errorSchema,
  },
};

/**
 * Phase 111 (REQ-3 / D-09 / D-10): cancel can return a structured 4xx body
 * with `code` + `details` when there are non-voided charge transactions
 * blocking the cancel. The response serializer strips unknown keys, so the
 * 400 schema for this route must whitelist them explicitly. Other 4xx
 * (404, generic 400) keep the minimal { error, message } shape.
 */
const cancelErrorSchema = {
  type: "object",
  properties: {
    error: { type: "string" },
    message: { type: "string" },
    code: { type: "string" },
    details: {
      type: "object",
      properties: {
        transactionIds: { type: "array", items: { type: "integer" } },
        totalAmount: { type: "integer" },
        currency: { type: "string" },
      },
    },
  },
} as const;

export const cancelSubscriptionSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    properties: {
      notes: { type: "string" },
      // Optional: target a specific subscription (must belong to userId).
      // Without it, the service falls back to the "current" sub (active /
      // paused preferred over scheduled). Pass the scheduled sub's id to
      // cancel a programmed renewal without touching the active membership.
      subscriptionId: { type: "integer", minimum: 1 },
    },
  },
  response: {
    200: subscriptionDetailSchema,
    400: cancelErrorSchema,
    404: errorSchema,
  },
};

export const bulkMigratePlanSchema = {
  body: {
    type: "object",
    required: ["userIds", "targetPlanId", "targetBranchId"],
    properties: {
      userIds: {
        type: "array",
        items: { type: "integer" },
        minItems: 1,
      },
      targetPlanId: { type: "integer" },
      targetBranchId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        migrated: { type: "integer" },
        skipped: { type: "integer" },
        errors: {
          type: "array",
          items: {
            type: "object",
            properties: {
              userId: { type: "integer" },
              error: { type: "string" },
            },
          },
        },
      },
    },
    400: errorSchema,
    404: errorSchema,
  },
};

export const classUsageSchema = {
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
      subscriptionId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        classesRemaining: { type: ["integer", "null"] },
        classesBudget: { type: ["integer", "null"] },
        classesUsedThisWeek: { type: "integer" },
        weeklyLimit: { type: ["integer", "null"] },
        bookingMode: { type: "string" },
        multiBranch: { type: "boolean" },
        scheduleIds: { type: "array", items: { type: "integer" } },
        scheduleSlots: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "integer" },
              dayOfWeek: { type: "integer" },
              startTime: { type: "string" },
              endTime: { type: "string" },
              activityName: { type: "string" },
            },
          },
        },
        bonusUsage: {
          type: "object",
          properties: {
            applicable: { type: "boolean" },
            used: { type: "integer" },
            limit: { type: "integer" },
            periodStart: { type: "string" },
            periodEnd: { type: "string" },
          },
        },
      },
    },
    404: errorSchema,
  },
};

export const changePlanPreviewSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  querystring: {
    type: "object",
    required: ["targetPlanId"],
    properties: {
      targetPlanId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        allowed: { type: "boolean" },
        reason: { type: "string" },
        currentPlan: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            priceRegular: { type: "integer" },
            pricePaid: { type: "integer" },
            outstandingDebt: { type: "integer" },
          },
        },
        targetPlan: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            priceRegular: { type: "integer" },
          },
        },
        proration: {
          type: ["object", "null"],
          properties: {
            remainingValue: { type: "integer" },
            remainingRatio: { type: "number" },
            remainingDetail: { type: "string" },
          },
        },
        netAmount: { type: ["integer", "null"] },
        // Fase 179 (D-09/D-10/D-20), deviation Rule 2 del plan 179-14: sin
        // estas 2 líneas fast-json-stringify las descarta en silencio del
        // body HTTP aunque el service las calcule (mismo Pitfall 4 ya
        // atrapado una vez en pricingPreviewResponseSchema, plan 179-07).
        partnerDiscountPercent: { type: "integer" },
        partnerDiscountAmount: { type: "integer" },
        // Fase 194-17 (D-08/D-10c/D-21): mismo motivo (Pitfall 4): sin estas
        // entradas el serializador descarta el desglose del árbitro.
        invitationDiscountPercent: { type: "integer" },
        invitationDiscountAmount: { type: "integer" },
        invitationDiscountCapped: { type: "boolean" },
        invitationDiscountDetail: invitationDiscountDetailSchema,
        winningDiscount: {
          type: "string",
          enum: ["none", "aura", "partner", "invitation", "boarding_pass"],
        },
        expiryDate: { type: "string" },
      },
    },
    404: errorSchema,
  },
};

// =============================================================================
// Promo Plan Endpoints
// =============================================================================

export const listPromosSchema = {
  tags: ["subscriptions"],
  response: { 200: { type: "array" } },
};

export const createPromoSchema = {
  tags: ["subscriptions"],
  body: {
    type: "object",
    required: [
      "name",
      "promoCode",
      "planDurationDays",
      "startDate",
      "expiryDate",
      "promoType",
      "subscriptionPlanId",
    ],
    properties: {
      name: { type: "string", minLength: 1, maxLength: 150 },
      promoCode: { type: "string", minLength: 1, maxLength: 50 },
      planDurationDays: { type: "integer", minimum: 1 },
      startDate: { type: "string" },
      expiryDate: { type: "string" },
      promoType: { type: "string", enum: ["auto", "admin_assignable"] },
      subscriptionPlanId: { type: "integer" },
    },
  },
};

export const updatePromoSchema = {
  tags: ["subscriptions"],
  params: {
    type: "object",
    properties: { promoId: { type: "integer" } },
    required: ["promoId"],
  },
  body: {
    type: "object",
    properties: {
      name: { type: "string", minLength: 1, maxLength: 150 },
      planDurationDays: { type: "integer", minimum: 1 },
      startDate: { type: "string" },
      expiryDate: { type: "string" },
      promoType: { type: "string", enum: ["auto", "admin_assignable"] },
      subscriptionPlanId: { type: "integer" },
    },
  },
};

export const deactivatePromoSchema = {
  tags: ["subscriptions"],
  params: {
    type: "object",
    properties: { promoId: { type: "integer" } },
    required: ["promoId"],
  },
};

export const pricingPreviewSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  querystring: {
    type: "object",
    required: ["planId", "priceType"],
    properties: {
      planId: { type: "integer" },
      priceType: {
        type: "string",
        enum: ["regular", "zero", "credit_card"],
      },
      // Declarado solo para rechazarlo con 400 (D-14 de la 218), ver rejectLegacyAuraSpend
      auraSpend: { type: "integer", minimum: 0 },
    },
  },
  response: {
    200: pricingPreviewResponseSchema,
    404: errorSchema,
  },
};

export const renewalPreviewSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  // Fase 194-18: los inputs que cambian el precio del cobro de `renewSubscription`
  // (todos opcionales: sin ellos es la renovación estándar, como antes).
  querystring: {
    type: "object",
    properties: {
      subscriptionId: { type: "integer" },
      startDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      prorateToMonthEnd: { type: "boolean" },
      priceOverrideAmount: { type: "integer", minimum: 0 },
      priceOverrideReason: { type: "string", maxLength: 500 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        subscriptionId: { type: "integer" },
        startDate: { type: "string" },
        endDate: { type: "string" },
        monthEnd: {
          type: "object",
          properties: {
            endDate: { type: "string" },
            daysCharged: { type: "integer" },
            daysInMonth: { type: "integer" },
          },
        },
        base: { type: "integer" },
        source: {
          type: "string",
          enum: ["inherited", "previous_period", "plan_price", "plan_change"],
        },
        basePrice: { type: "integer" },
        invitationDiscountPercent: { type: "number" },
        invitationDiscountAmount: { type: "integer" },
        invitationDiscountCapped: { type: "boolean" },
        invitationDiscountDetail: invitationDiscountDetailSchema,
        winningDiscount: {
          type: "string",
          enum: ["none", "aura", "partner", "invitation", "boarding_pass"],
        },
        partnerDiscountPercent: { type: "number" },
        partnerDiscountAmount: { type: "integer" },
        finalPrice: { type: "integer" },
      },
    },
  },
};

export const assignProrationPreviewSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  querystring: {
    type: "object",
    required: ["planId", "startDate", "priceType"],
    properties: {
      planId: { type: "integer" },
      startDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      priceType: {
        type: "string",
        enum: ["regular", "zero", "credit_card"],
      },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        basePrice: { type: "integer" },
        suggestedPrice: { type: "integer" },
        endDate: { type: "string" },
        daysCharged: { type: "integer" },
        daysInMonth: { type: "integer" },
        currency: { type: "string" },
      },
    },
    404: errorSchema,
  },
};

const scheduleChangeEntrySchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    subscriptionId: { type: "integer" },
    actorId: { type: "integer" },
    actorName: { type: ["string", "null"] },
    oldScheduleIds: { type: "array", items: { type: "integer" } },
    newScheduleIds: { type: "array", items: { type: "integer" } },
    reason: { type: ["string", "null"] },
    createdAt: { type: "string" },
  },
} as const;

// Fastify descarta lo no declarado: el corrimiento de la renovación programada
// (si hubo) se declara acá.
const subscriptionWithRenewalShiftsSchema = {
  ...subscriptionDetailSchema,
  properties: {
    ...subscriptionDetailSchema.properties,
    scheduledRenewalShifts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          subscriptionId: { type: "integer" },
          prevStartDate: { type: "string" },
          prevEndDate: { type: ["string", "null"] },
          newStartDate: { type: "string" },
          newEndDate: { type: ["string", "null"] },
          shiftedDays: { type: "integer" },
        },
      },
    },
  },
};

export const editStartDateSchema = {
  params: {
    type: "object",
    required: ["subscriptionId"],
    properties: {
      subscriptionId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["startDate"],
    properties: {
      startDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
    },
  },
  response: {
    200: subscriptionWithRenewalShiftsSchema,
    400: errorSchema,
    404: errorSchema,
  },
};

export const compensateDaysSchema = {
  params: {
    type: "object",
    required: ["subscriptionId"],
    properties: {
      subscriptionId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["fromDate", "toDate", "reason"],
    properties: {
      fromDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      toDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      reason: { type: "string", minLength: 1 },
    },
  },
  response: {
    200: subscriptionWithRenewalShiftsSchema,
    400: errorSchema,
    404: errorSchema,
  },
};

export const changeFixedSchedulesSchema = {
  params: {
    type: "object",
    required: ["subscriptionId"],
    properties: {
      subscriptionId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["scheduleIds"],
    properties: {
      scheduleIds: { type: "array", items: { type: "integer" }, minItems: 0 },
      reason: { type: "string" },
      // Per-slot deferred start dates. Map of scheduleId -> YYYY-MM-DD.
      // Set when the admin picks a slot full this week and accepts the
      // suggested first-available date from the picker.
      scheduleStartDates: {
        type: "object",
        additionalProperties: {
          type: "string",
          pattern: "^\\d{4}-\\d{2}-\\d{2}$",
        },
      },
    },
  },
  response: {
    200: subscriptionDetailSchema,
    400: errorSchema,
    404: errorSchema,
  },
};

export const listScheduleChangesSchema = {
  params: {
    type: "object",
    required: ["subscriptionId"],
    properties: {
      subscriptionId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        changes: { type: "array", items: scheduleChangeEntrySchema },
      },
    },
    404: errorSchema,
  },
};
