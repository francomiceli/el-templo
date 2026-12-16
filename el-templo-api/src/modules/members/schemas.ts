/**
 * Fastify JSON schemas for Members API request/response validation.
 */
import { manualOriginSchema } from "../marketing/schemas";

import {
  activatedInvitationProperties,
  invitationErrorProperties,
} from "../referrals/invitation-schemas";

// =============================================================================
// Shared response fragments
// =============================================================================

const memberListItemSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    email: { type: "string" },
    firstName: { type: ["string", "null"] },
    lastName: { type: ["string", "null"] },
    phone: { type: ["string", "null"] },
    dni: { type: ["string", "null"] },
    documentType: { type: ["string", "null"] },
    photoUrl: { type: ["string", "null"] },
    level: { type: "string" },
    branchId: { type: "integer" },
    branchName: { type: "string" },
    // Phase 103 (R10): first-class status enum (replaces the legacy
    // isActive boolean). Nullable to match the DB column (staff rows are
    // NULL — though staff are filtered out of member list endpoints).
    status: {
      type: ["string", "null"],
      enum: ["freemium", "prueba", "activo", "inactivo", "wellhub", null],
    },
    planName: { type: ["string", "null"] },
    segment: { type: ["string", "null"] },
    avatarType: { type: ["string", "null"] },
    // Vencimiento countdown source: active/paused subscription end date
    // (YYYY-MM-DD) or null. The pill label is derived client-side.
    endDate: { type: ["string", "null"] },
    createdAt: { type: "string" },
    // Phase 102 (R7): true iff user has ≥1 is_trial=TRUE booking.
    hasUsedTrial: { type: "boolean" },
    // Fase 194 (D-18): tiene una invitación `active` (chip "Invitación").
    isInvited: { type: "boolean" },
    // Fase 204 (D-01/D-03): gympass_id presente / etiqueta Wellhub visible
    // (gympass_id y no socio activo).
    isWellhub: { type: "boolean" },
    showWellhubLabel: { type: "boolean" },
  },
} as const;

const onboardingProfileSchema = {
  type: ["object", "null"],
  properties: {
    goalType: { type: "string" },
    goalLabel: { type: "string" },
    experienceLevel: { type: "string" },
    experienceLabel: { type: "string" },
    trainingFocus: { type: "string" },
    focusLabel: { type: "string" },
    motivationStyle: { type: "string" },
    motivationLabel: { type: "string" },
    completedAt: { type: ["string", "null"] },
  },
} as const;

const memberProfileSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    email: { type: "string" },
    firstName: { type: ["string", "null"] },
    lastName: { type: ["string", "null"] },
    phone: { type: ["string", "null"] },
    dni: { type: ["string", "null"] },
    documentType: { type: ["string", "null"] },
    photoUrl: { type: ["string", "null"] },
    address: { type: ["string", "null"] },
    dateOfBirth: { type: ["string", "null"] },
    gender: { type: ["string", "null"] },
    emergencyContactName: { type: ["string", "null"] },
    emergencyContactPhone: { type: ["string", "null"] },
    emergencyContactRelationship: { type: ["string", "null"] },
    role: { type: "string" },
    level: { type: "string" },
    branchId: { type: "integer" },
    branchName: { type: "string" },
    // Domiciliación (España): país de la sede — el admin gatea la sección
    // SEPA de la ficha con branchCountry === 'ES'.
    branchCountry: { type: "string" },
    // Phase 103 (R10): see memberListItemSchema.status.
    status: {
      type: ["string", "null"],
      enum: ["freemium", "prueba", "activo", "inactivo", "wellhub", null],
    },
    // Etiqueta de membresía: override manual (null = automático) + efectiva ya
    // resuelta (override ?? sub vigente ?? 'paga').
    membershipKindOverride: {
      type: ["string", "null"],
      enum: ["paga", "bonificada", "staff", null],
    },
    // null solo para roles ciegos a las finanzas (members/finance-blind.ts).
    membershipKindEffective: {
      type: ["string", "null"],
      enum: ["paga", "bonificada", "staff", null],
    },
    segment: { type: ["string", "null"] },
    segmentUpdatedAt: { type: ["string", "null"] },
    avatarType: { type: ["string", "null"] },
    createdAt: { type: "string" },
    updatedAt: { type: "string" },
    onboardingProfile: onboardingProfileSchema,
    // Phase 102 (R7): true iff user has ≥1 is_trial=TRUE booking.
    hasUsedTrial: { type: "boolean" },
    // Fase 204 (D-02/D-03): ver memberListItemSchema.
    isWellhub: { type: "boolean" },
    showWellhubLabel: { type: "boolean" },
    // Phase 114 (D-38): lead-lifecycle fields. Fastify's response
    // serializer strips unlisted fields (see Plan 106-04), so these must
    // be declared explicitly. `createdBy` allows additionalProperties:true
    // because the object shape is small + closed in practice but the
    // serializer escape hatch matches the Plan 106-04 precedent for
    // optional denormalized JOIN payloads.
    leadStatus: {
      type: ["string", "null"],
      enum: ["en_seguimiento", "ganado", "perdido", null],
    },
    leadNotes: { type: ["string", "null"] },
    purchasedPlanId: { type: ["integer", "null"] },
    purchasedPlanName: { type: ["string", "null"] },
    createdBy: {
      type: ["object", "null"],
      additionalProperties: true,
      properties: {
        userId: { type: "integer" },
        name: { type: "string" },
      },
    },
    // Latest non-cancelled trial booking (see types.ts MemberProfile.latestTrial).
    // Same Fastify-strips-unlisted-fields gotcha applies — must be declared.
    latestTrial: {
      type: ["object", "null"],
      additionalProperties: true,
      properties: {
        bookingId: { type: "integer" },
        bookingDate: { type: "string" },
        startTime: { type: "string" },
        branchName: { type: "string" },
        attended: {
          type: ["string", "null"],
          enum: ["si", "no", null],
        },
      },
    },
    // Domiciliación bancaria (SEPA) — fila 1:1 de user_sepa_details, NULL si
    // nunca se cargó. Mismo gotcha del serializer: hay que declararla.
    sepaDetails: {
      type: ["object", "null"],
      additionalProperties: true,
      properties: {
        debtorName: { type: ["string", "null"] },
        address: { type: ["string", "null"] },
        postalCode: { type: ["string", "null"] },
        city: { type: ["string", "null"] },
        country: { type: "string" },
        nif: { type: ["string", "null"] },
        iban: { type: ["string", "null"] },
        stopFrom: { type: ["string", "null"] },
      },
    },
  },
} as const;

const noteSchema = {
  type: "object",
  properties: {
    id: { type: "integer" },
    userId: { type: "integer" },
    authorId: { type: "integer" },
    authorName: { type: "string" },
    content: { type: "string" },
    createdAt: { type: "string" },
    updatedAt: { type: "string" },
  },
} as const;

const errorSchema = {
  type: "object",
  properties: {
    error: { type: "string" },
    message: { type: "string" },
  },
} as const;

// =============================================================================
// Member Endpoints
// =============================================================================

export const listMembersSchema = {
  querystring: {
    type: "object",
    properties: {
      search: { type: "string" },
      branchId: { type: "integer" },
      multiBranch: { type: "boolean" },
      level: {
        type: "string",
        enum: ["kairos", "alfa", "delta", "sigma", "omega", "spartan"],
      },
      planId: { type: "integer" },
      // Phase 136 (D-01): Attendance label replaces the legacy 6-value
      // behavioral segment. Fastify rejects values outside this enum with a
      // 400 before the handler — keep it aligned with the admin filter (plan
      // 05) so legitimate `?segment=alerta` requests are not rejected.
      segment: {
        type: "string",
        enum: ["optima", "regular", "alerta", "ausente"],
      },
      avatarType: { type: "string" },
      country: { type: "string", enum: ["AR", "ES"] },
      debtorOnly: { type: "boolean" },
      // Phase 103 (R8): first-class users.status filter. "todos" = no-op
      // (default). The Phase 102 'alumnos'/'leads' values are no longer
      // accepted — admin-app updated in lockstep (no shim, per SPEC).
      status: {
        type: "string",
        enum: ["todos", "freemium", "prueba", "activo", "inactivo", "wellhub"],
      },
      // Fase 194-20 (D-18): origen del alumno. Enum de un valor, extensible;
      // Fastify rechaza cualquier otro con 400 antes del handler.
      origin: { type: "string", enum: ["invitacion"] },
      // Fase 204 D-07: "Solo Wellhub" (no finance-gated, combinable con status).
      wellhubOnly: { type: "boolean" },
      page: { type: "integer", minimum: 1, default: 1 },
      limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        members: { type: "array", items: memberListItemSchema },
        total: { type: "integer" },
        page: { type: "integer" },
        limit: { type: "integer" },
        // Phase 101: sum of active debt amounts across the filtered set,
        // grouped by currency. Empty array when no debts match.
        totalDebtByCurrency: {
          type: "array",
          items: {
            type: "object",
            properties: {
              currency: { type: "string" },
              amount: { type: "integer" },
            },
          },
        },
      },
    },
  },
};

