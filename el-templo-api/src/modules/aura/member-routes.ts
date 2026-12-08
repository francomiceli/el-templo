// Module: aura — member-routes (fase 214, plan 18, D-13)
//
// Detalle PRIVADO de la Aura propia: de dónde sumó sus puntos el usuario
// autenticado, de a 20 movimientos con "ver más". Staff y alumnos lo reciben por
// igual (D-15 revocada, sin condición por rol).
//
// Privacidad (D-37): la ruta NO acepta ningún id de usuario. El `userId` sale
// SIEMPRE del token, así que es imposible leer el detalle de otra persona.
//
// Coherencia (D-38): la lista usa la MISMA condición que la Aura ganada
// (`earnedRowsFilter()`), así que la suma de todos los movimientos es el número
// que ve la persona. Por eso los canjes no aparecen, las filas de monto 0 se
// descartan y las reversas salen en negativo.
//
// Regalos (fase 215, D-13, D-19): las filas `social` con `aura_gift` se leen con
// quien dio y el motivo. Si quien dio hoy esta oculto o no tiene nombre, el texto
// solo dice cuantos puntos y por que (ME-01, #38). Los datos salen de UNA consulta por página (no una por
// fila) y solo de los regalos recibidos por el propio usuario. Quien regala ve
// su propio punto como "Por regalar Aura" (220.1 D-06): esa fila no se lee con
// los datos del regalo, que son de quien recibió.
//
// Encuentros (fase 219, D-17): las filas `encuentro` se leen con el título del
// encuentro, también con UNA consulta por página y solo de las inscripciones
// del propio usuario.
import type { FastifyPluginAsync } from "fastify";
import { and, desc, eq, lt, ne } from "drizzle-orm";
import * as schema from "../../db/schema";
import { attachCountryScope } from "../shared/country-scope";
import { handleServiceError } from "../shared/error-handler";
import { assertTenant, tenantWhere } from "../shared/tenant";
import { GIFT_REFERENCE } from "./gift-rules";
import { giftLabelInputs } from "./gift-label-inputs";
import { encuentroLabelTitles } from "./encuentro-label-inputs";
import { earnedAuraForUser, earnedRowsFilter } from "./earned";
import { auraMovementLabel } from "./movement-labels";
import { auraMovementsSchema, type AuraMovementsQuery } from "./member-schemas";

const DEFAULT_LIMIT = 20;

export const auraMemberRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    await attachCountryScope(request, fastify.db);
  });

  // GET /movements — keyset por `id` descendente: `before` es el `nextBefore`
  // de la página anterior.
  fastify.get<{ Querystring: AuraMovementsQuery }>(
    "/movements",
    { schema: auraMovementsSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "aura.member.movements");
        const userId = request.user.userId;
        const limit = request.query.limit ?? DEFAULT_LIMIT;
        const before = request.query.before;

        const rows = await fastify.db
          .select({
            id: schema.auraTransactions.id,
            amount: schema.auraTransactions.amount,
            sourceType: schema.auraTransactions.sourceType,
            referenceType: schema.auraTransactions.referenceType,
            referenceId: schema.auraTransactions.referenceId,
            description: schema.auraTransactions.description,
            createdAt: schema.auraTransactions.createdAt,
          })
          .from(schema.auraTransactions)
          .where(
            and(
              tenantWhere(schema.auraTransactions, ctx),
              eq(schema.auraTransactions.userId, userId),
              ne(schema.auraTransactions.amount, 0),
              earnedRowsFilter(),
              before !== undefined
                ? lt(schema.auraTransactions.id, before)
                : undefined,
            ),
          )
          .orderBy(desc(schema.auraTransactions.id))
          .limit(limit + 1);

        const hasMore = rows.length > limit;
        const page = hasMore ? rows.slice(0, limit) : rows;
        const earned = await earnedAuraForUser(fastify.db, ctx, userId);
        // El regalo y su anulación apuntan al mismo id: la anulación lee la causa.
        const giftIds = page.flatMap((row) =>
          row.sourceType === "social" &&
          (row.referenceType === GIFT_REFERENCE.gift ||
            row.referenceType === GIFT_REFERENCE.void) &&
          row.referenceId !== null
            ? [row.referenceId]
            : [],
        );
        // Fase 219 D-17: `reference_id` de las filas `encuentro` = id de la inscripción.
        const inscripcionIds = page.flatMap((row) =>
          row.sourceType === "encuentro" && row.referenceId !== null
            ? [row.referenceId]
            : [],
        );
        const [gifts, encuentroTitles] = await Promise.all([
          giftLabelInputs(fastify.db, ctx, userId, giftIds),
          encuentroLabelTitles(fastify.db, ctx, userId, inscripcionIds),
        ]);

        return {
          earned,
          movements: page.map((row) => ({
            id: row.id,
            amount: row.amount,
            label: auraMovementLabel(
              row.sourceType,
              row.referenceType,
              row.referenceId,
              row.referenceId === null
                ? null
                : (gifts.get(row.referenceId) ?? null),
              row.referenceId === null
                ? null
                : (encuentroTitles.get(row.referenceId) ?? null),
              row.description,
            ),
            createdAt: row.createdAt.toISOString(),
          })),
          nextBefore: hasMore ? (page[page.length - 1]?.id ?? null) : null,
        };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "aura.member.movements");
      }
    },
  );
};

export default auraMemberRoutes;
