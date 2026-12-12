// Module: share — proveedores del aviso a pantalla completa (fase 223, plan 07)
//
// La cola de pop-ups del servidor (`communications/prompt-service.ts`) decide UN
// solo aviso por apertura de la app. Cuando le toca el turno a "hay una pieza
// lista para compartir" (D-09, D-10), este registro dice cuál.
//
// En la 223 el registro arranca VACÍO a propósito: `invite` no se ofrece a
// pantalla completa y las piezas de semana y mes son de otras fases. Las fases
// 225 a 227 registran su proveedor junto con su `registerPieceKind`. Mientras no
// haya ninguno, la cola no hace ninguna consulta extra y ningún alumno ve nada.
//
// Reglas:
// - Una vez por pieza: una pieza con `first_presented_at` puesto no vuelve a salir.
//   Marcarla como presentada es trabajo de la app (evento `presented` del plan 06),
//   en el momento en que el aviso se muestra. Si la cola eligió otro aviso, la pieza
//   no se marca y espera a la próxima apertura.
// - Si coinciden dos piezas, gana la de período más largo (D-09), y a igual período
//   la más reciente. La otra queda para otra apertura.
// - Un menor nunca recibe el aviso (D-20): se corta antes de correr los proveedores.
// - D-13 (fase 227): quien no está en el grupo de prueba (ni el gimnasio abrió compartir a
//   todos) no recibe ninguna pieza. El corte va después del de menores y antes de los
//   proveedores: con el acceso cerrado no hay más consultas. Un error leyendo el acceso se
//   registra y no ofrece nada (nunca abre).
// - Un proveedor que falla se registra y se saltea: nunca tumba la cola de pop-ups.

import { and, eq, isNotNull } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { isShareEnabledFor, readShareAccess } from "./access";
import { resolveShareViewer } from "./service";
import { PIECE_PERIOD_RANK, type PieceKind, type SplashPiece } from "./types";

type DbInstance = MySql2Database<typeof schema>;

/** Devuelve la pieza lista del alumno para ese tipo, o null si no tiene. */
export type SplashProvider = (
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
) => Promise<SplashPiece | null>;

const providers = new Map<PieceKind, SplashProvider>();

/**
 * Registra el proveedor de un tipo de pieza. Lanza si ya estaba. Devuelve la
 * función que lo quita (para los tests y para las fases 225 a 227).
 */
export function registerSplashProvider(
  kind: PieceKind,
  provider: SplashProvider,
): () => void {
  if (providers.has(kind)) {
    throw new Error(`Proveedor de aviso ya registrado: ${kind}`);
  }
  providers.set(kind, provider);
  return () => {
    if (providers.get(kind) === provider) providers.delete(kind);
  };
}

/** Hay al menos un proveedor registrado (si no, la cola ni consulta). */
export function hasSplashProviders(): boolean {
  return providers.size > 0;
}

function pieceKey(piece: { kind: string; ref: number }): string {
  return `${piece.kind}:${piece.ref}`;
}

/**
 * Elige la pieza a ofrecer: descarta las ya presentadas (claves `kind:ref`),
 * gana el período más largo y, a igual período, el `ref` más alto (la más reciente).
 */
export function pickSplashCandidate(
  pieces: SplashPiece[],
  presented: ReadonlySet<string>,
): SplashPiece | null {
  const pending = pieces.filter((p) => !presented.has(pieceKey(p)));
  if (pending.length === 0) return null;
  pending.sort(
    (a, b) =>
      PIECE_PERIOD_RANK[b.kind] - PIECE_PERIOD_RANK[a.kind] || b.ref - a.ref,
  );
  return pending[0];
}

/**
 * La pieza que le toca al alumno, o null. Sin proveedores no consulta la base.
 */
export async function resolveSplashPiece(
  db: DbInstance,
  log: FastifyBaseLogger,
  ctx: TenantContext,
  userId: number,
): Promise<SplashPiece | null> {
  if (!hasSplashProviders()) return null;

  const viewer = await resolveShareViewer(db, ctx, userId);
  if (viewer === null || viewer.minor) return null;

  try {
    const access = await readShareAccess(db, ctx);
    if (!isShareEnabledFor(access, userId)) return null;
  } catch (err: unknown) {
    log.warn(
      { err: err instanceof Error ? err.message : String(err), userId },
      "No se pudo leer el acceso a compartir: no se ofrece ninguna pieza",
    );
    return null;
  }

  const pieces: SplashPiece[] = [];
  for (const [kind, provider] of [...providers]) {
    try {
      const piece = await provider(db, ctx, userId);
      if (piece !== null) pieces.push(piece);
    } catch (err: unknown) {
      log.warn(
        { err: err instanceof Error ? err.message : String(err), kind, userId },
        "Proveedor de aviso de pieza falló: se saltea",
      );
    }
  }
  if (pieces.length === 0) return null;

  const rows = await db
    .select({
      pieceKind: schema.sharePieces.pieceKind,
      pieceRef: schema.sharePieces.pieceRef,
    })
    .from(schema.sharePieces)
    .where(
      and(
        tenantWhere(schema.sharePieces, ctx),
        eq(schema.sharePieces.userId, userId),
        isNotNull(schema.sharePieces.firstPresentedAt),
      ),
    );
  const presented = new Set(
    rows.map((r) => pieceKey({ kind: r.pieceKind, ref: r.pieceRef })),
  );

  return pickSplashCandidate(pieces, presented);
}
