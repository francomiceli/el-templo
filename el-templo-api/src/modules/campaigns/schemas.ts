/**
 * Fastify JSON schemas for the campaigns module (Phase 119).
 *
 * Public tracking querystrings (token `t`) + admin campaign create/list/send/
 * funnel/eligible-count. `createCampaignSchema` uses additionalProperties:false
 * (T-119-04-09) so unknown body fields are rejected at the trust boundary.
 *
 * Phase 180 (T-180-34): `segment`'s `enum` is DERIVED from `CAMPAIGN_SEGMENTS`
 * (campaigns/types.ts) — never hand-copied — so the schema and the closed
 * dispatcher in `audience-service.ts` can never drift apart.
 */
import { CAMPAIGN_SEGMENTS } from "./types";

/** Public tracking endpoints share a single querystring: `?t=<token>`. */
export const trackingQuerySchema = {
  querystring: {
    type: "object",
    required: ["t"],
    properties: {
      t: { type: "string", minLength: 1, maxLength: 2048 },
    },
    additionalProperties: false,
  },
} as const;

/** POST /admin — create a draft campaign (D-12). */
export const createCampaignSchema = {
  body: {
    type: "object",
    required: ["name", "subject", "copySlots"],
    properties: {
      name: { type: "string", minLength: 1, maxLength: 255 },
      subject: { type: "string", minLength: 1, maxLength: 255 },
      country: { type: "string", enum: ["AR", "ES"], nullable: true },
      segment: { type: "string", enum: [...CAMPAIGN_SEGMENTS] },
      heroImageUrl: { type: "string", maxLength: 500 },
      copySlots: {
        type: "object",
        required: ["headline", "subheadline", "body"],
        properties: {
          headline: { type: "string", minLength: 1, maxLength: 255 },
          subheadline: { type: "string", maxLength: 255 },
          body: { type: "string", maxLength: 5000 },
        },
        additionalProperties: false,
      },
    },
    additionalProperties: false,
  },
} as const;

/** GET /admin — optional country filter. */
export const listCampaignsSchema = {
  querystring: {
    type: "object",
    properties: {
      country: { type: "string", enum: ["AR", "ES"] },
    },
    additionalProperties: false,
  },
} as const;

/** :id path param for send/funnel admin routes. */
export const campaignIdSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: { id: { type: "integer", minimum: 1 } },
  },
} as const;

/**
 * POST /admin/:id/test — send ONE preview email to a single address.
 * additionalProperties:false so no token/recipient list can be smuggled in.
 */
export const testCampaignSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: { id: { type: "integer", minimum: 1 } },
  },
  body: {
    type: "object",
    required: ["email"],
    properties: {
      email: {
        type: "string",
        pattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$",
        maxLength: 254,
      },
    },
    additionalProperties: false,
  },
} as const;

/**
 * GET /admin/eligible-count — optional country filter + optional segment
 * (Phase 180, D-11/D-14). `segment` default is `'freemium_elegibles'`
 * (applied by the route handler, not here) so the pre-existing caller that
 * never sends `segment` keeps counting the same audience as before.
 */
export const eligibleCountSchema = {
  querystring: {
    type: "object",
    properties: {
      country: { type: "string", enum: ["AR", "ES"] },
      segment: { type: "string", enum: [...CAMPAIGN_SEGMENTS] },
    },
    additionalProperties: false,
  },
} as const;

/**
 * POST /exchange — magic-link login canje (Phase 180, D-01).
 * additionalProperties queda en false (trust boundary): el body solo puede
 * llevar el token, nada mas se cuela al handler.
 */
export const exchangeSchema = {
  body: {
    type: "object",
    required: ["token"],
    properties: {
      token: { type: "string", minLength: 1, maxLength: 2048 },
      // Fase 228 (T-03): capacidad de la app nueva. Opcional.
      camino: { type: "string", enum: ["2"] },
    },
    additionalProperties: false,
  },
} as const;
