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

import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../shared/errors";
import { ALL_STAFF_ROLES } from "../shared/permissions";
import { activeMemberExists } from "../shared/active-member";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import {
  COMMUNITY_CONSENT_CURRENT_VERSION,
  COMMUNITY_CONSENT_EQUIVALENT_VERSIONS,
  consentTextHash,
  isKnownConsentVersion,
} from "./community-consent-text";
import {
  appendConsentLog,
  consentColumns,
  consentFacts,
  getConsentCutoff,
} from "./community-consent";
import {
  appearsInAttendees,
  consentRequired,
  planCommunityUpdate,
  planConsentAnswer,
  resolveCommunityVisibility,
  type CommunityChange,
  type CommunityConsentInput,
  type CommunityPreferences,
  type CommunityColumnSet,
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
  /** Rol del usuario: solo `member` responde el pop-up (DP-10, DP-43). */
  role: string;
  isStaff: boolean;
  /** Plan en vigor segun `activeMemberExists`, nunca `users.status`. */
  hasPlanInEffect: boolean;
  branchId: number;
  branchCountry: string;
  /** Zona de la sede de quien mira (el default del gimnasio si no tiene sede). */
  branchTimezone: string;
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
  const branchTimezone = row.branchTimezone ?? DEFAULT_TENANT_TIMEZONE;
  const todayLocal = todayInTz(branchTimezone);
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
        equivalentVersions: COMMUNITY_CONSENT_EQUIVALENT_VERSIONS,
      }),
    },
    noticeSeen: row.noticeSeenAt !== null,
    role: row.role,
    isStaff: STAFF_ROLES.includes(row.role),
    hasPlanInEffect: planRows.length > 0,
    branchId: row.branchId,
    branchCountry,
    branchTimezone,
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

/** Un alumno que puede figurar en el Olimpo (fase 221). Nunca trae el apellido entero. */
export interface OlimpoMemberRow {
  userId: number;
  branchId: number | null;
  branchTimezone: string;
  firstName: string;
  lastInitial: string | null;
}

/**
 * Fase 221 (COM-05, D-11): los alumnos que HOY pueden figurar en el Olimpo de un
 * pais. Es la unica puerta de privacidad de la lista: nadie que no pase por
 * aca puede mostrarse con nombre.
 *
 * Reglas (todas juntas): rol `member`, cuenta no borrada, sede del pais pedido
 * (218 D-11: un pais no ve a otro), plan en vigor segun `activeMemberExists`
 * (deja afuera a quien solo tiene un plan de prueba, DP-21) y `inOlimpo` de
 * `resolveCommunityVisibility` (218 D-03, 219.1 D-13 y D-19): general y parte
 * Olimpo prendidos, sin "No acepto", sin quedar oculto por la fecha de corte,
 * mayor de 18 y, en el pais, con la regla por defecto o una preferencia propia.
 * El corte se lee UNA vez para todos (DP-7).
 *
 * `userIds` es SOLO un recorte de rendimiento que se suma a las reglas, nunca
 * las reemplaza: con `[]` devuelve `[]` sin consultar. El plan 04 suma primero
 * la semana y pide la visibilidad solo de quienes sumaron.
 *
 * Solo selecciona la inicial del apellido (`LEFT(last_name, 1)`), nunca el
 * apellido, el mail, el telefono ni la fecha de nacimiento hacia afuera.
 *
 * Ojo: quien NO esta aca sigue sumando Aura. Esto se usa al armar la lista,
 * nunca para decidir si se acredita.
 */
