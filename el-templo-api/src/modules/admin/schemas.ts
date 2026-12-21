export const getSessionsSchema = {
  querystring: {
    type: "object",
    properties: {
      week: { type: "integer" },
      day: { type: "string" },
      levelGroup: { type: "string" },
      status: { type: "string", enum: ["pending_review", "approved"] },
      goalPlanType: { type: "string" },
      page: { type: "integer", minimum: 1, default: 1 },
      limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
      sortBy: { type: "string", enum: ["day", "week", "status"] },
      descending: { type: "boolean" },
    },
  },
};

export const sessionIdSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "integer" },
    },
  },
};

export const bulkApproveSchema = {
  body: {
    type: "object",
    required: ["ids"],
    properties: {
      ids: { type: "array", items: { type: "integer" }, minItems: 1 },
    },
  },
};

export const getWeekSummarySchema = {
  params: {
    type: "object",
    required: ["week"],
    properties: {
      week: { type: "integer" },
    },
  },
};

/**
 * Alcance de una generación: semana + (opcional) días, grupos de nivel y modo
 * por día. Lo comparten `POST /admin/generate` y `POST /admin/generate/impact`
 * para que el cartel de confirmación cuente EXACTAMENTE lo que el generador va
 * a borrar con ese mismo body.
 */
const generateScopeProperties = {
  week: { type: "integer", minimum: 1, maximum: 52 },
  days: {
    type: "array",
    items: {
      type: "string",
      enum: ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado"],
    },
  },
  levelGroups: {
    type: "array",
    items: { type: "string", enum: ["alfa_delta", "sigma", "omega"] },
  },
  // Phase 159 (SEM-01, D-02/D-03): per-day mode override, chosen by the
  // coach in /generate. Keyed by day name; additionalProperties carries
  // the per-day shape. NEVER a fixed value of `day_modes` (T-159-04) — the
  // PUT /admin/sessions/day-modes enum stays at ['regular','rom'].
  dayModes: {
    type: "object",
    additionalProperties: {
      type: "string",
      enum: ["regular", "rom", "combos", "tecnica"],
    },
  },
} as const;

export const generateWeekSchema = {
  body: {
    type: "object",
    required: ["week"],
    properties: {
      ...generateScopeProperties,
      regenerate: { type: "boolean", default: false },
    },
    // Phase 159 (T-159-02): mass-assignment defense — the varchar(10)
    // session_mode column has no CHECK, so this JSON Schema enum + closed
    // object is the only guardrail on the /generate request body.
    additionalProperties: false,
  },
};

/** POST /admin/generate/impact — mismo alcance que /generate, sin `regenerate`. */
export const regenerateImpactSchema = {
  body: {
    type: "object",
    required: ["week"],
    properties: generateScopeProperties,
    additionalProperties: false,
  },
};

export const getBlockPoolSchema = {
  querystring: {
    type: "object",
    required: ["route", "memberLevel"],
    properties: {
      route: { type: "string" },
      memberLevel: { type: "string" },
      excludeSessionId: { type: "integer" },
      excludeBlockId: { type: "integer" },
    },
  },
};

export const swapBlockSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["sourceBlockId"],
    properties: {
      sourceBlockId: { type: "integer" },
    },
  },
};

// ---------------------------------------------------------------------------
// Session Editing Schemas (Phase 15-03)
// ---------------------------------------------------------------------------

export const getExercisePoolSchema = {
  querystring: {
    type: "object",
    required: ["route", "blockId"],
    properties: {
      route: { type: "string" },
      contraction: { type: "string", enum: ["CON", "EXC", "ISO"] },
      blockId: { type: "integer" },
      pattern: { type: "string" },
    },
  },
};

export const searchExercisesSchema = {
  querystring: {
    type: "object",
    required: ["q"],
    properties: {
      q: { type: "string", minLength: 2, maxLength: 100 },
      contraction: { type: "string", enum: ["CON", "EXC", "ISO"] },
      blockId: { type: "integer" },
      limit: { type: "integer", minimum: 1, maximum: 100, default: 50 },
    },
  },
};