/**
 * Lightweight member typeahead for scheduling dialogs. Returns only the fields
 * needed to render an autocomplete option (id/name/dni); see listMembers for
 * the heavyweight, filterable listing.
 */
export const searchMembersSchema = {
  querystring: {
    type: "object",
    required: ["search"],
    properties: {
      search: { type: "string", minLength: 1 },
      limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
      membershipKind: { type: "string", enum: ["paga", "bonificada", "staff"] },
      // 2026-09-26 (feat/admin-sede-visitantes): flag explícito del picker —
      // ver MemberSearchParams.includeOtherBranches.
      includeOtherBranches: { type: "boolean" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        members: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "integer" },
              firstName: { type: ["string", "null"] },
              lastName: { type: ["string", "null"] },
              dni: { type: ["string", "null"] },
              planName: { type: ["string", "null"] },
              status: { type: ["string", "null"] },
              // Fase 204 (D-09): badge Wellhub en el buscador de Cobros.
              isWellhub: { type: "boolean" },
              showWellhubLabel: { type: "boolean" },
              isOtherBranch: { type: "boolean" },
              visitorBranchId: { type: "integer" },
              visitorBranchName: { type: ["string", "null"] },
            },
          },
        },
      },
    },
    400: errorSchema,
  },
};

export const getMemberSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  response: {
    // `ownPhotoUrl` (2026-11-19): foto propia aprobada del alumno, firmada del
    // bucket privado, para la ficha cuando el staff no cargó una. Sin declararla
    // acá el serializador la descartaría en silencio.
    200: {
      ...memberProfileSchema,
      properties: {
        ...memberProfileSchema.properties,
        ownPhotoUrl: { type: ["string", "null"] },
        // Fase 228 (REQ-13): objetivo del ping pong I. Sin declararlo el serializador lo descarta.
        caminoGoal: { type: ["string", "null"] },
      },
    },
    404: errorSchema,
  },
};

/**
 * DELETE /api/admin/members/:userId schema.
 *
 * The `userId` params schema is REQUIRED for coercion: without it Fastify
 * leaves `request.params.userId` as the raw string, and the soft-delete cascade
 * forwards that string into SubscriptionService.cancelSubscription. Phase 137's
 * _cancelSubscription does a strict `subRow.userId !== userId` JS comparison
 * (number vs string) that fails for a string param — the cancel silently throws
 * NotFoundError (swallowed by the route) and the subscription is never
 * cancelled. `type: "integer"` makes Fastify coerce to a number so the
 * comparison holds. Mirrors every sibling :userId route, which all carry a
 * params schema.
 */
export const deleteMemberSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer", minimum: 1 },
    },
  },
  // NO response schema: the SUB_HAS_ACTIVE_TRANSACTIONS 400 returns a structured
  // body { error, message, code, details } and a serializer bound to the plain
  // errorSchema (error+message only) would strip `code`/`details` that the admin
  // frontend depends on. Params coercion is the whole point of this schema.
};

/**
 * Soft-register schema for SP (sesión de prueba) lead capture.
 * Receptionist-friendly 4-field create — full data is filled in on conversion.
 */