export async function olimpoMemberRows(
  db: DbInstance,
  ctx: TenantContext,
  input: { country: string; now?: Date; userIds?: readonly number[] },
): Promise<OlimpoMemberRow[]> {
  const now = input.now ?? new Date();
  const ids = input.userIds === undefined ? null : [...new Set(input.userIds)];
  if (ids !== null && ids.length === 0) return [];

  // Sin sede = pais por defecto (como el resto del archivo).
  const countryMatches =
    input.country === "AR"
      ? or(isNull(schema.branches.country), eq(schema.branches.country, "AR"))
      : eq(schema.branches.country, input.country);

  const rows = await db
    .select({
      id: schema.users.id,
      branchId: schema.users.branchId,
      firstName: schema.users.firstName,
      lastInitial: sql<string | null>`LEFT(${schema.users.lastName}, 1)`,
      dateOfBirth: schema.users.dateOfBirth,
      branchCountry: schema.branches.country,
      branchTimezone: schema.branches.timezone,
      general: schema.memberProfiles.communityGeneral,
      attendees: schema.memberProfiles.communityVisible,
      olimpo: schema.memberProfiles.communityOlimpo,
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
    .where(
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.role, "member"),
        isNull(schema.users.deletedAt),
        countryMatches,
        activeMemberExists(schema.users.id, ctx),
        ids === null ? undefined : inArray(schema.users.id, ids),
      ),
    );

  // El corte se lee UNA vez para todos (DP-7).
  const consentCutoff = await getConsentCutoff(db, ctx);
  const members: OlimpoMemberRow[] = [];
  for (const row of rows) {
    const branchTimezone = row.branchTimezone ?? DEFAULT_TENANT_TIMEZONE;
    const visibility = resolveCommunityVisibility({
      general: row.general ?? null,
      attendees: row.attendees ?? null,
      olimpo: row.olimpo ?? null,
      dateOfBirth: row.dateOfBirth,
      branchCountry: row.branchCountry ?? "AR",
      todayLocal: todayInTz(branchTimezone, now),
      ...consentFacts(row, consentCutoff),
    });
    if (!visibility.inOlimpo) continue;
    members.push({
      userId: row.id,
      branchId: row.branchId,
      branchTimezone,
      firstName: row.firstName ?? "",
      lastInitial: row.lastInitial,
    });
  }
  return members;
}

/**
 * Fase 219.1 (DP-21): país de la sede de cada alumno (`?? "AR"` como el resto del
 * archivo), en UNA consulta. Un id que no existe no figura en el mapa. Sirve para
 * comparar países entre dos alumnos (quien reporta y la dueña de una foto).
 */
export async function branchCountriesOf(
  db: DbInstance,
  ctx: TenantContext,
  userIds: readonly number[],
): Promise<Map<number, string>> {
  const countries = new Map<number, string>();
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return countries;
  const rows = await db
    .select({
      id: schema.users.id,
      branchCountry: schema.branches.country,
    })
    .from(schema.users)
    .leftJoin(
      schema.branches,
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.id, schema.users.branchId),
      ),
    )
    .where(and(tenantWhere(schema.users, ctx), inArray(schema.users.id, ids)));
  for (const row of rows) {
    countries.set(row.id, row.branchCountry ?? "AR");
  }
  return countries;
}

/** Columnas de `member_profiles` que escribe un conjunto de partes (D-02). */
interface CommunityColumns {
  communityGeneral?: boolean;
  communityVisible?: boolean;
  communityOlimpo?: boolean;
}

/** Solo las claves presentes: nunca se pisa una parte que no vino (D-02). */
function columnsOf(set: CommunityColumnSet): CommunityColumns {
  const cols: CommunityColumns = {};
  if (set.general !== undefined) cols.communityGeneral = set.general;
  if (set.attendees !== undefined) cols.communityVisible = set.attendees;
  if (set.olimpo !== undefined) cols.communityOlimpo = set.olimpo;
  return cols;
}

/** Preferencias guardadas con las claves de `set` encima (lo que queda tras escribir). */
function preferencesAfter(
  current: CommunityPreferences,
  set: CommunityColumnSet,
): CommunityPreferences {
  return {
    general: set.general ?? current.general,
    attendees: set.attendees ?? current.attendees,
    olimpo: set.olimpo ?? current.olimpo,
  };
}

/**
 * Respuesta compartida de las dos rutas de comunidad del alumno (contrato
 * 219.1): el estado releido, con `allowed` (falso para un menor, D-13) y el
 * consentimiento que la app necesita para decidir si pregunta.
 */
export interface CommunityStateResponse {
  visible: boolean;
  noticeSeen: boolean;
  general: boolean;
  attendees: boolean;
  olimpo: boolean;
  olimpoAllowed: boolean;
  allowed: boolean;
  consent: { required: boolean; answer: ConsentAnswer | null };
}

