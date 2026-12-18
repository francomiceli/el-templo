/**
 * JSON Schemas + interfaces tipadas de las rutas admin de `modules/communications`
 * (Fase 193). Mismo patrón del repo que `modules/tv/schemas.ts`: el schema de
 * validación y la interfaz que lo describe viven en el MISMO archivo, así el
 * handler tipa `request.body`/`request.params` contra lo que Fastify
 * realmente validó.
 *
 * T-193-11: el JSON Schema (`enum`, `maxLength`, `additionalProperties: false`)
 * es la PRIMERA línea de defensa — pero NO alcanza para D-05 (rechazar rutas
 * fuera de la lista curada): `destinationSection` es un string libre acá
 * porque solo `destinations.ts#validateDestination` conoce `APP_SECTIONS`. El
 * handler llama `validateDestination` DESPUÉS de que este schema valida la
 * forma.
 */
import { EXERCISE_LINE_SCHEMA } from "../share/year-exercise-lines";

const DESTINATION_TYPE_ENUM = ["app_section", "whatsapp_sales"] as const;
const FREQUENCY_TYPE_ENUM = ["once", "every_n_days", "every_open"] as const;
const STATUS_ENUM = ["draft", "active", "paused"] as const;
const PLACEMENT_ENUM = ["popup", "tarjeta"] as const;
const SEGMENT_ENUM = ["optima", "regular", "alerta", "ausente"] as const;
/** Formato `YYYY-MM-DD` — mismo criterio que `tv_class_state.class_date` (mode:"string"). */
const DATE_PATTERN = "^\\d{4}-\\d{2}-\\d{2}$";

// ── GET /admin/avisos ───────────────────────────────────────────────────────

export const listAvisosQuerySchema = {
  querystring: {
    type: "object",
    properties: {
      placement: { type: "string", enum: PLACEMENT_ENUM },
    },
    additionalProperties: false,
  },
};

// ── POST /admin/avisos ──────────────────────────────────────────────────────

export const createAvisoSchema = {
  body: {
    type: "object",
    required: [
      "placement",
      "title",
      "body",
      "buttonText",
      "destinationType",
      "frequencyType",
    ],
    properties: {
      placement: { type: "string", enum: PLACEMENT_ENUM },
      title: { type: "string", minLength: 1, maxLength: 200 },
      body: { type: "string", minLength: 1 },
      buttonText: { type: "string", minLength: 1, maxLength: 60 },
      destinationType: { type: "string", enum: DESTINATION_TYPE_ENUM },
      destinationSection: { type: ["string", "null"], maxLength: 40 },
      whatsappText: { type: ["string", "null"], maxLength: 300 },
      frequencyType: { type: "string", enum: FREQUENCY_TYPE_ENUM },
      frequencyDays: { type: ["integer", "null"], minimum: 1 },
      status: { type: "string", enum: STATUS_ENUM },
      startsOn: { type: ["string", "null"], pattern: DATE_PATTERN },
      endsOn: { type: ["string", "null"], pattern: DATE_PATTERN },
      scopeBranchIds: {
        type: ["array", "null"],
        items: { type: "integer" },
      },
      scopeCountries: {
        type: ["array", "null"],
        items: { type: "string", enum: ["AR", "ES"] },
      },
      scopeSegments: {
        type: ["array", "null"],
        items: { type: "string", enum: SEGMENT_ENUM },
      },
      sortOrder: { type: "integer" },
    },
    additionalProperties: false,
  },
};

export interface CreateAvisoBody {
  placement: "popup" | "tarjeta";
  title: string;
  body: string;
  buttonText: string;
  destinationType: "app_section" | "whatsapp_sales";
  destinationSection?: string | null;
  whatsappText?: string | null;
  frequencyType: "once" | "every_n_days" | "every_open";
  frequencyDays?: number | null;
  status?: "draft" | "active" | "paused";
  startsOn?: string | null;
  endsOn?: string | null;
  scopeBranchIds?: number[] | null;
  scopeCountries?: string[] | null;
  scopeSegments?: string[] | null;
  sortOrder?: number;
}

// ── PUT /admin/avisos/:id ───────────────────────────────────────────────────

export const avisoIdParamsSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "integer" },
    },
  },
};