export const createTrialMemberSchema = {
  body: {
    type: "object",
    additionalProperties: false,
    required: ["firstName", "lastName", "phone", "branchId"],
    properties: {
      firstName: { type: "string", minLength: 1, maxLength: 100 },
      lastName: { type: "string", minLength: 1, maxLength: 100 },
      phone: { type: "string", minLength: 1, maxLength: 30 },
      branchId: { type: "integer" },
      // Fase 195-07 (D-18): "¿Cómo nos conoció?" y campaña opcional. Se
      // declaran acá porque additionalProperties:false las borraría (AJV
      // removeAdditional) antes de llegar a la ruta.
      origin: manualOriginSchema,
      campaign: { type: "string", maxLength: 150 },
      // Fase 194 D-24 "Lo invita": socio que invita. Opcional: sin él el alta
      // es la de siempre. Se valida server-side (gimnasio, membresía, cupo).
      inviterId: { type: "integer", minimum: 1 },
    },
  },
  response: {
    // Fase 194 D-24: con `inviterId` la respuesta suma `invitation` (accesos
    // activados) o `invitationError` (el lead se creó pero la activación falló).
    // Sin declararlos acá el serializador los descartaría en silencio.
    201: {
      ...memberProfileSchema,
      properties: {
        ...memberProfileSchema.properties,
        invitation: {
          type: ["object", "null"],
          properties: activatedInvitationProperties,
        },
        invitationError: {
          type: ["object", "null"],
          properties: invitationErrorProperties,
        },
      },
    },
    // `reason`: motivo estable de una regla de invitación (cupo, membresía...).
    409: {
      ...errorSchema,
      properties: { ...errorSchema.properties, reason: { type: "string" } },
    },
  },
};

/**
 * POST /api/admin/members/:userId/convert-to-trial schema.
 *
 * Converts a freemium member into a sesión-de-prueba lead. branchId is the
 * physical sede where the trial will happen (validated as non-virtual in the
 * service). createdBy is NOT accepted from the client — it's sourced from the
 * JWT (additionalProperties:false strips any spoof attempt, same guard as
 * createTrialMemberSchema).
 */
export const convertToTrialSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer", minimum: 1 },
    },
  },
  body: {
    type: "object",
    additionalProperties: false,
    required: ["branchId"],
    properties: {
      branchId: { type: "integer" },
      // Fase 165 (D-02): teléfono opcional del lead. AJV lo acota (T-165-04);
      // el service exige uno (perfil o body) antes de convertir. WR-03: el
      // pattern exige al menos 6 dígitos, así "formato laxo" (D-04) igual
      // significa "un teléfono con dígitos" — cierra el bypass de CR-01 en el
      // borde ("." / "-" / "x" ya no pasan el transporte).
      phone: {
        type: "string",
        minLength: 1,
        maxLength: 30,
        pattern: "(\\D*\\d){6,}",
      },
    },
  },
  response: {
    200: memberProfileSchema,
    409: errorSchema,
  },
};

/**
 * Phase 114 (D-27/D-28): PATCH /api/admin/leads/:userId schema.
 *
 * - leadStatus must be one of the 3 enum values.
 * - leadNotes is string|null (max 2000); the service normalizes '' → null.
 * - purchasedPlanId is int|null ("Plan comprado"); coherencia con leadStatus
 *   ('ganado' ⇔ plan cargado) se valida en MemberService.updateLead — 409.
 * - additionalProperties:false closes the body — unknown keys are stripped
 *   silently by Fastify's default AJV (removeAdditional=true), mirroring the
 *   spoof guard pattern on createTrialMemberSchema (Plan 02 / SUMMARY 114-02).
 */
export const startFollowupSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer", minimum: 1 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        followupStartedAt: { type: "string" },
      },
    },
  },
} as const;