export const swapExerciseSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId", "prescriptionId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
      prescriptionId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["newExerciseId"],
    properties: {
      newExerciseId: { type: "integer" },
    },
  },
};

export const updatePrescriptionSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId", "prescriptionId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
      prescriptionId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    properties: {
      reps: { type: "integer", minimum: 0 },
      repsMax: { type: ["integer", "null"], minimum: 0 },
      seconds: { type: "integer", minimum: 0 },
      secondsMax: { type: ["integer", "null"], minimum: 0 },
      increment: { type: ["integer", "null"], minimum: 0 },
      rest: { type: "integer", minimum: 0 },
      notes: { type: ["string", "null"] },
      contraction: { type: "string", enum: ["CON", "EXC", "ISO"] },
      weighted: { type: "boolean" },
    },
    additionalProperties: false,
    // Un PATCH sin campos es un error del cliente (400), no del servidor.
    minProperties: 1,
  },
};

export const changeFormatSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["formatId", "formatName"],
    properties: {
      formatId: { type: "integer" },
      formatName: { type: "string" },
    },
  },
};

export const addExerciseSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["exerciseId"],
    properties: {
      exerciseId: { type: "integer" },
    },
  },
};

export const removeExerciseSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId", "prescriptionId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
      prescriptionId: { type: "integer" },
    },
  },
};

export const reorderExerciseSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId", "prescriptionId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
      prescriptionId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["direction"],
    properties: {
      direction: { type: "string", enum: ["up", "down"] },
    },
  },
};

export const resetSessionSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "integer" },
    },
  },
};

export const getCompatibleFormatsSchema = {
  querystring: {
    type: "object",
    required: ["blockRole", "level", "intensity"],
    properties: {
      blockRole: { type: "string" },
      level: { type: "string" },
      intensity: { type: "integer", minimum: 0, maximum: 100 },
    },
  },
};

export const getPreviewSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "integer" },
    },
  },
  querystring: {
    type: "object",
    properties: {
      memberLevel: { type: "string" },
    },
  },
};

// ---------------------------------------------------------------------------
// Format Params Schema (Phase 16-02)
// ---------------------------------------------------------------------------

export const updateFormatParamsSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["formatParams"],
    properties: {
      formatParams: { type: "object" },
    },
  },
};

// ---------------------------------------------------------------------------
// Custom Title Schema (Phase 100 — games format / INITIUM custom titles)
// ---------------------------------------------------------------------------

export const updateCustomTitleSchema = {
  params: {
    type: "object" as const,
    required: ["sessionId", "blockId"] as const,
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
    },
  },
  body: {
    type: "object" as const,
    required: ["customTitle"] as const,
    properties: {
      customTitle: {
        type: ["string", "null"],
        maxLength: 100,
      },
    },
    additionalProperties: false,
  },
};

// ---------------------------------------------------------------------------
// Mobility Schemas (Phase 17-02)
// ---------------------------------------------------------------------------

export const getMobilityPoolSchema = {
  querystring: {
    type: "object",
    required: ["blockRoute"],
    properties: {
      blockRoute: { type: "string" },
    },
  },
};

export const swapMobilityExerciseSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["newExerciseId"],
    properties: {
      newExerciseId: { type: "integer" },
    },
  },
};

// ---------------------------------------------------------------------------
// Saved Blocks Schemas (Phase 16-07)
// ---------------------------------------------------------------------------

export const saveBlockSchema = {
  body: {
    type: "object",
    required: ["blockId", "name"],
    properties: {
      blockId: { type: "integer" },
      name: { type: "string", minLength: 1, maxLength: 150 },
    },
  },
};

export const updateBlockRoleSchema = {
  params: {
    type: "object",
    required: ["sessionId", "blockId"],
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
    },
  },
  body: {
    type: "object",
    required: ["role"],
    properties: {
      role: { type: "string", enum: ["ATHLOS", "EPIKOS"] },
    },
  },
};

