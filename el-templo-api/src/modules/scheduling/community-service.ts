// Module: scheduling (fase 214, comunidad)
//
// Estado de visibilidad del alumno en la lista de anotados (D-05, D-06, D-07,
// D-09, D-11, D-47). Las reglas viven en `community-visibility.ts` (puras); este
// servicio las alimenta con lo que hay en la base:
//
// - `getViewerCommunityState`: preferencia guardada, aviso visto, visibilidad
//   efectiva y si tiene un plan en vigor. El plan en vigor NUNCA sale de
//   `users.status` (se desfasa cuando una suscripcion vence sin recompute): va
//   por `activeMemberExists`, en una consulta APARTE con `.where()` (dentro de
//   un `.select()` resolveria columnas sin calificar y daria siempre falso).
// - `setCommunityVisibility` y `markCommunityNoticeSeen`: upserts sobre
//   `member_profiles`. Un socio freemium puede no tener fila todavia.
//
// El `userId` sale siempre del JWT: ninguna ruta acepta el id de otra persona.
//
// Fase 218: general, quienes van y Olimpo (D-01, D-02, D-09).
// Fase 219.1: consentimiento, fecha de corte y menores (DP-34): cada lectura
// de visibilidad pasa `consentColumns` + `getConsentCutoff` a la regla.

import { and, eq, inArray, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import { BadRequestError, NotFoundError } from "../shared/errors";
import { ALL_STAFF_ROLES } from "../shared/permissions";
import { activeMemberExists } from "../shared/active-member";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "./community-consent-text";
import {
  consentColumns,
  consentFacts,
  getConsentCutoff,
} from "./community-consent";
import {
  appearsInAttendees,
  consentRequired,
  planCommunityUpdate,
  resolveCommunityVisibility,
  type CommunityChange,
  type CommunityConsentInput,
  type CommunityPreferences,
  type ConsentAnswer,
  type CommunityVisibility,
  type DefaultVisibilityInput,
} from "./community-visibility";

type DbInstance = MySql2Database<typeof schema>;

export interface ViewerCommunityState {
  /**
   * Aparece en quienes van: general prendido y parte prendida
   * (= `visibility.inAttendees`).
   */
  visible: boolean;
  /** Preferencia guardada de quienes van (`null` = rige la regla por defecto). */
  preference: boolean | null;
  /** Preferencias guardadas de las tres piezas (NULL = sin elegir). */
  preferences: CommunityPreferences;
  /** Datos con los que se resuelven las reglas por defecto de este alumno. */
  defaultInput: DefaultVisibilityInput;
  /**
   * Consentimiento, foto previa y corte con los que se resolvio la regla
   * (D-03, D-23). Quien escribe preferencias lo pasa a `planCommunityUpdate`.
   */
  consentInput: CommunityConsentInput;
  /** Estado efectivo de las tres piezas (fase 218). */
  visibility: CommunityVisibility;
  /**
   * Consentimiento del pop-up (219.1): ultima respuesta y su version, y si
   * tiene que responder (D-12, D-20: alumno adulto con respuesta de otra
   * version o ninguna; un oculto por el corte tambien).
   */
  consent: {
    answer: ConsentAnswer | null;
    version: string | null;
    required: boolean;
  };
  noticeSeen: boolean;
  isStaff: boolean;
  /** Plan en vigor segun `activeMemberExists`, nunca `users.status`. */
  hasPlanInEffect: boolean;
  branchId: number;
  branchCountry: string;
}

const STAFF_ROLES: readonly string[] = ALL_STAFF_ROLES;

export async function getViewerCommunityState(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<ViewerCommunityState> {
  const [row] = await db
    .select({
      role: schema.users.role,
      branchId: schema.users.branchId,
      dateOfBirth: schema.users.dateOfBirth,
      branchCountry: schema.branches.country,
      branchTimezone: schema.branches.timezone,
      preference: schema.memberProfiles.communityVisible,
      general: schema.memberProfiles.communityGeneral,
      olimpo: schema.memberProfiles.communityOlimpo,
      noticeSeenAt: schema.memberProfiles.communityNoticeSeenAt,
      ...consentColumns,
      consentVersion: schema.memberProfiles.communityConsentVersion,
    })
    .from(schema.users)
    .leftJoin(
      schema.branches,
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.id, schema.users.branchId),
      ),
    )
    .leftJoin(
      schema.memberProfiles,
      and(
        tenantWhere(schema.memberProfiles, ctx),
        eq(schema.memberProfiles.userId, schema.users.id),
      ),
    )
    .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
    .limit(1);

  if (!row) throw new NotFoundError("Usuario no encontrado");

  // Consulta aparte: `activeMemberExists` es un EXISTS correlacionado y no va
  // dentro de un `.select()`.
  const [planRows, consentCutoff] = await Promise.all([
    db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, userId),
          activeMemberExists(schema.users.id, ctx),
        ),
      )
      .limit(1),
    getConsentCutoff(db, ctx),
  ]);

  const branchCountry = row.branchCountry ?? "AR";
  const todayLocal = todayInTz(row.branchTimezone ?? DEFAULT_TENANT_TIMEZONE);
  const preference = row.preference ?? null;
  const defaultInput: DefaultVisibilityInput = {
    dateOfBirth: row.dateOfBirth,
    branchCountry,
    todayLocal,
  };
  const preferences: CommunityPreferences = {
    general: row.general ?? null,
    attendees: preference,
    olimpo: row.olimpo ?? null,
  };
  const consentInput = consentFacts(row, consentCutoff);
  const visibility = resolveCommunityVisibility({
    ...preferences,
    ...defaultInput,
    ...consentInput,
  });

  return {
    visible: visibility.inAttendees,
    preference,
    preferences,
    defaultInput,
    consentInput,
    visibility,
    consent: {
      answer: consentInput.consent,
      version: row.consentVersion ?? null,
      required: consentRequired({
        isMember: row.role === "member",
        dateOfBirth: row.dateOfBirth,
        todayLocal,
        answeredVersion: row.consentVersion ?? null,
        currentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
      }),
    },
    noticeSeen: row.noticeSeenAt !== null,
    isStaff: STAFF_ROLES.includes(row.role),
    hasPlanInEffect: planRows.length > 0,
    branchId: row.branchId,
    branchCountry,
  };
}