export const updateLeadSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer", minimum: 1 },
    },
  },
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      leadStatus: {
        type: "string",
        enum: ["en_seguimiento", "ganado", "perdido"],
      },
      leadNotes: {
        anyOf: [{ type: "string", maxLength: 2000 }, { type: "null" }],
      },
      purchasedPlanId: {
        anyOf: [{ type: "integer", minimum: 1 }, { type: "null" }],
      },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        userId: { type: "integer" },
        leadStatus: {
          anyOf: [
            {
              type: "string",
              enum: ["en_seguimiento", "ganado", "perdido"],
            },
            { type: "null" },
          ],
        },
        leadNotes: {
          anyOf: [{ type: "string" }, { type: "null" }],
        },
        purchasedPlanId: {
          anyOf: [{ type: "integer" }, { type: "null" }],
        },
        purchasedPlanName: {
          anyOf: [{ type: "string" }, { type: "null" }],
        },
        status: {
          anyOf: [
            {
              type: "string",
              enum: ["freemium", "prueba", "activo", "inactivo", "wellhub"],
            },
            { type: "null" },
          ],
        },
        createdBy: {
          anyOf: [
            {
              type: "object",
              properties: {
                userId: { type: "integer" },
                name: { type: "string" },
              },
            },
            { type: "null" },
          ],
        },
      },
    },
    400: errorSchema,
    // 403 carries an extra `code` field (BRANCH_OUT_OF_SCOPE) so the admin
    // frontend can disambiguate scope denial from generic 403s.
    403: {
      type: "object",
      properties: {
        error: { type: "string" },
        message: { type: "string" },
        code: { type: "string" },
      },
    },
    404: errorSchema,
    409: errorSchema,
  },
} as const;

/**
 * POST /api/admin/members — alta de socio asistida.
 *
 * Fase 169 (D-08, auditoría de mass-assignment): el handler SPREADEA el body
 * del request dentro del input de `createMember` (`members/routes.ts:650-655`),
 * así que este schema es lo único que separa el
 * payload del cliente del input del service. Sin `additionalProperties: false`
 * una propiedad desconocida —`tenantId` el primero— viajaba entera hasta
 * `createMember`; hoy el service enumera campos en su `.values()`, pero eso es
 * una costumbre, no un contrato, y el spread la deja a un renglón de dejar de
 * serlo.
 *
 * La regla que cierra: el gimnasio SALE SIEMPRE DEL SERVIDOR
 * (`scope.tenantId` / `TenantContext`), JAMÁS de un payload, de una query
 * string ni del JWT — texto canónico en `src/db/schema/tenant-column.ts:11-16`.
 * Es exactamente el mismo contrato que el precedente de `routes.ts:766`
 * ("Phase 114 D-31: createdBy comes from the JWT, never the request body"), un
 * escalón más arriba.
 *
 * Cerrar el schema NO rompe clientes viejos: Fastify compila ajv con
 * `removeAdditional: true` por default, así que una propiedad desconocida se
 * strippea en silencio (mismo comportamiento que documenta `updateLeadSchema`
 * más arriba), no produce un 400.
 */
export const createMemberSchema = {
  body: {
    type: "object",
    additionalProperties: false,
    required: ["email", "firstName", "lastName", "phone", "dni", "branchId"],
    properties: {
      email: { type: "string", format: "email" },
      firstName: { type: "string", minLength: 1 },
      lastName: { type: "string", minLength: 1 },
      phone: { type: "string", minLength: 1 },
      // users.dni es VARCHAR(20): más largo era un 500 "Data too long"
      // (Sentry NODE-7A, 2026-12-01). Mismo tope que el registro (auth).
      dni: { type: "string", minLength: 1, maxLength: 20 },
      documentType: {
        type: "string",
        enum: ["DNI", "Pasaporte", "NIE", "NIF", "Otro"],
      },
      address: { type: "string", maxLength: 500 },
      branchId: { type: "integer" },
      planId: { type: "integer" },
      level: {
        type: "string",
        enum: ["kairos", "alfa", "delta", "sigma", "omega", "spartan"],
      },
      dateOfBirth: {
        type: ["string", "null"],
        pattern: "^\\d{4}-\\d{2}-\\d{2}$",
      },
      gender: {
        type: "string",
        enum: ["male", "female", "other", "unspecified"],
      },
      emergencyContactName: { type: "string" },
      emergencyContactPhone: { type: "string" },
      emergencyContactRelationship: { type: "string" },
      // Phase 157-03 (REF-03, D-08): referidor del canal asistido. Se valida
      // server-side en el handler (socio real); opcional, nunca bloquea el alta.
      referredBy: { type: "integer" },
    },
  },
  response: {
    201: memberProfileSchema,
    409: errorSchema,
  },
};