export const updateAvisoSchema = {
  body: {
    type: "object",
    properties: {
      placement: { type: "string", enum: PLACEMENT_ENUM },
      title: { type: "string", minLength: 1, maxLength: 200 },
      body: { type: "string", minLength: 1 },
      buttonText: { type: "string", minLength: 1, maxLength: 60 },
      destinationType: { type: "string", enum: DESTINATION_TYPE_ENUM },
      destinationSection: { type: ["string", "null"], maxLength: 40 },
      whatsappText: { type: ["string", "null"], maxLength: 300 },
      frequencyType: { type: "string", enum: FREQUENCY_TYPE_ENUM },
      frequencyDays: { type: ["integer", "null"], minimum: 1 },
      status: { type: "string", enum: STATUS_ENUM },
      startsOn: { type: ["string", "null"], pattern: DATE_PATTERN },
      endsOn: { type: ["string", "null"], pattern: DATE_PATTERN },
      scopeBranchIds: {
        type: ["array", "null"],
        items: { type: "integer" },
      },
      scopeCountries: {
        type: ["array", "null"],
        items: { type: "string", enum: ["AR", "ES"] },
      },
      scopeSegments: {
        type: ["array", "null"],
        items: { type: "string", enum: SEGMENT_ENUM },
      },
      sortOrder: { type: "integer" },
    },
    additionalProperties: false,
  },
};

export interface UpdateAvisoBody {
  placement?: "popup" | "tarjeta";
  title?: string;
  body?: string;
  buttonText?: string;
  destinationType?: "app_section" | "whatsapp_sales";
  destinationSection?: string | null;
  whatsappText?: string | null;
  frequencyType?: "once" | "every_n_days" | "every_open";
  frequencyDays?: number | null;
  status?: "draft" | "active" | "paused";
  startsOn?: string | null;
  endsOn?: string | null;
  scopeBranchIds?: number[] | null;
  scopeCountries?: string[] | null;
  scopeSegments?: string[] | null;
  sortOrder?: number;
}

// ── GET /admin/avisos/:id/clickers ──────────────────────────────────────────

export const clickersQuerySchema = {
  querystring: {
    type: "object",
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 500 },
    },
    additionalProperties: false,
  },
};

// ── PUT /admin/sales-number ─────────────────────────────────────────────────

export const updateSalesNumberSchema = {
  body: {
    type: "object",
    properties: {
      AR: { type: "string", pattern: "^[0-9]{8,15}$" },
      ES: { type: "string", pattern: "^[0-9]{8,15}$" },
    },
    additionalProperties: false,
  },
};

export interface UpdateSalesNumberBody {
  AR?: string;
  ES?: string;
}

// ── Respuestas ───────────────────────────────────────────────────────────────

const avisoResponseProperties = {
  id: { type: "integer" },
  kind: { type: "string", enum: ["system", "custom"] },
  code: { type: ["string", "null"] },
  placement: { type: "string", enum: PLACEMENT_ENUM },
  title: { type: "string" },
  body: { type: "string" },
  buttonText: { type: "string" },
  destinationType: { type: "string", enum: DESTINATION_TYPE_ENUM },
  destinationSection: { type: ["string", "null"] },
  whatsappText: { type: ["string", "null"] },
  frequencyType: { type: "string", enum: FREQUENCY_TYPE_ENUM },
  frequencyDays: { type: ["integer", "null"] },
  status: { type: "string", enum: STATUS_ENUM },
  startsOn: { type: ["string", "null"] },
  endsOn: { type: ["string", "null"] },
  scopeBranchIds: { type: ["array", "null"], items: { type: "integer" } },
  scopeCountries: { type: ["array", "null"], items: { type: "string" } },
  scopeSegments: { type: ["array", "null"], items: { type: "string" } },
  sortOrder: { type: "integer" },
  reachedCount: { type: "integer" },
  dismissedCount: { type: "integer" },
  clickedCount: { type: "integer" },
};

export const avisoResponseSchema = {
  type: "object",
  properties: avisoResponseProperties,
};

export const listAvisosResponseSchema = {
  200: {
    type: "object",
    properties: {
      avisos: {
        type: "array",
        items: { type: "object", properties: avisoResponseProperties },
      },
    },
  },
};

export const avisoWriteResponseSchema = {
  200: avisoResponseSchema,
};