/**
 * ME-01 (fase 215): de `userIds`, quienes HOY NO aparecen en quienes van
 * (general apagado o parte apagada; `appearsInAttendees` con las preferencias,
 * la edad, el pais y el dia local de la sede de cada uno). Es la misma regla
 * que filtra a los anotados. Estar fuera del Olimpo no cuenta (D-07 de la 218).
 * Un id que no existe no figura como oculto: el llamador decide que hacer sin
 * datos.
 */
export async function hiddenCommunityUserIds(
  db: DbInstance,
  ctx: TenantContext,
  userIds: readonly number[],
  now: Date = new Date(),
): Promise<Set<number>> {
  const hidden = new Set<number>();
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return hidden;

  const rows = await db
    .select({
      id: schema.users.id,
      dateOfBirth: schema.users.dateOfBirth,
      branchCountry: schema.branches.country,
      branchTimezone: schema.branches.timezone,
      preference: schema.memberProfiles.communityVisible,
      general: schema.memberProfiles.communityGeneral,
      ...consentColumns,
    })
    .from(schema.users)
    .leftJoin(
      schema.branches,
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.id, schema.users.branchId),
      ),
    )
    .leftJoin(
      schema.memberProfiles,
      and(
        tenantWhere(schema.memberProfiles, ctx),
        eq(schema.memberProfiles.userId, schema.users.id),
      ),
    )
    .where(and(tenantWhere(schema.users, ctx), inArray(schema.users.id, ids)));

  // El corte se lee UNA vez para todos los ids (DP-7).
  const consentCutoff = await getConsentCutoff(db, ctx);
  for (const row of rows) {
    const visible = appearsInAttendees({
      general: row.general ?? null,
      attendees: row.preference ?? null,
      dateOfBirth: row.dateOfBirth,
      branchCountry: row.branchCountry ?? "AR",
      todayLocal: todayInTz(row.branchTimezone ?? DEFAULT_TENANT_TIMEZONE, now),
      ...consentFacts(row, consentCutoff),
    });
    if (!visible) hidden.add(row.id);
  }
  return hidden;
}

/**
 * Guarda la preferencia del alumno (D-05, fase 218) y devuelve el estado
 * releido. La regla la decide `planCommunityUpdate`: este método no agrega
 * casos propios.
 *
 * - Contrato viejo `{visible:false}` = oculto de todo (general, quiénes van y
 *   Olimpo en 0, como la migración: con `community_visible` en 0 el código
 *   anterior tampoco lo muestra tras un rollback). `{visible:true}` = general
 *   y quiénes van prendidos, Olimpo sin tocar (decisión 8).
 * - Contrato nuevo: apagar el general no pisa las partes (D-02); prenderlo
 *   vuelve a las partes como estaban y, si no aparecería en nada, prende las
 *   dos (decisión 5).
 * - Un menor que intenta prender cualquier cosa recibe 400 y no se guarda
 *   nada (D-13, DP-14).
 */
export async function setCommunityVisibility(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  change: CommunityChange,
): Promise<ViewerCommunityState> {
  const state = await getViewerCommunityState(db, ctx, userId);
  const plan = planCommunityUpdate(
    { ...state.preferences, ...state.defaultInput, ...state.consentInput },
    change,
  );
  if (!plan.ok)
    throw new BadRequestError("La comunidad es para mayores de 18.");

  // Solo las claves presentes: nunca se pisa una parte que no vino (D-02).
  const cols: {
    communityGeneral?: boolean;
    communityVisible?: boolean;
    communityOlimpo?: boolean;
  } = {};
  if (plan.set.general !== undefined) cols.communityGeneral = plan.set.general;
  if (plan.set.attendees !== undefined) {
    cols.communityVisible = plan.set.attendees;
  }
  if (plan.set.olimpo !== undefined) cols.communityOlimpo = plan.set.olimpo;

  if (Object.keys(cols).length > 0) {
    // Upsert sin mirar `affectedRows` (mysql2 usa FOUND_ROWS): un socio
    // freemium puede no tener fila de `member_profiles`.
    await db
      .insert(schema.memberProfiles)
      .values(tenantValues(ctx, { userId, ...cols }))
      .onDuplicateKeyUpdate({ set: cols });
  }
  return getViewerCommunityState(db, ctx, userId);
}

/**
 * Marca que el alumno vio el aviso de visibilidad (D-06). Idempotente: la
 * primera marca no se pisa (`COALESCE`).
 */
export async function markCommunityNoticeSeen(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<void> {
  // Redondeado al segundo: TIMESTAMP no guarda fraccion y MySQL redondea.
  const now = new Date(Math.round(Date.now() / 1000) * 1000);
  await db
    .insert(schema.memberProfiles)
    .values(tenantValues(ctx, { userId, communityNoticeSeenAt: now }))
    .onDuplicateKeyUpdate({
      set: {
        communityNoticeSeenAt: sql`COALESCE(community_notice_seen_at, VALUES(community_notice_seen_at))`,
      },
    });
}
