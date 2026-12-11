// Module: aura — lectura liviana de los podios del Olimpo guardados (fase 226, plan 03)
/**
 * POR QUÉ EXISTE APARTE DE `olimpo-podiums.ts`
 * --------------------------------------------
 * El módulo `share` (la pieza de hazañas y la lista de «Mis hazañas») necesita LEER
 * los podios ya guardados. El paso que los ESCRIBE (`olimpo-podiums.ts`) llega a
 * `olimpo-push` → notificaciones → comunicaciones → `prompt-service` → `share`.
 * Si `share` importara ese paso, se cerraba un ciclo de importaciones que en
 * CommonJS no da ningún error: deja `branchCountryZones` en `undefined` y el cierre
 * no guarda los podios, en silencio. Por eso la lectura vive acá.
 *
 * QUÉ NO PUEDE IMPORTAR
 * ---------------------
 * Solo `../../db/schema`, `../shared/tenant` y `../shared/date-utils` (y tipos).
 * Nunca `olimpo-push`, `olimpo-service`, `olimpo-podiums`, nada de `notifications/`
 * ni de `communications/`, ni `prompt-service`. Lo vigila
 * `test/unit/share-achievement-imports.test.ts`.
 */
import { and, asc, desc, eq } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { addDays } from "../shared/date-utils";
import { tenantWhere, type TenantContext } from "../shared/tenant";

type DbInstance = MySql2Database<typeof schema>;

/** Los dos tipos de período que se cierran: la semana (lunes a domingo) y el mes. */
export type PodiumKind = "week" | "month";

export const PODIUM_KINDS: readonly PodiumKind[] = ["week", "month"];

/**
 * Último día (incluido) del período que arranca en `start` ("YYYY-MM-DD", fecha
 * local de la zona): la semana termina 6 días después, el mes su último día.
 */
export function periodEndOf(kind: PodiumKind, start: string): string {
  if (kind === "week") return addDays(start, 6);
  const year = Number(start.slice(0, 4));
  const month = Number(start.slice(5, 7));
  // Día 0 del mes siguiente = último día de este (aritmética UTC, sin zonas).
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${start.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;
}

/** Un puesto de podio guardado de un alumno. */
export interface UserPodium {
  kind: PodiumKind;
  /** Lunes o día 1, fecha local de la zona del gimnasio. */
  start: string;
  /** Último día del período, incluido. */
  end: string;
  /** 1 al 3 (con empates puede repetirse, o ser 2 con tres alumnos). */
  place: number;
  aura: number;
}

function isPodiumKind(value: string): value is PodiumKind {
  return value === "week" || value === "month";
}

/**
 * Los podios guardados de UN alumno, del período más reciente al más viejo (a igual
 * fecha, el mes antes que la semana). Una fila con un tipo de período desconocido se
 * descarta. SOLO lee: los escribe `olimpo-podiums.ts`.
 */
export async function readUserPodiums(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<UserPodium[]> {
  const rows = await db
    .select({
      periodKind: schema.olimpoPodiums.periodKind,
      periodStart: schema.olimpoPodiums.periodStart,
      podiumPlace: schema.olimpoPodiums.podiumPlace,
      aura: schema.olimpoPodiums.aura,
    })
    .from(schema.olimpoPodiums)
    .where(
      and(
        tenantWhere(schema.olimpoPodiums, ctx),
        eq(schema.olimpoPodiums.userId, userId),
      ),
    )
    // 'month' < 'week' como texto: a igual fecha el mes va primero.
    .orderBy(
      desc(schema.olimpoPodiums.periodStart),
      asc(schema.olimpoPodiums.periodKind),
    );

  const podiums: UserPodium[] = [];
  for (const row of rows) {
    if (!isPodiumKind(row.periodKind)) continue;
    podiums.push({
      kind: row.periodKind,
      start: row.periodStart,
      end: periodEndOf(row.periodKind, row.periodStart),
      place: row.podiumPlace,
      aura: row.aura,
    });
  }
  return podiums;
}
