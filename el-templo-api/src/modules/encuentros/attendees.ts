// Module: encuentros — quiénes van (fase 219, plan 06)
//
// Fase 219 EVT-03: misma regla que la lista de Reservas (218 D-01). La lista de
// espera no cuenta en "van".
//
// - Sale de las inscripciones `asiste` vivas de cuentas no borradas.
// - Quien se oculta (general o quiénes van, es menor de 18, está oculto por el
//   corte sin respuesta o es de sede fuera de AR sin haberse activado) no genera fila: solo cuenta en `total` y en `hiddenCount`
//   (`appearsInAttendees`).
// - Quien mira ve la lista con reciprocidad: staff, o alumno con plan en vigor y
//   visible (`listAccess`). Si no, solo el número.
// - Solo nombre de pila e inicial del apellido: el apellido completo nunca se
//   selecciona (`LEFT(last_name, 1)` en SQL).
// - Foto firmada y Aura ganada en paralelo (`Promise.all`), igual que Reservas.

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import * as schema from "../../db/schema";
import { shownAuraByUsers } from "../aura/earned";
import { resolveCommunityPhotos } from "../members/profile-photo-service";
import { consentColumns, consentFacts } from "../scheduling/community-consent";
import {
  appearsInAttendees,
  listAccess,
  type ConsentAnswer,
  type ListAccessReason,
} from "../scheduling/community-visibility";
import {
  getViewerCommunityState,
  type ViewerCommunityState,
} from "../scheduling/community-service";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { DbOrTx } from "./queries";

/** Fila de salida: exactamente estos campos, nada que distinga a nadie. */
export interface EncuentroAttendee {
  firstName: string;
  lastInitial: string | null;
  photoUrl: string | null;
  photoId: number | null;
  aura: number | null;
  isMe: boolean;
}

export interface EncuentroGoersResult {
  total: number;
  canSeeList: boolean;
  reason: ListAccessReason;
  attendees: EncuentroAttendee[];
  hiddenCount: number;
  viewer: { visible: boolean; noticeSeen: boolean };
}

export interface EncuentroGoerRow {
  userId: number;
  firstName: string;
  lastInitial: string | null;
  dateOfBirth: string | null;
  branchCountry: string | null;
  communityVisible: boolean | null;
  communityGeneral: boolean | null;
  /** Ultima respuesta al pop-up (219.1); null = nunca respondio. */
  consent: ConsentAnswer | null;
  /** D-23: ya se mostraba antes de la fase 219.1. */
  priorShown: boolean;
  signedAt: Date;
}

/**
 * Anotados (`asiste`) vivos de un encuentro, de cuentas no borradas, en orden de
 * inscripción (`signed_at`, luego `id`). Lee `communityVisible` Y `communityGeneral`.
 */
export async function loadEncuentroGoers(
  db: DbOrTx,
  ctx: TenantContext,
  encuentroId: number,
): Promise<EncuentroGoerRow[]> {
  const rows = await db
    .select({
      userId: schema.users.id,
      firstName: schema.users.firstName,
      lastInitial: sql<string | null>`LEFT(${schema.users.lastName}, 1)`,
      dateOfBirth: schema.users.dateOfBirth,
      branchCountry: schema.branches.country,
      communityVisible: schema.memberProfiles.communityVisible,
      communityGeneral: schema.memberProfiles.communityGeneral,
      ...consentColumns,
      signedAt: schema.encuentroInscripciones.signedAt,
    })
    .from(schema.encuentroInscripciones)
    .innerJoin(
      schema.users,
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.id, schema.encuentroInscripciones.userId),
      ),
    )
    .innerJoin(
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
        tenantWhere(schema.encuentroInscripciones, ctx),
        eq(schema.encuentroInscripciones.encuentroId, encuentroId),
        inArray(schema.encuentroInscripciones.status, ["asiste"]),
        sql`${schema.users.deletedAt} IS NULL`,
      ),
    )
    .orderBy(
      asc(schema.encuentroInscripciones.signedAt),
      asc(schema.encuentroInscripciones.id),
    );
  return rows.map((row) => ({
    userId: row.userId,
    firstName: row.firstName ?? "",
    lastInitial: row.lastInitial || null,
    dateOfBirth: row.dateOfBirth,
    branchCountry: row.branchCountry,
    communityVisible: row.communityVisible ?? null,
    communityGeneral: row.communityGeneral ?? null,
    consent: row.consent ?? null,
    priorShown: row.priorShown ?? false,
    signedAt: row.signedAt,
  }));
}

