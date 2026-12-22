// Module: analytics — embudo por encuentro (fase 231, plan 06)
/**
 * B-5, encuentros: por cada encuentro de la quincena, cuánta gente recibió el
 * aviso, lo leyó, se anotó y sigue en la lista. Cuenta PERSONAS, no avisos ni
 * inscripciones (una baja y una nueva anotación son la misma persona).
 *
 * Reglas (PD-23, PD-24):
 * - Encuentros `activo` con `encuentro_date` dentro de la quincena y del país
 *   del alcance (o, con sede elegida, el de esa sede): un encuentro es de todo
 *   el país, así que su título lo ve también un admin_sede. Lo que filtra la
 *   sede son las PERSONAS de cada paso (`inScope` con la sede de `placeOf`).
 * - ATENCIÓN con `member_notifications.ref_id`: en `encuentro_publicado` es el
 *   id del GRUPO (un aviso por grupo, vale para todas sus fechas) y en
 *   `encuentro_recordatorio` y `encuentro_ultimo_llamado` es el id del
 *   ENCUENTRO (`modules/encuentros/push.ts`). Son dos espacios de ids
 *   distintos: se leen por separado para no confundir un id con el otro.
 * - "Leyeron" son los avisados que leyeron la publicación, el recordatorio o
 *   el último llamado. Un recordatorio leído por quien no recibió la
 *   publicación no suma.
 * - "Se anotaron" abre una cuenta nueva: hay anotados que nunca recibieron el
 *   aviso (`notNotified`), así que no es parte de los avisados.
 * - La bandeja se borra a los 90 días: con el aviso más viejo que eso, avisados,
 *   leyeron y `notNotified` son sin medir (anotados y siguen, que salen de las
 *   inscripciones, sí se miden).
 * - Solo se leen `user_id`, `kind`, `ref_id` y `read_at` de la bandeja: ni
 *   títulos ni cuerpos (T-231-20). `tenantWhere` en cada tabla y join (T-231-18).
 */