export const clickersResponseSchema = {
  200: {
    type: "object",
    properties: {
      clickers: {
        type: "array",
        items: {
          type: "object",
          properties: {
            userId: { type: "integer" },
            fullName: { type: "string" },
            phone: { type: ["string", "null"] },
            lastAt: { type: "string" },
          },
        },
      },
    },
  },
};

export const salesNumberResponseSchema = {
  200: {
    type: "object",
    properties: {
      AR: { type: ["string", "null"] },
      ES: { type: ["string", "null"] },
    },
  },
};

export const successResponseSchema = {
  200: {
    type: "object",
    properties: {
      success: { type: "boolean" },
    },
  },
};

// ── Member-facing (Fase 193, plan 05, D-06/D-07/D-11/D-15b/D-20) ───────────
//
// El `userId` SIEMPRE sale de `request.user` (mitigación IDOR, T-193-16) —
// ninguno de estos 4 schemas declara `userId` en params/body/querystring.

const EVENT_TYPE_ENUM = ["shown", "dismissed", "clicked"] as const;

/** Forma de un aviso proyectado para el socio (`PromptAviso` de `prompt-service.ts`). */
const promptAvisoResponseProperties = {
  id: { type: "integer" },
  // Plan 193-15: `code` de sistema (ej. `card_improvement`) o `null` para
  // un aviso `kind: 'custom'` — la app lo usa para mapear las 4 tarjetas
  // fijas a su copy editable.
  code: { type: ["string", "null"] },
  title: { type: "string" },
  body: { type: "string" },
  buttonText: { type: "string" },
  destination: {
    type: "object",
    properties: {
      type: { type: "string", enum: DESTINATION_TYPE_ENUM },
      section: { type: ["string", "null"] },
      route: { type: "string" },
      whatsappText: { type: ["string", "null"] },
    },
  },
  whatsappNumber: { type: ["string", "null"] },
};

// ── GET /me/prompt ───────────────────────────────────────────────────────

/** Una pieza lista para compartir tal como la entrega la cola de avisos (fase 223 y 227). */
const SPLASH_PIECE_SCHEMA = {
  type: "object",
  properties: {
    kind: { type: "string" },
    ref: { type: "integer" },
    title: { type: "string" },
    subtitle: { type: "string" },
    content: {
      type: "object",
      properties: {
        kicker: { type: "string" },
        hero: {
          type: "object",
          properties: {
            value: { type: "string" },
            unit: { type: "string" },
          },
        },
        exercises: {
          type: "array",
          maxItems: 4,
          items: EXERCISE_LINE_SCHEMA,
        },
        // 2026-12-18: fechas con sesión de «Mi semana» y «Mi mes» (la tira de días).
        days: { type: "array", items: { type: "string" } },
        messageLead: { type: "string" },
      },
    },
  },
} as const;

/**
 * `pieces=1`: la app declara que entiende la variante `share_piece` (fase 223,
 * D-10). Sin `additionalProperties: false` para no rechazar a ningún cliente
 * viejo; cualquier otro valor de `pieces` da 400.
 */
export const promptQuerySchema = {
  type: "object",
  properties: {
    pieces: { type: "string", enum: ["1"] },
    // Fase 228: la app declara que entiende `camino_step`.
    camino: { type: "string", enum: ["2"] },
  },
} as const;

export const promptResponseSchema = {
  200: {
    type: "object",
    properties: {
      prompt: {
        type: ["object", "null"],
        properties: {
          kind: {
            type: "string",
            enum: [
              "plan_expiry",
              "share_piece",
              "aviso",
              "rating",
              "camino_step",
              "improvement",
            ],
          },
          // Solo kind: 'share_piece' (sin `aviso`). Fastify borra lo que no figura acá.
          // `piece` es `pieces[0]` (apps viejas); las apps nuevas leen `pieces` (fase 227, A3).
          piece: SPLASH_PIECE_SCHEMA,
          pieces: { type: "array", minItems: 1, items: SPLASH_PIECE_SCHEMA },
          aviso: {
            type: "object",
            properties: promptAvisoResponseProperties,
          },
          // Solo kind: 'camino_step' (sin aviso). Fase 228.
          step: { type: "integer" },
          // Solo kind: 'plan_expiry'.
          daysRemaining: { type: "integer" },
          // Solo kind: 'rating' — la clase que el socio va a puntuar (sin coach, D-A3).
          pending: {
            type: "object",
            properties: {
              sessionDate: { type: "string" },
              branchId: { type: "integer" },
              scheduleId: { type: "integer" },
              activityName: { type: "string" },
              dayOfWeek: { type: "integer" },
            },
          },
        },
      },
    },
  },
};