export const updateMemberSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    // Phase 105 (D-11): close the schema so legacy admin clients posting
    // `debt`/`isDebtor`/`debtAmount`/`debtCurrency`/`debtNote` get a 400
    // with a clear validation error. The new finance model exposes the
    // dedicated POST /transactions endpoint (Phase 106+) for any
    // debt/payment workflow.
    additionalProperties: false,
    properties: {
      // Email is only honored when the member has no email on file yet
      // (trial → alumno conversion). The service ignores it once one is set,
      // since it's the member's app login identity. See updateMember.
      email: { type: "string", format: "email" },
      firstName: { type: "string" },
      lastName: { type: "string" },
      phone: { type: "string" },
      // VARCHAR(20): ver createMemberSchema (Sentry NODE-7A).
      dni: { type: "string", maxLength: 20 },
      documentType: {
        type: ["string", "null"],
        enum: ["DNI", "Pasaporte", "NIE", "NIF", "Otro", null],
      },
      photoUrl: { type: ["string", "null"] },
      address: { type: ["string", "null"], maxLength: 500 },
      // 2026-12-03: mismo formato que el alta; el rango lo valida date-of-birth.ts.
      dateOfBirth: {
        type: ["string", "null"],
        pattern: "^\\d{4}-\\d{2}-\\d{2}$",
      },
      gender: {
        type: ["string", "null"],
        enum: ["male", "female", "other", "unspecified", null],
      },
      emergencyContactName: { type: ["string", "null"] },
      emergencyContactPhone: { type: ["string", "null"] },
      emergencyContactRelationship: { type: ["string", "null"] },
      branchId: { type: "integer" },
      level: {
        type: "string",
        enum: ["kairos", "alfa", "delta", "sigma", "omega", "spartan"],
      },
      // Override manual de la etiqueta de membresía. null = automático (vuelve a
      // valer la etiqueta auto-calculada de la suscripción).
      membershipKindOverride: {
        type: ["string", "null"],
        enum: ["paga", "bonificada", "staff", null],
      },
      // Domiciliación bancaria (SEPA) — solo la envía el admin cuando la
      // sucursal del socio es de España. Cerrado (additionalProperties:false)
      // como el resto del body. El service normaliza y valida el IBAN.
      sepaDetails: {
        type: "object",
        additionalProperties: false,
        properties: {
          debtorName: { type: ["string", "null"], maxLength: 150 },
          address: { type: ["string", "null"], maxLength: 255 },
          postalCode: { type: ["string", "null"], maxLength: 10 },
          city: { type: ["string", "null"], maxLength: 100 },
          country: { type: ["string", "null"], maxLength: 2 },
          nif: { type: ["string", "null"], maxLength: 20 },
          // 34 es el máximo ISO; el límite alto (42) tolera espacios de
          // formato que el service quita al normalizar.
          iban: { type: ["string", "null"], maxLength: 42 },
          // Mes "YYYY-MM" desde el que deja de domiciliarse. null = sigue.
          stopFrom: {
            anyOf: [
              { type: "string", pattern: "^[0-9]{4}-(0[1-9]|1[0-2])$" },
              { type: "null" },
            ],
          },
        },
      },
    },
  },
  response: {
    200: memberProfileSchema,
    403: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
};

export const resetMemberPasswordSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  response: {
    204: { type: "null" },
    400: errorSchema,
    403: errorSchema,
    404: errorSchema,
  },
};

/**
 * Fase 204 (D-20): card "Wellhub" de la ficha. `wellhub` es null cuando la
 * persona no tiene `gympass_id`. Todo campo va declarado: fast-json-stringify
 * descarta lo que no está en el schema.
 */
const wellhubBookingSummaryProperties = {
  bookingId: { type: "integer" },
  date: { type: "string" },
  startTime: { type: "string" },
  activityName: { type: "string" },
  branchName: { type: "string" },
} as const;

