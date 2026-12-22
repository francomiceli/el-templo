// Module: encuentros — apertura de un encuentro (fase 230, medición de comunidad)
//
// `recordEncuentroOpen` anota `encuentro_open` cuando un alumno pide el detalle de
// un encuentro (`GET /:id`), salvo que esa misma persona se haya anotado o dado de
// baja de ese encuentro hace instantes.
//
// Por qué existe la ventana: después de "Quiero ir" (o la lista de espera) en una
// tarjeta, la app vuelve a pedir esa tarjeta sola, con la misma URL que la página
// y sin abrir nada (`el-templo-app`, `useAgoraEncuentroActions.ts:27`). El
// servidor no distingue un pedido del otro.
//
// El número es APROXIMADO, con dos imprecisiones conocidas y aceptadas, una para
// cada lado:
//   (i)  Cuenta de más: si tocó "Quiero ir" y el encuentro estaba lleno, la app
//        también refresca la tarjeta, no queda ninguna inscripción que mirar y se
//        cuenta como apertura.
//   (ii) Cuenta de menos: si se anotó desde una tarjeta y abrió ese encuentro
//        dentro de los 10 segundos, esa apertura real no se cuenta, porque el
//        servidor no la distingue del refresco.
// A quien se anota estando ya adentro del encuentro no le afecta: su apertura se
// contó al entrar.
//
// Dos relojes (ver `finance/cash-count-service.ts`): `signed_at` lo pone MySQL y
// se compara contra `CURRENT_TIMESTAMP`; `left_at` lo escribe la app y se compara
// contra un `Date`. Con un MySQL fuera de UTC, mezclarlos corre horas.
//
// Como `recordCommunityUse`, NUNCA rompe la ruta que se está midiendo (T-08).
import { and, eq, gte, or, sql } from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import { encuentroInscripciones } from "../../db/schema";
import { COMMUNITY_USE } from "../community-usage/events";
import {
  recordCommunityUse,
  type CommunityUseDb,
} from "../community-usage/record-use";
import { tenantWhere, type TenantContext } from "../shared/tenant";

/** Cuánto después de anotarse o darse de baja se ignora el pedido del detalle. */
export const SIGNUP_REFRESH_WINDOW_SECONDS = 10;

/**
 * Registra la apertura de un encuentro, salvo que sea el refresco que sigue a
 * anotarse o darse de baja.
 *
 * No lanza: si no se puede leer la inscripción, avisa y NO registra (ante la duda
 * no se cuenta).
 */
export async function recordEncuentroOpen(
  db: CommunityUseDb,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  userId: number,
  encuentroId: number,
  now: Date = new Date(),
): Promise<void> {
  try {
    const leftSince = new Date(
      now.getTime() - SIGNUP_REFRESH_WINDOW_SECONDS * 1000,
    );
    const [recent] = await db
      .select({ recentSignupId: encuentroInscripciones.id })
      .from(encuentroInscripciones)
      .where(
        and(
          tenantWhere(encuentroInscripciones, ctx),
          eq(encuentroInscripciones.encuentroId, encuentroId),
          eq(encuentroInscripciones.userId, userId),
          or(
            gte(
              encuentroInscripciones.signedAt,
              sql`CURRENT_TIMESTAMP - INTERVAL ${SIGNUP_REFRESH_WINDOW_SECONDS} SECOND`,
            ),
            gte(encuentroInscripciones.leftAt, leftSince),
          ),
        ),
      )
      .limit(1);
    if (recent) return;

    await recordCommunityUse(
      db,
      ctx,
      log,
      userId,
      { event: COMMUNITY_USE.encuentroOpen, encuentroId },
      now,
    );
  } catch (err: unknown) {
    log.warn(
      {
        err: err instanceof Error ? err.message : String(err),
        tenantId: ctx.tenantId,
        userId,
        encuentroId,
      },
      "community use: no se pudo leer la inscripción, no se registra la apertura",
    );
  }
}