/**
 * Aparece en la lista: general Y quiénes van (218), mayor de 18 (D-13) y no
 * oculto por el corte sin respuesta (D-03, D-11). `consentCutoff` lo lee quien
 * llama una sola vez (`getConsentCutoff` o `state.consentInput`).
 */
export function isGoerShown(
  row: EncuentroGoerRow,
  todayLocal: string,
  consentCutoff: string | null,
): boolean {
  return appearsInAttendees({
    general: row.communityGeneral,
    attendees: row.communityVisible,
    dateOfBirth: row.dateOfBirth,
    branchCountry: row.branchCountry ?? "AR",
    todayLocal,
    ...consentFacts(row, consentCutoff),
  });
}

/**
 * La lista de quiénes van con las reglas de visibilidad de quien mira. `total`
 * cuenta a TODOS los anotados (ocultos incluidos); `hiddenCount` se calcula sobre
 * la lista completa, no sobre el recorte de `limit`.
 */
export async function buildEncuentroAttendees(
  fastify: FastifyInstance,
  ctx: TenantContext,
  viewerUserId: number,
  input: {
    encuentroId: number;
    todayLocal: string;
    limit?: number;
    /** Estado de quien mira, si el llamador ya lo leyó (evita repetir la consulta). */
    state?: ViewerCommunityState;
  },
): Promise<EncuentroGoersResult> {
  const db = fastify.db;
  const state =
    input.state ?? (await getViewerCommunityState(db, ctx, viewerUserId));
  const access = listAccess({
    isStaff: state.isStaff,
    hasPlanInEffect: state.hasPlanInEffect,
    viewerVisible: state.visible,
  });
  const viewer = { visible: state.visible, noticeSeen: state.noticeSeen };

  const rows = await loadEncuentroGoers(db, ctx, input.encuentroId);
  const total = rows.length;

  if (!access.canSeeList) {
    return {
      total,
      canSeeList: false,
      reason: access.reason,
      attendees: [],
      hiddenCount: 0,
      viewer,
    };
  }

  // Fase 219.1 (VIS-07, DP-19): un alumno de Argentina y uno de España no se ven
  // entre sí en un encuentro; el número de anotados (`total`) sigue contando a todos.
  const shownAll = rows.filter(
    (row) =>
      (row.branchCountry ?? "AR") === state.branchCountry &&
      isGoerShown(row, input.todayLocal, state.consentInput.consentCutoff),
  );
  // Quien mira va primero si aparece; el resto conserva el orden de inscripción.
  const ordered = [
    ...shownAll.filter((row) => row.userId === viewerUserId),
    ...shownAll.filter((row) => row.userId !== viewerUserId),
  ];
  const shown =
    input.limit === undefined ? ordered : ordered.slice(0, input.limit);
  const shownIds = shown.map((row) => row.userId);

  const [photos, aura] = await Promise.all([
    resolveCommunityPhotos(fastify, ctx, shownIds),
    shownAuraByUsers(db, ctx, shownIds),
  ]);

  const attendees: EncuentroAttendee[] = shown.map((row) => {
    const photo = photos.get(row.userId);
    return {
      firstName: row.firstName,
      lastInitial: row.lastInitial,
      photoUrl: photo?.url ?? null,
      photoId: photo?.photoId ?? null,
      aura: aura.get(row.userId) ?? null,
      isMe: row.userId === viewerUserId,
    };
  });

  return {
    total,
    canSeeList: true,
    reason: "ok",
    attendees,
    hiddenCount: Math.max(0, total - shownAll.length),
    viewer,
  };
}
