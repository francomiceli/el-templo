// Module: encuentros — "visto" de Ágora y regla de "nuevo" (fase 221, plan 08)
//
// D-24 / Propuesta 8: el botón Ágora lleva un punto cuando hay un encuentro
// próximo del país que el alumno todavía no vio, y la tarjeta lleva la palabra
// "Nuevo". El dato vive en el servidor (`member_profiles.agora_seen_at`, migración
// 0370) para que valga igual en dos teléfonos del mismo alumno.
//
// `unseenEncuentroIds` es la ÚNICA fuente de "nuevo": el conteo del punto
// (`GET /unseen-count`) y el `isNew` de cada tarjeta (plan 11) salen de acá.
//
// DP-13: "nuevo" es por FECHA (cada fecha de un encuentro es una tarjeta, y
// una fecha agregada después a un encuentro ya publicado también es nueva), y se
// compara `created_at >= agora_seen_at`. Las dos marcas guardan segundos, así que
// la de visto se recorta al segundo: un encuentro publicado en el mismo segundo en
// que el alumno entra figura como nuevo una vez más. Se prefirió eso a que un
// encuentro nuevo pase sin punto.
//
// Privacidad: solo cuenta encuentros del país de quien mira y a los que puede
// anotarse. Nada de personas.

import { and, asc, eq, gte, inArray, or } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  todayInTz,
} from "../shared/date-utils";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import type { MemberViewer } from "./queries";
import { AGORA_UPCOMING_LIMIT, canJoin, hasStarted } from "./rules";

type DbInstance = MySql2Database<typeof schema>;

/**
 * Marca que el alumno entró a Ágora con la lista cargada. Se pisa en cada
 * entrada (a diferencia de `community_notice_seen_at`). Upsert: un alumno puede no
 * tener fila de `member_profiles`. Solo escribe esa columna.
 *
 * El instante se recorta al segundo hacia abajo (DP-13): `created_at` y los
 * `TIMESTAMP` guardan segundos.
 */
export async function markAgoraSeen(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  now: Date = new Date(),
): Promise<void> {
  const agoraSeenAt = new Date(Math.floor(now.getTime() / 1000) * 1000);
  // Sin mirar `affectedRows` (mysql2 usa FOUND_ROWS).
  await db
    .insert(schema.memberProfiles)
    .values(tenantValues(ctx, { userId, agoraSeenAt }))
    .onDuplicateKeyUpdate({ set: { agoraSeenAt } });
}

/**
 * Ids de los encuentros próximos que son nuevos para quien mira (Propuesta 8).
 * Es nuevo el encuentro que cumple TODO esto:
 *  - activo, del país de quien mira y que todavía no empezó;
 *  - de los que puede anotarse (`canJoin`);
 *  - creado en o después de la última entrada a Ágora (sin marca: todos);
 *  - sin inscripción viva (`asiste` o `espera`) ni reserva viva en su horario y
 *    su fecha.
 *
 * Sin quien mira (equipo, cuenta borrada) o sin país: conjunto vacío.
 * Como máximo cuatro consultas, sin importar cuántos encuentros haya.
 */
export async function unseenEncuentroIds(
  db: DbInstance,
  ctx: TenantContext,
  viewer: MemberViewer | null,
  now: Date = new Date(),
): Promise<Set<number>> {
  const unseen = new Set<number>();
  if (!viewer || viewer.country === null) return unseen;

  // (1) La marca de la última entrada.
  const [profile] = await db
    .select({ agoraSeenAt: schema.memberProfiles.agoraSeenAt })
    .from(schema.memberProfiles)
    .where(
      and(
        tenantWhere(schema.memberProfiles, ctx),
        eq(schema.memberProfiles.userId, viewer.userId),
      ),
    )
    .limit(1);
  const seenAt = profile?.agoraSeenAt ?? null;

  // (2) Candidatos: mismo piso de fechas que `getNext` (ayer) y el filtro fino
  // (que ya empezó) en JS, con la zona de cada encuentro.
  const yesterday = addDays(todayInTz(DEFAULT_TENANT_TIMEZONE, now), -1);
  const candidates = await db
    .select({
      id: schema.encuentros.id,
      date: schema.encuentros.encuentroDate,
      startTime: schema.encuentros.startTime,
      timezone: schema.encuentros.timezone,
      whoCanJoin: schema.encuentroGrupos.whoCanJoin,
      signupMode: schema.encuentroGrupos.signupMode,
      scheduleId: schema.encuentroGrupos.scheduleId,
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
        eq(schema.encuentros.country, viewer.country),
        eq(schema.encuentros.status, "activo"),
        gte(schema.encuentros.encuentroDate, yesterday),
        seenAt === null ? undefined : gte(schema.encuentros.createdAt, seenAt),
      ),
    )
    .orderBy(
      asc(schema.encuentros.encuentroDate),
      asc(schema.encuentros.startTime),
      asc(schema.encuentros.id),
    )
    .limit(AGORA_UPCOMING_LIMIT);

  // (3) Lo que ya empezó y aquello a lo que no puede anotarse.
  const open = candidates.filter(
    (c) =>
      !hasStarted(now, c.date, c.startTime, c.timezone) &&
      canJoin({ whoCanJoin: c.whoCanJoin, userStatus: viewer.status ?? "" }),
  );
  if (open.length === 0) return unseen;

  // (4) Inscripción viva.
  const enrolled = await db
    .select({ encuentroId: schema.encuentroInscripciones.encuentroId })
    .from(schema.encuentroInscripciones)
    .where(
      and(
        tenantWhere(schema.encuentroInscripciones, ctx),
        eq(schema.encuentroInscripciones.userId, viewer.userId),
        inArray(
          schema.encuentroInscripciones.encuentroId,
          open.map((c) => c.id),
        ),
        inArray(schema.encuentroInscripciones.status, ["asiste", "espera"]),
      ),
    );
  const enrolledIds = new Set(enrolled.map((row) => row.encuentroId));

  // (5) Reserva viva en el horario y la fecha de un reservable.
  const slots = open.filter(
    (c): c is typeof c & { scheduleId: number } =>
      c.signupMode === "reservable" && c.scheduleId !== null,
  );
  const bookedSlots = new Set<string>();
  if (slots.length > 0) {
    const bookings = await db
      .select({
        scheduleId: schema.bookings.scheduleId,
        date: schema.bookings.bookingDate,
      })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, viewer.userId),
          inArray(schema.bookings.status, [
            "reservado",
            "qr_escaneado",
            "confirmado",
            "lista_espera",
          ]),
          or(
            ...slots.map((c) =>
              and(
                eq(schema.bookings.scheduleId, c.scheduleId),
                eq(schema.bookings.bookingDate, c.date),
              ),
            ),
          ),
        ),
      );
    for (const row of bookings)
      bookedSlots.add(`${row.scheduleId}|${row.date}`);
  }

  for (const c of open) {
    if (enrolledIds.has(c.id)) continue;
    if (
      c.signupMode === "reservable" &&
      c.scheduleId !== null &&
      bookedSlots.has(`${c.scheduleId}|${c.date}`)
    ) {
      continue;
    }
    unseen.add(c.id);
  }
  return unseen;
}