export function communityStateResponse(
  state: ViewerCommunityState,
): CommunityStateResponse {
  return {
    visible: state.visible,
    noticeSeen: state.noticeSeen,
    general: state.visibility.general,
    attendees: state.visibility.attendees,
    olimpo: state.visibility.olimpo,
    olimpoAllowed: state.visibility.olimpoAllowed,
    allowed: state.visibility.allowed,
    consent: {
      required: state.consent.required,
      answer: state.consent.answer,
    },
  };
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
 * - Fase 219.1 (D-04, VIS-06): cada cambio escribe UNA fila `perfil` en el
 *   historial, en la misma transaccion que el upsert. `appVersion` es null si
 *   la app no la manda (app vieja = version desconocida).
 */
export async function setCommunityVisibility(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  change: CommunityChange,
  appVersion: string | null = null,
): Promise<ViewerCommunityState> {
  const state = await getViewerCommunityState(db, ctx, userId);
  const plan = planCommunityUpdate(
    { ...state.preferences, ...state.defaultInput, ...state.consentInput },
    change,
  );
  if (!plan.ok)
    throw new BadRequestError("La comunidad es para mayores de 18.");

  const cols = columnsOf(plan.set);

  if (Object.keys(cols).length > 0) {
    await db.transaction(async (tx) => {
      // Upsert sin mirar `affectedRows` (mysql2 usa FOUND_ROWS): un socio
      // freemium puede no tener fila de `member_profiles`.
      await tx
        .insert(schema.memberProfiles)
        .values(tenantValues(ctx, { userId, ...cols }))
        .onDuplicateKeyUpdate({ set: cols });
      await appendConsentLog(tx, ctx, {
        userId,
        source: "perfil",
        answer: null,
        preferences: preferencesAfter(state.preferences, plan.set),
        textVersion: null,
        textHash: null,
        appVersion,
        branchId: state.branchId,
        country: state.branchCountry,
      });
    });
  }
  return getViewerCommunityState(db, ctx, userId);
}

/**
 * Guarda la respuesta al pop-up de la comunidad (fase 219.1).
 *
 * - D-01 / D-10: "acepto" prende general, quiénes van y Olimpo; "no_acepto"
 *   apaga solo el general y deja las partes como estaban.
 * - D-04: una fila `popup` en el historial (respuesta, version y huella del
 *   texto calculada aca, version de la app, sede y pais, preferencias
 *   resultantes), en la misma transaccion que `member_profiles`.
 * - D-13 / DP-15: un menor no responde (400, nada se escribe).
 * - DP-3: version de texto desconocida = 400 sin escribir.
 * - DP-10 / DP-43: solo una cuenta de alumno responde; el staff recibe 403.
 * - DP-12: responder marca visto el aviso de la 214 (`COALESCE`: la primera
 *   marca no se pisa).
 */
export async function answerCommunityConsent(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  input: {
    answer: ConsentAnswer;
    textVersion: string;
    appVersion: string | null;
  },
): Promise<ViewerCommunityState> {
  const state = await getViewerCommunityState(db, ctx, userId);
  if (state.role !== "member") {
    throw new ForbiddenError("Solo los alumnos responden este aviso.");
  }
  if (!state.visibility.allowed) {
    throw new BadRequestError("La comunidad es para mayores de 18.");
  }
  if (!isKnownConsentVersion(input.textVersion)) {
    throw new BadRequestError("No reconocemos esta versión del texto.");
  }

  const set = planConsentAnswer(input.answer);
  const cols = columnsOf(set);
  // Redondeado al segundo: TIMESTAMP no guarda fraccion y MySQL redondea.
  const now = new Date(Math.round(Date.now() / 1000) * 1000);

  await db.transaction(async (tx) => {
    await tx
      .insert(schema.memberProfiles)
      .values(
        tenantValues(ctx, {
          userId,
          ...cols,
          communityConsent: input.answer,
          communityConsentVersion: input.textVersion,
          communityConsentAt: now,
          communityNoticeSeenAt: now,
        }),
      )
      .onDuplicateKeyUpdate({
        set: {
          ...cols,
          communityConsent: input.answer,
          communityConsentVersion: input.textVersion,
          communityConsentAt: now,
          communityNoticeSeenAt: sql`COALESCE(community_notice_seen_at, VALUES(community_notice_seen_at))`,
        },
      });
    await appendConsentLog(tx, ctx, {
      userId,
      source: "popup",
      answer: input.answer,
      preferences: preferencesAfter(state.preferences, set),
      textVersion: input.textVersion,
      textHash: consentTextHash(input.textVersion),
      appVersion: input.appVersion,
      branchId: state.branchId,
      country: state.branchCountry,
    });
  });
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
