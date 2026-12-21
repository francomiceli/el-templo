// Module: share — contexto y eventos de la función de compartir (fase 223, plan 06)
//
// Dos operaciones del alumno:
// - `getShareContext`: todo lo que la app necesita para armar una pieza (si puede
//   compartir, código, link, cuenta de Instagram de su sede, sesiones gratis por
//   invitación, Aura que suma). El servidor decide todo, la app solo dibuja.
// - `recordShareEvent`: se le presentó la pieza, la abrió, tocó Compartir, a qué
//   app fue. Un movimiento de Aura por pieza, una sola vez.
//
// Reglas:
// - D-20/D-21: solo comparten los adultos. Un menor de 18 (con la fecha local de su
//   sede) no tiene piezas ni Aura; sin fecha de nacimiento cuenta como adulto. La
//   visibilidad de la comunidad NO interviene: un adulto oculto comparte igual.
// - D-22/D-31: el Aura se acredita al tocar Compartir y se acepta que alguien toque
//   y cancele. Una vez por (alumno, tipo, ref), aunque llegue dos veces o a la vez:
//   la fila de `share_pieces` se bloquea con `FOR UPDATE` dentro de la transacción
//   y el crédito nace en esa misma transacción. La segunda red es el UNIQUE del
//   libro de Aura (`unique_user_source_ref`) sobre el id de la fila.
// - T-223-21: antes de escribir NADA se valida el par (tipo, ref) con el registro de
//   tipos (`piece-kinds.ts`). Tipo sin validador o ref que no es del alumno: 400.
// - D-30: el canal (`target`) se registra si llega y nunca es requisito.
// - El monto lo decide el servidor (`pieceAuraAmount`); el cliente no manda ninguno.
//
// - D-13/D-14 (fase 227): grupo de prueba. Mientras dura, solo comparte quien está en la
//   lista de prueba o el gimnasio abrió compartir a todos (`share/access.ts`); la
//   invitación (la pieza `invite` y el pedido sin pieza) pasa SIEMPRE.
//
// Privacidad: el alumno sale SIEMPRE del token. Todas las consultas llevan
// `tenantWhere`.

import { and, eq, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { AuraService } from "../aura/service";
import { getInvitationAccessesPerCountry } from "../referrals/invitation-settings";
import { ReferralService } from "../referrals/service";
import { isMinor } from "../scheduling/community-visibility";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";
import { BadRequestError, ForbiddenError } from "../shared/errors";
import { isModuleEnabled } from "../shared/module-flags";
import { isDuplicateKeyError } from "../shared/sql-errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import {
  isShareEnabledFor,
  isTestGroupExempt,
  readShareAccess,
} from "./access";
import { getBranchInstagramHandle } from "./instagram";
import { getPieceKind, pieceAuraAmount } from "./piece-kinds";
import { SHARE_REFERENCE } from "./rules";
import { buildPieceShareUrl } from "./share-url";

type DbInstance = MySql2Database<typeof schema>;

const { sharePieces, users, branches } = schema;

/** Los cuatro eventos que registra la app. */
export const SHARE_EVENTS = [
  "presented",
  "opened",
  "shared",
  "shared_result",
] as const;

export type ShareEventName = (typeof SHARE_EVENTS)[number];

/**
 * Con qué salió la pieza: un fondo de El Templo, una foto propia o un video
 * propio. Es solo una etiqueta para los informes: la foto y el video nunca
 * llegan al servidor.
 */
export const SHARE_MEDIA = ["none", "photo", "video"] as const;

export type ShareMedia = (typeof SHARE_MEDIA)[number];

/** Quién pide: sale siempre del token. */
export interface ShareRequester {
  userId: number;
  role: string;
}

/** Lo que el servidor sabe del alumno para decidir si puede compartir. */
export interface ShareViewer {
  minor: boolean;
  branchId: number | null;
  country: string | null;
}

export interface ShareContext {
  eligible: boolean;
  code: string | null;
  shareUrl: string | null;
  instagramHandle: string | null;
  accessesPerInvitation: number | null;
  auraOffer: number | null;
}

const NOT_ELIGIBLE: ShareContext = {
  eligible: false,
  code: null,
  shareUrl: null,
  instagramHandle: null,
  accessesPerInvitation: null,
  auraOffer: null,
};

const PIECE_NOT_FOUND = "Esa pieza no existe";
const TARGET_MAX = 100;
/** Largo máximo del fondo que se guarda (columna `last_background`). */
const BACKGROUND_MAX = 20;

/**
 * Una lectura de `users` con su sede: edad calculada con la fecha local de la
 * sede, sede y país. `null` si el alumno no existe en este gimnasio.
 */
export async function resolveShareViewer(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
): Promise<ShareViewer | null> {
  const [row] = await db
    .select({
      dateOfBirth: users.dateOfBirth,
      branchId: users.branchId,
      timezone: branches.timezone,
      country: branches.country,
    })
    .from(users)
    .leftJoin(
      branches,
      and(eq(branches.id, users.branchId), tenantWhere(branches, ctx)),
    )
    .where(and(tenantWhere(users, ctx), eq(users.id, userId)))
    .limit(1);
  if (!row) return null;
  const today = todayInTz(row.timezone ?? DEFAULT_TENANT_TIMEZONE);
  return {
    minor: isMinor(row.dateOfBirth, today),
    branchId: row.branchId,
    country: row.country,
  };
}