import { and, asc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { INBOX_RETENTION_DAYS } from "../notifications/inbox-rules";
import { ratio } from "./community-definitions";
import { inScope, type PlaceOf } from "./community-people";
import { unmeasured } from "./community-unmeasured";
import type {
  EncuentrosBlock,
  Quincena,
  Scope,
  StepValue,
} from "./community-types";

/** Avisos de la bandeja de los encuentros (los escribe `encuentros/push.ts`). */
const KIND_PUBLISHED = "encuentro_publicado"; // ref_id = id del GRUPO
const KIND_REMINDER = "encuentro_recordatorio"; // ref_id = id del ENCUENTRO
const KIND_LAST_CALL = "encuentro_ultimo_llamado"; // ref_id = id del ENCUENTRO

const DAY_MS = 24 * 60 * 60 * 1000;

type EncuentroStep = EncuentrosBlock["rows"][number]["steps"][number];

function measuredStep(
  key: EncuentroStep["key"],
  label: string,
  value: StepValue,
): EncuentroStep {
  return {
    key,
    label,
    measured: true as const,
    reason: null,
    since: null,
    value,
  };
}

export async function loadEncuentrosFunnel(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  period: Quincena,
  placeOf: PlaceOf,
  scope: Pick<Scope, "branchId" | "country">,
  now: Date,
): Promise<EncuentrosBlock> {
  // El país: el del alcance o, con una sede elegida sola, el de esa sede.
  let country: string | null = scope.country;
  if (country === null && scope.branchId !== null) {
    const [branch] = await db
      .select({ country: schema.branches.country })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, scope.branchId),
        ),
      );
    country = branch?.country ?? null;
  }

  const encuentros = await db
    .select({
      id: schema.encuentros.id,
      groupId: schema.encuentros.groupId,
      title: schema.encuentros.title,
      date: schema.encuentros.encuentroDate,
      publishQueuedAt: schema.encuentroGrupos.publishPushQueuedAt,
      groupCreatedAt: schema.encuentroGrupos.createdAt,
    })
    .from(schema.encuentros)
    .innerJoin(
      schema.encuentroGrupos,
      and(
        tenantWhere(schema.encuentroGrupos, ctx),
        eq(schema.encuentroGrupos.id, schema.encuentros.groupId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.encuentros, ctx),
        eq(schema.encuentros.status, "activo"),
        gte(schema.encuentros.encuentroDate, period.start),
        lte(schema.encuentros.encuentroDate, period.end),
        country === null ? undefined : eq(schema.encuentros.country, country),
      ),
    )
    .orderBy(asc(schema.encuentros.encuentroDate), asc(schema.encuentros.id));

  if (encuentros.length === 0) return { rows: [] };

  const encuentroIds = encuentros.map((row) => row.id);
  const groupIds = [...new Set(encuentros.map((row) => row.groupId))];

  const [notices, signups] = await Promise.all([
    db
      .select({
        userId: schema.memberNotifications.userId,
        kind: schema.memberNotifications.kind,
        refId: schema.memberNotifications.refId,
        readAt: schema.memberNotifications.readAt,
        homeBranchId: schema.users.branchId,
      })
      .from(schema.memberNotifications)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.memberNotifications.userId),
          eq(schema.users.role, "member"),
          isNull(schema.users.deletedAt),
        ),
      )
      .where(
        and(
          tenantWhere(schema.memberNotifications, ctx),
          or(
            and(
              eq(schema.memberNotifications.kind, KIND_PUBLISHED),
              inArray(schema.memberNotifications.refId, groupIds),
            ),
            and(
              inArray(schema.memberNotifications.kind, [
                KIND_REMINDER,
                KIND_LAST_CALL,
              ]),
              inArray(schema.memberNotifications.refId, encuentroIds),
            ),
          ),
        ),
      ),
    db
      .select({
        encuentroId: schema.encuentroInscripciones.encuentroId,
        userId: schema.encuentroInscripciones.userId,
        status: schema.encuentroInscripciones.status,
        homeBranchId: schema.users.branchId,
      })
      .from(schema.encuentroInscripciones)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.encuentroInscripciones.userId),
          eq(schema.users.role, "member"),
          isNull(schema.users.deletedAt),
        ),
      )
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          inArray(schema.encuentroInscripciones.encuentroId, encuentroIds),
        ),
      ),
  ]);

  const allowedCache = new Map<number, boolean>();
  const allowed = (userId: number, homeBranchId: number): boolean => {
    const cached = allowedCache.get(userId);
    if (cached !== undefined) return cached;
    const result = inScope(placeOf(userId, homeBranchId), scope);
    allowedCache.set(userId, result);
    return result;
  };

  // Avisos por grupo (publicación) y por encuentro (los otros dos): dos mapas
  // distintos porque `ref_id` no significa lo mismo en uno y en otro.
  const publishedTo = new Map<number, Set<number>>(); // grupo -> avisados
  const publishedRead = new Map<number, Set<number>>(); // grupo -> leyeron la publicación
  const remindedRead = new Map<number, Set<number>>(); // encuentro -> leyeron recordatorio o último llamado
  const addTo = (
    map: Map<number, Set<number>>,
    key: number,
    userId: number,
  ): void => {
    const set = map.get(key) ?? new Set<number>();
    set.add(userId);
    map.set(key, set);
  };
  for (const notice of notices) {
    if (notice.refId === null) continue;
    if (!allowed(notice.userId, notice.homeBranchId)) continue;
    if (notice.kind === KIND_PUBLISHED) {
      addTo(publishedTo, notice.refId, notice.userId);
      if (notice.readAt !== null) {
        addTo(publishedRead, notice.refId, notice.userId);
      }
    } else if (notice.readAt !== null) {
      addTo(remindedRead, notice.refId, notice.userId);
    }
  }

  const signedUp = new Map<number, Set<number>>(); // encuentro -> anotados (aunque sea baja)
  const stillListed = new Map<number, Set<number>>(); // encuentro -> con una inscripción en `asiste`
  for (const signup of signups) {
    if (!allowed(signup.userId, signup.homeBranchId)) continue;
    addTo(signedUp, signup.encuentroId, signup.userId);
    if (signup.status === "asiste") {
      addTo(stillListed, signup.encuentroId, signup.userId);
    }
  }

  const empty = new Set<number>();
  return {
    rows: encuentros.map((row) => {
      const notified = publishedTo.get(row.groupId) ?? empty;
      const readers = new Set<number>();
      for (const userId of publishedRead.get(row.groupId) ?? empty) {
        readers.add(userId);
      }
      for (const userId of remindedRead.get(row.id) ?? empty) {
        // Un recordatorio leído por quien no recibió la publicación no suma.
        if (notified.has(userId)) readers.add(userId);
      }
      const signed = signedUp.get(row.id) ?? empty;
      const listed = stillListed.get(row.id) ?? empty;

      // PD-23: la bandeja se borra a los 90 días, medidos desde el aviso.
      const noticeAt = row.publishQueuedAt ?? row.groupCreatedAt;
      const stale =
        now.getTime() - noticeAt.getTime() > INBOX_RETENTION_DAYS * DAY_MS;

      let notNotified = 0;
      for (const userId of signed) {
        if (!notified.has(userId)) notNotified += 1;
      }

      return {
        key: `enc_${row.id}`,
        title: row.title,
        date: row.date,
        notNotified: stale ? null : notNotified,
        steps: [
          stale
            ? {
                key: "notified" as const,
                label: "Recibieron el aviso",
                ...unmeasured("encuentros.notice"),
                value: null,
              }
            : measuredStep("notified", "Recibieron el aviso", {
                count: notified.size,
                ratio: null,
              }),
          stale
            ? {
                key: "read" as const,
                label: "Leyeron algún aviso",
                ...unmeasured("encuentros.notice"),
                value: null,
              }
            : measuredStep("read", "Leyeron algún aviso", {
                count: readers.size,
                ratio: ratio(readers.size, notified.size),
              }),
          {
            key: "viewed" as const,
            label: "Vieron el encuentro",
            ...unmeasured("encuentros.viewed"),
            value: null,
          },
          measuredStep("signed", "Se anotaron", {
            count: signed.size,
            ratio: null,
          }),
          measuredStep("listed", "Siguen en lista", {
            count: listed.size,
            ratio: ratio(listed.size, signed.size),
          }),
          {
            key: "attended" as const,
            label: "Fueron",
            ...unmeasured("encuentros.attended"),
            value: null,
          },
        ],
      };
    }),
  };
}