export const memberWellhubCardSchema = {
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
        wellhub: {
          type: ["object", "null"],
          properties: {
            gympassId: { type: "string" },
            linkedSince: { type: ["string", "null"] },
            lastVisitDate: { type: ["string", "null"] },
            visitsThisMonth: { type: "integer" },
            visitsTotal: { type: "integer" },
            manualVisitsTotal: { type: "integer" },
            branchesVisited: { type: "array", items: { type: "string" } },
            nextWellhubBooking: {
              type: ["object", "null"],
              properties: wellhubBookingSummaryProperties,
            },
            recentWellhubBookings: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  ...wellhubBookingSummaryProperties,
                  status: { type: "string" },
                },
              },
            },
            showLabel: { type: "boolean" },
            canConvert: { type: "boolean" },
            canMerge: { type: "boolean" },
            hasLoggedIn: { type: "boolean" },
          },
        },
      },
    },
    404: errorSchema,
  },
};

/**
 * Fase 204 (D-17/D-26): "Enviar acceso a la app". Resetea la contraseña a la
 * temporal y manda el mail de contraseña (best-effort: `emailSent`).
 */
export const memberAppAccessSchema = {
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
        ok: { type: "boolean" },
        emailSent: { type: "boolean" },
      },
    },
    400: errorSchema,
    403: errorSchema,
    404: errorSchema,
  },
};

/**
 * Fase 204 (D-05/D-21): "Unir con alumno existente". `:userId` es el duplicado
 * Wellhub a absorber y `targetUserId` el alumno que lo recibe.
 */
export const memberWellhubMergeSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["targetUserId"],
    additionalProperties: false,
    properties: {
      targetUserId: { type: "integer", minimum: 1 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        ok: { type: "boolean" },
        targetUserId: { type: "integer" },
        moved: {
          type: "object",
          properties: {
            bookings: { type: "integer" },
            attendance: { type: "integer" },
            wellhubBookings: { type: "integer" },
            notes: { type: "integer" },
          },
        },
      },
    },
    400: errorSchema,
    403: errorSchema,
    404: errorSchema,
    409: errorSchema,
  },
};

export const checkDniSchema = {
  querystring: {
    type: "object",
    required: ["dni"],
    properties: {
      dni: { type: "string" },
      excludeUserId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        available: { type: "boolean" },
        existingMemberName: { type: "string" },
      },
    },
  },
};

// =============================================================================
// Check Duplicates (Phase 111 Plan 04 — REQ-4)
// =============================================================================

// Querystring schema for GET /admin/members/check-duplicates. Both dni and
// phone are optional at the schema level; the route handler enforces that
// at least one is provided (400 MISSING_QUERY) so the structured error body
// can carry the `code` field per Phase 110 D-05.
export const checkDuplicatesSchema = {
  querystring: {
    type: "object",
    properties: {
      dni: { type: "string" },
      phone: { type: "string" },
    },
    additionalProperties: false,
  },
  response: {
    200: {
      type: "object",
      properties: {
        matches: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "integer" },
              firstName: { type: ["string", "null"] },
              lastName: { type: ["string", "null"] },
              branchId: { type: "integer" },
              branchName: { type: "string" },
              isVirtual: { type: "boolean" },
              status: {
                type: ["string", "null"],
                enum: [
                  "freemium",
                  "prueba",
                  "activo",
                  "inactivo",
                  "wellhub",
                  null,
                ],
              },
              deletedAt: { type: ["string", "null"] },
              matchedField: { type: "string", enum: ["dni", "phone"] },
            },
          },
        },
      },
    },
    400: {
      type: "object",
      properties: {
        error: { type: "string" },
        message: { type: "string" },
        code: { type: "string" },
      },
    },
  },
};

// =============================================================================
// Export Endpoint
// =============================================================================

export const exportMembersSchema = {
  querystring: {
    type: "object",
    properties: {
      search: { type: "string" },
      branchId: { type: "integer" },
      multiBranch: { type: "boolean" },
      level: {
        type: "string",
        enum: ["kairos", "alfa", "delta", "sigma", "omega", "spartan"],
      },
      // Phase 103 (R8): export uses the same status enum as the list endpoint.
      status: {
        type: "string",
        enum: ["todos", "freemium", "prueba", "activo", "inactivo", "wellhub"],
      },
      planId: { type: "integer" },
      avatarType: { type: "string" },
      country: { type: "string", enum: ["AR", "ES"] },
      // Fase 204 D-07: mismo toggle "Solo Wellhub" que el listado.
      wellhubOnly: { type: "boolean" },
      // Phase 154 (ALUM-05): the caller (admin AlumnosPage) gates the "Nivel"
      // column server-side via this param. Absent = true (default preserves the
      // El Templo behavior). The Templo-surface flag lives front-only in
      // templo-config.ts; the API only respects the param (no Templo-ism here).
      includeGreekLevel: { type: "boolean" },
    },
  },
  // No response schema -- binary file response
};

