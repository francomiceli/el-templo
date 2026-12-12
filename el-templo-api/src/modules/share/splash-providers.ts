// Module: share — proveedores del aviso a pantalla completa (fase 223, plan 07; fase 227, plan 07)
//
// La cola de pop-ups del servidor (`communications/prompt-service.ts`) decide UN
// solo pop-up por apertura de la app. Cuando le toca el turno a "hay piezas
// listas para compartir" (D-09, D-10), este registro dice cuáles.
//
// En la 223 el registro arranca VACÍO a propósito: `invite` no se ofrece a
// pantalla completa. Las fases 225 a 227 registran su proveedor junto con su
// `registerPieceKind`. Mientras no haya ninguno, la cola no hace ninguna consulta
// extra y ningún alumno ve nada.
//
// Reglas:
// - Una vez por pieza: una pieza con `first_presented_at` puesto no vuelve a salir.
//   Marcarla como presentada es trabajo de la app (evento `presented` del plan 06),
//   en el momento en que el aviso se muestra. Si la cola eligió otro pop-up, la pieza
//   no se marca y espera a la próxima apertura.
// - Fase 227 (D-05, D-06): la cola entrega la TANDA de avisos pendientes, no uno solo. Cada
//   proveedor puede aportar una pieza o varias; `orderSplashBatch` (`splash-order.ts`) descarta las
//   presentadas, deja el año solo (A3) y ordena hazañas, mes y semana, sin tope.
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
import { orderSplashBatch, splashPieceKey } from "./splash-order";
import type { PieceKind, SplashPiece } from "./types";

type DbInstance = MySql2Database<typeof schema>;

/** Devuelve las piezas listas del alumno para ese tipo (una, varias), o null si no tiene. */
export type SplashProvider = (
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
) => Promise<SplashPiece | SplashPiece[] | null>;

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

/**
 * SOLO PARA TESTS. Pone `provider` en lugar del que hubiera para `kind` (los reales se registran al
 * cargar la app y `registerSplashProvider` lanza si ya hay uno). Devuelve la función que deja todo
 * como estaba: el proveedor de antes, o ninguno si no había.
 */
export function replaceSplashProviderForTests(
  kind: PieceKind,
  provider: SplashProvider,
): () => void {
  const previous = providers.get(kind);
  providers.set(kind, provider);
  return () => {
    if (previous === undefined) providers.delete(kind);
    else providers.set(kind, previous);
  };
}

/**
 * La tanda de avisos del alumno, ordenada (hazañas, mes, semana; el año solo), o `[]`. Sin
 * proveedores no consulta la base.
 */
export async function resolveSplashPieces(
  db: DbInstance,
  log: FastifyBaseLogger,
  ctx: TenantContext,
  userId: number,
): Promise<SplashPiece[]> {
  if (!hasSplashProviders()) return [];

  const viewer = await resolveShareViewer(db, ctx, userId);
  if (viewer === null || viewer.minor) return [];

  try {
    const access = await readShareAccess(db, ctx);
    if (!isShareEnabledFor(access, userId)) return [];
  } catch (err: unknown) {
    log.warn(
      { err: err instanceof Error ? err.message : String(err), userId },
      "No se pudo leer el acceso a compartir: no se ofrece ninguna pieza",
    );
    return [];
  }

  const pieces: SplashPiece[] = [];
  for (const [kind, provider] of [...providers]) {
    try {
      const offered = await provider(db, ctx, userId);
      if (offered === null) continue;
      if (Array.isArray(offered)) pieces.push(...offered);
      else pieces.push(offered);
    } catch (err: unknown) {
      log.warn(
        { err: err instanceof Error ? err.message : String(err), kind, userId },
        "Proveedor de aviso de pieza falló: se saltea",
      );
    }
  }
  if (pieces.length === 0) return [];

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
    rows.map((r) => splashPieceKey({ kind: r.pieceKind, ref: r.pieceRef })),
  );

  return orderSplashBatch(pieces, presented);
}