// ── POST /me/avisos/:id/event ───────────────────────────────────────────

export const recordEventSchema = {
  body: {
    type: "object",
    required: ["type"],
    properties: {
      type: { type: "string", enum: EVENT_TYPE_ENUM },
    },
    additionalProperties: false,
  },
};

export interface RecordEventBody {
  type: "shown" | "dismissed" | "clicked";
}

// ── GET /me/tarjetas ─────────────────────────────────────────────────────

export const tarjetasResponseSchema = {
  200: {
    type: "object",
    properties: {
      tarjetas: {
        type: "array",
        items: {
          type: "object",
          properties: promptAvisoResponseProperties,
        },
      },
    },
  },
};

// ── GET /me/config ───────────────────────────────────────────────────────

export const memberConfigResponseSchema = {
  200: {
    type: "object",
    properties: {
      salesWhatsappNumber: { type: ["string", "null"] },
      defaultWhatsappText: { type: "string" },
    },
  },
};

// =============================================================================
// Avisos de TV (Fase 193 plan 07, D-24/D-29) — entidad APARTE de `avisos`.
// Sin destino, sin vigencia, sin frecuencia: solo título+cuerpo, sedes, modo y
// activo/inactivo manual. `additionalProperties: false` en los 2 bodies.
// =============================================================================

const TV_AVISO_MODE_ENUM = ["manual", "flex_inicio", "flex_final"] as const;
// 2026-10-06 (migración 0259): fondo de la placa en la TV.
const TV_AVISO_TEMA_ENUM = ["claro", "oscuro"] as const;

/** Prefijo de R2 de las fotos de los avisos de TV con formato evento. */
export const TV_AVISO_IMAGE_PREFIX = "tv/avisos";

// 2026-11-12 (migración 0332): formato "evento". Acá solo van cotas gruesas;
// los largos reales, la fecha y el origen de la foto los valida el service.
const tvAvisoEventoBodySchema = {
  type: ["object", "null"],
  required: ["fecha", "hora", "lugar"],
  properties: {
    fecha: { type: "string", maxLength: 10 },
    hora: { type: "string", maxLength: 40 },
    lugar: { type: "string", maxLength: 200 },
    sello: { type: ["string", "null"], maxLength: 120 },
    imageUrl: { type: ["string", "null"], maxLength: 500 },
  },
  additionalProperties: false,
};

const tvAvisoEventoResponseSchema = {
  type: ["object", "null"],
  properties: {
    fecha: { type: "string" },
    hora: { type: "string" },
    lugar: { type: "string" },
    sello: { type: ["string", "null"] },
    imageUrl: { type: ["string", "null"] },
  },
};

export interface TvAvisoEventoBody {
  fecha: string;
  hora: string;
  lugar: string;
  sello?: string | null;
  imageUrl?: string | null;
}

// ── GET /admin/tv-avisos ─────────────────────────────────────────────────

const tvAvisoResponseProperties = {
  id: { type: "integer" },
  title: { type: "string" },
  body: { type: "string" },
  mode: { type: "string", enum: TV_AVISO_MODE_ENUM },
  tema: { type: "string", enum: TV_AVISO_TEMA_ENUM },
  isActive: { type: "boolean" },
  scopeBranchIds: { type: ["array", "null"], items: { type: "integer" } },
  evento: tvAvisoEventoResponseSchema,
};

export const listTvAvisosResponseSchema = {
  200: {
    type: "object",
    properties: {
      avisos: {
        type: "array",
        items: { type: "object", properties: tvAvisoResponseProperties },
      },
    },
  },
};

export const tvAvisoWriteResponseSchema = {
  200: { type: "object", properties: tvAvisoResponseProperties },
  201: { type: "object", properties: tvAvisoResponseProperties },
};

// ── POST /admin/tv-avisos ────────────────────────────────────────────────

