// Module: camino — registro por pantalla de Tu camino nuevo (fase 228, plan 07)
//
// Solo inserta en `camino_events`: nunca actualiza ni borra. El alumno y el gimnasio salen de los
// parámetros (token y contexto de tenant), jamás del contenido de los eventos.

import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { tenantValues, type TenantContext } from "../shared/tenant";
import type { CaminoEventInput } from "./schemas";

type DbInstance = MySql2Database<typeof schema>;

/** Guarda un lote de eventos del alumno `userId` en una sola inserción. */
export async function recordCaminoEvents(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  events: readonly CaminoEventInput[],
): Promise<void> {
  if (events.length === 0) return;
  await db.insert(schema.caminoEvents).values(
    events.map((e) =>
      tenantValues(ctx, {
        userId,
        step: e.step ?? null,
        screen: e.screen ?? null,
        event: e.event,
        choice: e.choice ?? null,
        correct: e.correct ?? null,
        errorCode: e.errorCode ?? null,
        appVersion: e.appVersion ?? null,
        platform: e.platform ?? null,
      }),
    ),
  );
}