/** El alumno puede compartir: rol `member`, adulto. Si no, `null`. */
export async function resolveEligibleViewer(
  db: DbInstance,
  ctx: TenantContext,
  requester: ShareRequester,
): Promise<ShareViewer | null> {
  if (requester.role !== "member") return null;
  const viewer = await resolveShareViewer(db, ctx, requester.userId);
  if (viewer === null || viewer.minor) return null;
  return viewer;
}

/**
 * El alumno puede compartir ESTA pieza: es alumno adulto (`resolveEligibleViewer`) y,
 * mientras dura la prueba, está en el grupo de prueba o el gimnasio abrió compartir a todos.
 *
 * D-13: cerrado por defecto, sin filas en `tenant_settings` nadie comparte.
 * D-14: la invitación es para todos: `pieceKind` `null` (pedido sin pieza) o `invite` pasan
 * sin leer el acceso.
 * Un error de la base al leer el acceso se propaga (la ruta responde 500): nunca abre.
 * Si es menor o no es alumno, el menor corta primero (223 D-20): la lista de prueba no lo salva.
 */
export async function resolveSharingViewer(
  db: DbInstance,
  ctx: TenantContext,
  requester: ShareRequester,
  pieceKind: string | null,
): Promise<ShareViewer | null> {
  const viewer = await resolveEligibleViewer(db, ctx, requester);
  if (viewer === null) return null;
  if (isTestGroupExempt(pieceKind)) return viewer;
  const access = await readShareAccess(db, ctx);
  return isShareEnabledFor(access, requester.userId) ? viewer : null;
}

/** La definición del tipo, con el ref ya comprobado como real y del alumno. */
async function assertValidPiece(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  piece: { kind: string; ref: number },
) {
  const def = getPieceKind(piece.kind);
  if (def === null) throw new BadRequestError(PIECE_NOT_FOUND);
  const valid = await def.validateRef(db, ctx, userId, piece.ref);
  if (!valid) throw new BadRequestError(PIECE_NOT_FOUND);
  return def;
}

/**
 * Lo que la app necesita para armar una pieza. Quien no es alumno o es menor
 * recibe `eligible: false` sin ningún dato y sin que se genere un código.
 *
 * @throws BadRequestError si la pieza no existe (tipo sin validador o ref ajeno).
 */
export async function getShareContext(
  db: DbInstance,
  log: FastifyBaseLogger,
  ctx: TenantContext,
  requester: ShareRequester,
  piece: { kind: string; ref: number } | null,
): Promise<ShareContext> {
  const viewer = await resolveSharingViewer(
    db,
    ctx,
    requester,
    piece?.kind ?? null,
  );
  if (viewer === null) return { ...NOT_ELIGIBLE };

  const def =
    piece === null
      ? null
      : await assertValidPiece(db, ctx, requester.userId, piece);

  const code = await new ReferralService(db, log).generateReferralCode(
    ctx,
    requester.userId,
  );
  const shareUrl = buildPieceShareUrl(
    code,
    piece === null || def === null ? null : { kind: def.kind, ref: piece.ref },
  );
  const instagramHandle = await getBranchInstagramHandle(
    db,
    ctx,
    viewer.branchId,
  );

  let accessesPerInvitation: number | null = null;
  if (viewer.country === "AR" || viewer.country === "ES") {
    const perCountry = await getInvitationAccessesPerCountry(db, ctx);
    accessesPerInvitation = perCountry[viewer.country];
  }

  let auraOffer: number | null = null;
  if (piece !== null && def !== null) {
    const amount =
      def.awardsAura?.(piece.ref) === false ? null : pieceAuraAmount(def.kind);
    if (
      amount !== null &&
      (await isModuleEnabled(ctx.tenantId, "templo-gamification", db))
    ) {
      const [row] = await db
        .select({ firstSharedAt: sharePieces.firstSharedAt })
        .from(sharePieces)
        .where(
          and(
            tenantWhere(sharePieces, ctx),
            eq(sharePieces.userId, requester.userId),
            eq(sharePieces.pieceKind, def.kind),
            eq(sharePieces.pieceRef, piece.ref),
          ),
        )
        .limit(1);
      if (!row || row.firstSharedAt === null) auraOffer = amount;
    }
  }

  return {
    eligible: true,
    code,
    shareUrl,
    instagramHandle,
    accessesPerInvitation,
    auraOffer,
  };
}

/**
 * Registra un evento de la pieza. Devuelve el Aura acreditada en ESTA llamada
 * (0 si no corresponde o ya estaba acreditada).
 *
 * Orden de las guardas, antes de escribir nada: rol o menor (403) y pieza real
 * y del alumno (400).
 *
 * @throws ForbiddenError si no es un alumno adulto; BadRequestError si la pieza
 *   no existe.
 */
