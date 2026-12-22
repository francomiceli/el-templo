// Module: analytics — embudo de compartir por tipo de pieza (fase 231, plan 06)
/**
 * B-5, compartir: cuánta gente ve, abre y comparte cada tipo de pieza en la
 * quincena. Se cuentan PERSONAS, no piezas (D-22): en "Tu 2026" lo que se ve y
 * lo que se comparte son filas distintas (`piece_ref` distinto), así que por
 * pieza los pasos no encadenarían.
 *
 * Reglas (PD-22, PD-24, PD-03):
 * - Un paso cuenta a la persona si la primera fecha de ese paso (`first_*_at`),
 *   en alguna pieza del tipo, cae en la quincena según el día de la zona de su
 *   sede de ficha, y si pasó el paso medido anterior.
 * - Cada tipo mide solo los pasos que la app registra (`MEASURED_STEPS`); el
 *   resto es "sin medir" con su razón, aunque la tabla tenga la columna: que
 *   exista `first_presented_at` no quiere decir que la app lo anote en ese tipo.
 * - Alumnos (D-14): `role = member` y sin `deleted_at`. El alcance lo decide
 *   `inScope` con la sede que da `placeOf` (la de la quincena o, si no asistió,
 *   la de ficha).
 * - `tenantWhere` en la tabla base y en cada join (T-231-18).
 */

import { and, eq, gte, isNull, lt, or } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { todayInTz } from "../shared/date-utils";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { PieceKind } from "../share/types";
import { isWithin, ratio } from "./community-definitions";
import { utcBounds } from "./community-loader";
import { inScope, type PlaceOf } from "./community-people";
import { SHARE_SINCE, unmeasured } from "./community-unmeasured";
import type {
  Quincena,
  Scope,
  ShareFunnelBlock,
  StepValue,
} from "./community-types";

type ShareStepKey = "saw" | "opened" | "shared";

/** Los pasos en el orden en que se muestran. */
const SHARE_STEPS: readonly { key: ShareStepKey; label: string }[] = [
  { key: "saw", label: "La vieron" },
  { key: "opened", label: "La abrieron" },
  { key: "shared", label: "La compartieron" },
];

/**
 * Una fila por tipo de pieza, en este orden, con los pasos que la app registra
 * (PD-22). Los demás pasos salen como `share.step` en la tabla de sin medir.
 */
const SHARE_ROWS = [
  { key: "week", label: "Mi semana", measured: ["saw", "opened", "shared"] },
  { key: "achievement", label: "Logro", measured: ["opened", "shared"] },
  { key: "month", label: "Mi mes", measured: ["opened", "shared"] },
  { key: "year", label: "Tu 2026", measured: ["saw", "shared"] },
  { key: "invite", label: "Invitación", measured: ["opened", "shared"] },
] as const satisfies readonly {
  key: PieceKind;
  label: string;
  measured: readonly ShareStepKey[];
}[];

type Reached = Record<ShareStepKey, boolean>;

/**
 * Cuántas personas llegan a cada paso medido: cada una cuenta mientras tenga el
 * paso y todos los medidos anteriores (así cada paso es un subconjunto del
 * anterior y el que se compartió sin que conste que se abrió no suma).
 */
function chainOf(
  people: ReadonlyMap<number, Reached>,
  measured: readonly ShareStepKey[],
): StepValue[] {
  const counts = measured.map(() => 0);
  for (const reached of people.values()) {
    for (let step = 0; step < measured.length; step += 1) {
      if (!reached[measured[step]]) break;
      counts[step] += 1;
    }
  }
  return counts.map((count, step) => ({
    count,
    ratio: step === 0 ? null : ratio(count, counts[step - 1]),
  }));
}

export async function loadShareFunnel(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  period: Quincena,
  placeOf: PlaceOf,
  scope: Pick<Scope, "branchId" | "country">,
): Promise<ShareFunnelBlock> {
  const bounds = utcBounds(period);
  const inBounds = (
    column:
      | typeof schema.sharePieces.firstPresentedAt
      | typeof schema.sharePieces.firstOpenedAt
      | typeof schema.sharePieces.firstSharedAt,
  ) => and(gte(column, bounds.from), lt(column, bounds.to));

  // Una sola consulta. El margen UTC se recorta después con el día de la zona
  // de la sede de ficha de cada persona (PD-03).
  const rows = await db
    .select({
      userId: schema.sharePieces.userId,
      kind: schema.sharePieces.pieceKind,
      presentedAt: schema.sharePieces.firstPresentedAt,
      openedAt: schema.sharePieces.firstOpenedAt,
      sharedAt: schema.sharePieces.firstSharedAt,
      homeBranchId: schema.users.branchId,
      timezone: schema.branches.timezone,
    })
    .from(schema.sharePieces)
    .innerJoin(
      schema.users,
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.id, schema.sharePieces.userId),
        eq(schema.users.role, "member"),
        isNull(schema.users.deletedAt),
      ),
    )
    .innerJoin(
      schema.branches,
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.id, schema.users.branchId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.sharePieces, ctx),
        or(
          inBounds(schema.sharePieces.firstPresentedAt),
          inBounds(schema.sharePieces.firstOpenedAt),
          inBounds(schema.sharePieces.firstSharedAt),
        ),
      ),
    );

  const placeCache = new Map<number, boolean>();
  const allowed = (userId: number, homeBranchId: number): boolean => {
    const cached = placeCache.get(userId);
    if (cached !== undefined) return cached;
    const result = inScope(placeOf(userId, homeBranchId), scope);
    placeCache.set(userId, result);
    return result;
  };

  const dayWithin = (instant: Date | null, timezone: string): boolean =>
    instant !== null && isWithin(todayInTz(timezone, instant), period);

  // tipo -> persona -> pasos alcanzados en alguna pieza del tipo.
  const byKind = new Map<string, Map<number, Reached>>();
  for (const row of rows) {
    if (!allowed(row.userId, row.homeBranchId)) continue;
    const people = byKind.get(row.kind) ?? new Map<number, Reached>();
    const reached = people.get(row.userId) ?? {
      saw: false,
      opened: false,
      shared: false,
    };
    reached.saw ||= dayWithin(row.presentedAt, row.timezone);
    reached.opened ||= dayWithin(row.openedAt, row.timezone);
    reached.shared ||= dayWithin(row.sharedAt, row.timezone);
    people.set(row.userId, reached);
    byKind.set(row.kind, people);
  }

  return {
    since: SHARE_SINCE,
    rows: SHARE_ROWS.map((row) => {
      const values = chainOf(
        byKind.get(row.key) ?? new Map<number, Reached>(),
        row.measured,
      );
      const measured: readonly ShareStepKey[] = row.measured;
      return {
        key: row.key,
        label: row.label,
        steps: SHARE_STEPS.map((step) => {
          const at = measured.indexOf(step.key);
          if (at === -1) {
            return {
              key: step.key,
              label: step.label,
              ...unmeasured("share.step"),
              value: null,
            };
          }
          return {
            key: step.key,
            label: step.label,
            measured: true as const,
            reason: null,
            since: null,
            value: values[at],
          };
        }),
      };
    }),
  };
}