/**
 * GET /api/admin/members/export-sepa — export mensual de domiciliación
 * bancaria (España). Siempre acotado a sedes con country='ES'; el default de
 * estado es 'activo' (solo socios con cuota vigente van al banco).
 */
export const exportSepaMembersSchema = {
  querystring: {
    type: "object",
    properties: {
      branchId: { type: "integer" },
      status: { type: "string", enum: ["activo", "todos"] },
    },
  },
  // No response schema -- binary file response
};

// =============================================================================
// Photo Upload Endpoint
// =============================================================================

export const uploadPhotoUrlSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["filename"],
    properties: {
      filename: { type: "string", minLength: 1, maxLength: 255 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        uploadUrl: { type: "string" },
        publicUrl: { type: "string" },
      },
    },
    404: errorSchema,
    503: errorSchema,
  },
};

// =============================================================================
// Notes Endpoints
// =============================================================================

export const listNotesSchema = {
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
        notes: { type: "array", items: noteSchema },
      },
    },
  },
};

/**
 * POST /admin/members/:userId/referrals — atribución retroactiva (fase 173).
 *
 * `referrerId` es lo único que viaja: el estado del vínculo, el canal, el
 * `createdBy` y el gimnasio los decide el servidor (DESC-05 y T-169-02). Un
 * body con `status` o `tenantId` no tiene efecto — no están en `properties` y
 * el serializador de respuesta solo emite los tres campos de abajo.
 */
export const assignReferrerSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["referrerId"],
    properties: {
      referrerId: { type: "integer", minimum: 1 },
    },
  },
  response: {
    201: {
      type: "object",
      properties: {
        status: { type: "string" },
        referrerId: { type: "integer" },
        referredId: { type: "integer" },
      },
    },
  },
};

export const createNoteSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["content"],
    properties: {
      content: { type: "string", minLength: 1 },
    },
  },
  response: {
    201: noteSchema,
  },
};

export const updateNoteSchema = {
  params: {
    type: "object",
    required: ["userId", "noteId"],
    properties: {
      userId: { type: "integer" },
      noteId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["content"],
    properties: {
      content: { type: "string", minLength: 1 },
    },
  },
  response: {
    200: noteSchema,
    403: errorSchema,
    404: errorSchema,
  },
};

export const deleteNoteSchema = {
  params: {
    type: "object",
    required: ["userId", "noteId"],
    properties: {
      userId: { type: "integer" },
      noteId: { type: "integer" },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        success: { type: "boolean" },
      },
    },
    403: errorSchema,
    404: errorSchema,
  },
};

// =============================================================================
// Session Level Counts (Phase 99 R11)
// =============================================================================

export const getMemberSessionLevelsSchema = {
  params: {
    type: "object",
    required: ["userId"],
    properties: {
      userId: { type: "integer", minimum: 1 },
    },
  },
  querystring: {
    type: "object",
    properties: {
      days: { type: "integer", minimum: 1, maximum: 365, default: 30 },
    },
  },
  response: {
    200: {
      type: "object",
      properties: {
        counts: {
          type: "array",
          items: {
            type: "object",
            properties: {
              level: {
                type: "string",
                // WR-03: kairos must be accepted in this RESPONSE enum. Once a
                // member is kairos, the level-counts aggregation yields a
                // {level:"kairos"} row; without this, Fastify response
                // serialization would strip or 500 that row.
                enum: ["kairos", "alfa", "delta", "sigma", "omega", "spartan"],
              },
              count: { type: "integer", minimum: 0 },
            },
            required: ["level", "count"],
            additionalProperties: false,
          },
        },
      },
      required: ["counts"],
    },
    401: errorSchema,
    403: errorSchema,
  },
};