export async function recordShareEvent(
  db: DbInstance,
  log: FastifyBaseLogger,
  ctx: TenantContext,
  requester: ShareRequester,
  input: {
    kind: string;
    ref: number;
    event: ShareEventName;
    target?: string | null;
    /** Solo se guarda con `shared`. Sin `media` no se toca lo que había. */
    media?: ShareMedia | null;
    background?: string | null;
  },
): Promise<{ auraAwarded: number }> {
  const viewer = await resolveSharingViewer(db, ctx, requester, input.kind);
  if (viewer === null) throw new ForbiddenError("No disponible");
  const def = await assertValidPiece(db, ctx, requester.userId, input);

  const { userId } = requester;
  const pieceKey = { userId, pieceKind: def.kind, pieceRef: input.ref };
  const target =
    input.target === undefined || input.target === null
      ? null
      : input.target.slice(0, TARGET_MAX);
  // El fondo solo tiene sentido sin foto ni video: con ellos se guarda NULL,
  // así un compartido con foto no deja pegado el fondo de uno anterior.
  const look =
    input.media === undefined || input.media === null
      ? null
      : {
          lastMedia: input.media,
          lastBackground:
            input.media === "none" && input.background
              ? input.background.slice(0, BACKGROUND_MAX)
              : null,
        };

  const pieceWhere = and(
    tenantWhere(sharePieces, ctx),
    eq(sharePieces.userId, userId),
    eq(sharePieces.pieceKind, def.kind),
    eq(sharePieces.pieceRef, input.ref),
  );

  if (input.event === "presented") {
    await db
      .insert(sharePieces)
      .values(
        tenantValues(ctx, {
          ...pieceKey,
          firstPresentedAt: sql`CURRENT_TIMESTAMP`,
        }),
      )
      .onDuplicateKeyUpdate({
        set: {
          firstPresentedAt: sql`COALESCE(${sharePieces.firstPresentedAt}, CURRENT_TIMESTAMP)`,
        },
      });
    return { auraAwarded: 0 };
  }

  if (input.event === "opened") {
    await db
      .insert(sharePieces)
      .values(
        tenantValues(ctx, {
          ...pieceKey,
          firstOpenedAt: sql`CURRENT_TIMESTAMP`,
          lastOpenedAt: sql`CURRENT_TIMESTAMP`,
        }),
      )
      .onDuplicateKeyUpdate({
        set: {
          firstOpenedAt: sql`COALESCE(${sharePieces.firstOpenedAt}, CURRENT_TIMESTAMP)`,
          lastOpenedAt: sql`CURRENT_TIMESTAMP`,
        },
      });
    return { auraAwarded: 0 };
  }

  if (input.event === "shared_result") {
    if (target !== null) {
      await db
        .update(sharePieces)
        .set({ lastTarget: target })
        .where(pieceWhere);
    }
    return { auraAwarded: 0 };
  }

  // shared: la fila se asegura ANTES de abrir la transacción, en su propio
  // autocommit (mismo motivo que El comienzo: dos pedidos a la vez con el INSERT
  // adentro se cruzaban por los candados de la clave nueva y MySQL abortaba uno
  // con deadlock). Adentro la fila ya existe y el único candado es el FOR UPDATE.
  await db
    .insert(sharePieces)
    .values(tenantValues(ctx, pieceKey))
    .onDuplicateKeyUpdate({ set: { userId } });

  const amount =
    def.awardsAura?.(input.ref) === false ? null : pieceAuraAmount(def.kind);
  const gamification =
    amount !== null &&
    (await isModuleEnabled(ctx.tenantId, "templo-gamification", db));

  let auraAwarded = 0;
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({
        id: sharePieces.id,
        firstSharedAt: sharePieces.firstSharedAt,
      })
      .from(sharePieces)
      .where(pieceWhere)
      .limit(1)
      .for("update");
    if (!row) {
      throw new Error("No se pudo asegurar la fila de share_pieces");
    }
    const first = row.firstSharedAt === null;

    await tx
      .update(sharePieces)
      .set({
        ...(first ? { firstSharedAt: sql`CURRENT_TIMESTAMP` } : {}),
        lastSharedAt: sql`CURRENT_TIMESTAMP`,
        shareCount: sql`${sharePieces.shareCount} + 1`,
        ...(target !== null ? { lastTarget: target } : {}),
        ...(look ?? {}),
      })
      .where(pieceWhere);

    if (first && amount !== null && gamification) {
      try {
        await new AuraService(db).awardInTransaction(tx, ctx, {
          userId,
          sourceType: "manual_adjustment",
          referenceType: SHARE_REFERENCE,
          referenceId: row.id,
          amount,
          description: def.ledgerDescription,
        });
        auraAwarded = amount;
      } catch (err: unknown) {
        const { isDuplicate } = isDuplicateKeyError(err);
        if (!isDuplicate) throw err;
        log.info(
          { userId, pieceKind: def.kind, pieceRef: input.ref },
          "El Aura de esta pieza ya estaba en el libro: no se acredita de nuevo",
        );
      }
    }
  });

  return { auraAwarded };
}