export const createTvAvisoSchema = {
  body: {
    type: "object",
    required: ["title", "body", "mode"],
    properties: {
      title: { type: "string", minLength: 1, maxLength: 120 },
      body: { type: "string", minLength: 1, maxLength: 400 },
      mode: { type: "string", enum: TV_AVISO_MODE_ENUM },
      tema: { type: "string", enum: TV_AVISO_TEMA_ENUM },
      isActive: { type: "boolean" },
      scopeBranchIds: {
        type: ["array", "null"],
        items: { type: "integer" },
      },
      evento: tvAvisoEventoBodySchema,
    },
    additionalProperties: false,
  },
};

export interface CreateTvAvisoBody {
  title: string;
  body: string;
  mode: "manual" | "flex_inicio" | "flex_final";
  tema?: "claro" | "oscuro";
  isActive?: boolean;
  scopeBranchIds?: number[] | null;
  evento?: TvAvisoEventoBody | null;
}

// ── PUT /admin/tv-avisos/:id ─────────────────────────────────────────────

export const tvAvisoIdParamsSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "integer" },
    },
  },
};

export const updateTvAvisoSchema = {
  body: {
    type: "object",
    properties: {
      title: { type: "string", minLength: 1, maxLength: 120 },
      body: { type: "string", minLength: 1, maxLength: 400 },
      mode: { type: "string", enum: TV_AVISO_MODE_ENUM },
      tema: { type: "string", enum: TV_AVISO_TEMA_ENUM },
      isActive: { type: "boolean" },
      scopeBranchIds: {
        type: ["array", "null"],
        items: { type: "integer" },
      },
      evento: tvAvisoEventoBodySchema,
    },
    additionalProperties: false,
  },
};

export interface UpdateTvAvisoBody {
  title?: string;
  body?: string;
  mode?: "manual" | "flex_inicio" | "flex_final";
  tema?: "claro" | "oscuro";
  isActive?: boolean;
  scopeBranchIds?: number[] | null;
  evento?: TvAvisoEventoBody | null;
}

// ── POST /admin/tv-avisos/image-upload-url ───────────────────────────────

export const tvAvisoImageUploadSchema = {
  body: {
    type: "object",
    required: ["filename"],
    properties: {
      filename: {
        type: "string",
        minLength: 1,
        maxLength: 200,
        // Sin AVIF a propósito: el Chromium de los televisores no lo decodifica.
        // `(?i)` no está soportado: se expande a mano cada letra.
        pattern: "\\.([jJ][pP][eE]?[gG]|[pP][nN][gG]|[wW][eE][bB][pP])$",
      },
    },
    additionalProperties: false,
  },
};

export interface TvAvisoImageUploadBody {
  filename: string;
}

export const tvAvisoImageUploadResponseSchema = {
  200: {
    type: "object",
    properties: {
      uploadUrl: { type: "string" },
      publicUrl: { type: "string" },
    },
  },
};

// ── GET /control/tv-aviso-activo ─────────────────────────────────────────

export const tvAvisoActivoQuerySchema = {
  querystring: {
    type: "object",
    required: ["branchId"],
    properties: {
      branchId: { type: "integer" },
    },
    additionalProperties: false,
  },
};

export interface TvAvisoActivoQuery {
  branchId: number;
}

const tvAvisoActivoItemProperties = {
  id: { type: "integer" },
  title: { type: "string" },
  body: { type: "string" },
  mode: { type: "string", enum: TV_AVISO_MODE_ENUM },
  tema: { type: "string", enum: TV_AVISO_TEMA_ENUM },
};

export const tvAvisoActivoResponseSchema = {
  200: {
    type: "object",
    properties: {
      // El más reciente (contrato original de la fase 193).
      aviso: {
        type: ["object", "null"],
        properties: tvAvisoActivoItemProperties,
      },
      // 2026-10-06: TODOS los manuales activos de la sede, más reciente
      // primero — el control muestra un botón por aviso (p. ej. dos placas
      // de yoga).
      avisos: {
        type: "array",
        items: { type: "object", properties: tvAvisoActivoItemProperties },
      },
    },
  },
};

// =============================================================================
// Novedades de Mi Templo — entidad APARTE de `avisos` (D-1). Una oración corta
// (máx. 120), sedes, destino opcional, fecha de publicación y estado.
// `additionalProperties: false` en los 2 bodies. El largo del texto se valida
// en el service DESPUÉS de `trim` (acá solo hay una cota gruesa), igual que la
// coherencia del destino, que solo conoce `destinations.ts`.
// =============================================================================