// ---------------------------------------------------------------------------
// Block Route Update Schema (coach-override of generated route code)
// ---------------------------------------------------------------------------

export const updateBlockRouteSchema = {
  params: {
    type: "object" as const,
    required: ["sessionId", "blockId"] as const,
    properties: {
      sessionId: { type: "integer" },
      blockId: { type: "integer" },
    },
  },
  body: {
    type: "object" as const,
    required: ["route"] as const,
    properties: {
      route: { type: "string", minLength: 1, maxLength: 20 },
    },
    additionalProperties: false,
  },
};

export const listRoutesSchema = {
  response: {
    200: {
      type: "object" as const,
      required: ["routes"] as const,
      properties: {
        routes: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "code"],
            properties: {
              id: { type: "integer" },
              code: { type: "string" },
              displayName: { type: ["string", "null"] },
            },
          },
        },
      },
    },
  },
};

export const deleteSavedBlockSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "integer" },
    },
  },
};

// ---------------------------------------------------------------------------
// Batch endpoints (N+1 fixes)
// ---------------------------------------------------------------------------

export const getDaySessionDetailsSchema = {
  querystring: {
    type: "object",
    required: ["week", "day"],
    properties: {
      week: { type: "integer", minimum: 1, maximum: 52 },
      day: {
        type: "string",
        enum: ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado"],
      },
      goalPlanType: { type: "string" },
    },
  },
};

// ---------------------------------------------------------------------------
// Dimension Proposal Review Schemas (Phase 125-02 — TREE-03)
// ---------------------------------------------------------------------------

export const listProposalsQuerySchema = {
  querystring: {
    type: "object" as const,
    properties: {
      route: { type: "string", maxLength: 20 },
      status: { type: "string", enum: ["pending", "accepted", "rejected"] },
    },
    additionalProperties: false,
  },
};

export const acceptProposalSchema = {
  params: {
    type: "object" as const,
    required: ["id"] as const,
    properties: {
      id: { type: "integer" },
    },
  },
  body: {
    type: "object" as const,
    properties: {
      // Escalón de progresión (rank); null = off-backbone (linear/unknown).
      proposedStep: { type: ["integer", "null"] },
      // Habilidad (variante paralela); null = va en el backbone.
      proposedHabilidad: { type: ["string", "null"], maxLength: 100 },
      proposedRoute: { type: "string", minLength: 1, maxLength: 20 },
    },
    additionalProperties: false,
  },
};

/**
 * GET /admin/exercises/route-progression-map — the per-route progression model
 * (strategy + ordered step tokens + Habilidad vocab) the review screen consumes.
 * Keyed by route code; additionalProperties carries the per-route shape.
 */
export const routeProgressionMapSchema = {
  response: {
    200: {
      type: "object" as const,
      additionalProperties: {
        type: "object" as const,
        properties: {
          strategy: { type: "string", enum: ["token", "linear", "excluded"] },
          steps: { type: "array", items: { type: "string" } },
          habilidades: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

export const rejectProposalSchema = {
  params: {
    type: "object" as const,
    required: ["id"] as const,
    properties: {
      id: { type: "integer" },
    },
  },
};

export const bulkAcceptSchema = {
  body: {
    type: "object" as const,
    required: ["ids"] as const,
    properties: {
      ids: { type: "array", items: { type: "integer" }, minItems: 1 },
    },
    additionalProperties: false,
  },
};

export const getCompatibleFormatsBatchSchema = {
  body: {
    type: "object",
    required: ["blocks"],
    properties: {
      blocks: {
        type: "array",
        items: {
          type: "object",
          required: ["blockRole", "level", "intensity"],
          properties: {
            blockRole: { type: "string" },
            level: { type: "string" },
            intensity: { type: "integer", minimum: 0, maximum: 100 },
          },
        },
        minItems: 1,
        maxItems: 10,
      },
    },
  },
};