const NOVEDAD_STATUS_ENUM = ["active", "paused"] as const;
const NOVEDAD_EVENT_TYPE_ENUM = ["seen", "clicked"] as const;

// ── Respuestas ───────────────────────────────────────────────────────────────

const novedadAdminResponseProperties = {
  id: { type: "integer" },
  text: { type: "string" },
  scopeBranchIds: { type: ["array", "null"], items: { type: "integer" } },
  destinationType: {
    type: ["string", "null"],
    enum: [...DESTINATION_TYPE_ENUM, null],
  },
  destinationSection: { type: ["string", "null"] },
  whatsappText: { type: ["string", "null"] },
  publishAt: { type: "string" },
  status: { type: "string", enum: NOVEDAD_STATUS_ENUM },
  pushRequested: { type: "boolean" },
  pushTitle: { type: ["string", "null"] },
  pushQueuedAt: { type: ["string", "null"] },
  createdBy: { type: ["integer", "null"] },
  createdAt: { type: "string" },
  views: { type: "integer" },
  clicks: { type: "integer" },
};

export const listNovedadesResponseSchema = {
  200: {
    type: "object",
    properties: {
      novedades: {
        type: "array",
        items: { type: "object", properties: novedadAdminResponseProperties },
      },
    },
  },
};

export const novedadWriteResponseSchema = {
  200: { type: "object", properties: novedadAdminResponseProperties },
  201: { type: "object", properties: novedadAdminResponseProperties },
};

// ── POST /admin/novedades ────────────────────────────────────────────────────

export const createNovedadSchema = {
  body: {
    type: "object",
    required: ["text"],
    properties: {
      text: { type: "string", minLength: 1, maxLength: 200 },
      scopeBranchIds: {
        type: ["array", "null"],
        items: { type: "integer" },
      },
      destinationType: {
        type: ["string", "null"],
        enum: [...DESTINATION_TYPE_ENUM, null],
      },
      destinationSection: { type: ["string", "null"], maxLength: 40 },
      whatsappText: { type: ["string", "null"], maxLength: 300 },
      publishAt: { type: "string", format: "date-time" },
      status: { type: "string", enum: NOVEDAD_STATUS_ENUM },
      // Push opcional (mig 0297). El largo real (1-50 tras trim) lo valida el
      // service, acá solo una cota gruesa para cortar payloads absurdos.
      sendPush: { type: "boolean" },
      pushTitle: { type: ["string", "null"], maxLength: 200 },
    },
    additionalProperties: false,
  },
};

export interface CreateNovedadBody {
  text: string;
  scopeBranchIds?: number[] | null;
  destinationType?: "app_section" | "whatsapp_sales" | null;
  destinationSection?: string | null;
  whatsappText?: string | null;
  publishAt?: string;
  status?: "active" | "paused";
  sendPush?: boolean;
  pushTitle?: string | null;
}

// ── PUT /admin/novedades/:id ─────────────────────────────────────────────────

export const novedadIdParamsSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "integer" },
    },
  },
};

export const updateNovedadSchema = {
  body: {
    type: "object",
    properties: createNovedadSchema.body.properties,
    additionalProperties: false,
  },
};

export type UpdateNovedadBody = Partial<CreateNovedadBody>;

// ── GET /me/novedades ────────────────────────────────────────────────────────

export const memberNovedadesResponseSchema = {
  200: {
    type: "object",
    properties: {
      novedades: {
        type: "array",
        items: {
          type: "object",
          properties: {
            key: { type: "string" },
            id: { type: "integer" },
            text: { type: "string" },
            branchLabel: { type: ["string", "null"] },
            publishedAt: { type: "string" },
            destination: {
              type: ["object", "null"],
              properties: {
                type: { type: "string", enum: DESTINATION_TYPE_ENUM },
                section: { type: ["string", "null"] },
                route: { type: "string" },
                whatsappText: { type: ["string", "null"] },
              },
            },
            seen: { type: "boolean" },
          },
        },
      },
    },
  },
};

// ── POST /me/novedades/:id/event ─────────────────────────────────────────────

export const novedadEventSchema = {
  body: {
    type: "object",
    required: ["type"],
    properties: {
      type: { type: "string", enum: NOVEDAD_EVENT_TYPE_ENUM },
    },
    additionalProperties: false,
  },
};

export interface NovedadEventBody {
  type: "seen" | "clicked";
}
