// Module: share — cuenta de Instagram de cada sede (fase 223, plan 04, D-16)
//
// La imagen de invitación que comparte el alumno dice "envialo a @cuenta" con la
// cuenta de SU sede. La cuenta vive en `branches.instagram_handle` (migración
// 0384), la carga el dueño o un admin desde el admin y se guarda SIN arroba. Acá
// no hay ninguna cuenta ni cantidad de sedes escrita: todo sale de la base.
//
// Una sola regla de validación (`normalizeInstagramHandle`) para todo lo que
// escribe la columna. Una sede de otro gimnasio es indistinguible de una que no
// existe: 404 en ambos casos (T-223-16).

import { and, eq } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { BadRequestError, NotFoundError } from "../shared/errors";
import { tenantWhere, type TenantContext } from "../shared/tenant";

type DbInstance = MySql2Database<typeof schema>;

const { branches } = schema;

export const INSTAGRAM_HANDLE_MAX = 30;
/** Como string para reusarlo en el JSON-schema. */
export const INSTAGRAM_HANDLE_PATTERN = "^[A-Za-z0-9._]{1,30}$";
const HANDLE_RE = new RegExp(INSTAGRAM_HANDLE_PATTERN);

export interface BranchInstagramRow {
  branchId: number;
  name: string;
  address: string | null;
  isVirtual: boolean;
  instagramHandle: string | null;
}

/**
 * Recorta y saca UNA arroba inicial. Vacío o solo espacios devuelve null (borra
 * la cuenta). Lo que no cumple el patrón lanza `BadRequestError`.
 */
export function normalizeInstagramHandle(
  raw: string | null | undefined,
): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const handle = trimmed.startsWith("@") ? trimmed.slice(1) : trimmed;
  if (!HANDLE_RE.test(handle)) {
    throw new BadRequestError(
      `La cuenta de Instagram solo admite letras, números, punto y guion bajo, hasta ${INSTAGRAM_HANDLE_MAX} caracteres`,
    );
  }
  return handle;
}

const rowColumns = {
  branchId: branches.id,
  name: branches.name,
  address: branches.address,
  isVirtual: branches.isVirtual,
  instagramHandle: branches.instagramHandle,
};

/** Sedes activas del gimnasio con su cuenta, ordenadas por nombre. */
export async function listBranchInstagram(
  db: DbInstance,
  ctx: TenantContext,
): Promise<BranchInstagramRow[]> {
  return db
    .select(rowColumns)
    .from(branches)
    .where(and(tenantWhere(branches, ctx), eq(branches.isActive, true)))
    .orderBy(branches.name);
}

/** Guarda (o borra, con null o vacío) la cuenta de una sede del gimnasio. */
export async function setBranchInstagram(
  db: DbInstance,
  ctx: TenantContext,
  branchId: number,
  raw: string | null,
): Promise<BranchInstagramRow> {
  const handle = normalizeInstagramHandle(raw);
  const [existing] = await db
    .select({ id: branches.id })
    .from(branches)
    .where(and(tenantWhere(branches, ctx), eq(branches.id, branchId)))
    .limit(1);
  if (!existing) throw new NotFoundError("Sede no encontrada");

  await db
    .update(branches)
    .set({ instagramHandle: handle })
    .where(and(tenantWhere(branches, ctx), eq(branches.id, branchId)));

  const [row] = await db
    .select(rowColumns)
    .from(branches)
    .where(and(tenantWhere(branches, ctx), eq(branches.id, branchId)))
    .limit(1);
  if (!row) throw new NotFoundError("Sede no encontrada");
  return row;
}

/**
 * Cuenta que nombran la imagen compartida y la franja «Etiquetá o mencioná» de la
 * pantalla de compartir: null si no hay sede o si no tiene cuenta cargada. La
 * sede virtual también la nombra (Franco, 2026-12-15: el alumno online etiqueta
 * la cuenta de su país, mig 0391).
 */
export async function getBranchInstagramHandle(
  db: DbInstance,
  ctx: TenantContext,
  branchId: number | null,
): Promise<string | null> {
  if (branchId === null) return null;
  const [row] = await db
    .select({ instagramHandle: branches.instagramHandle })
    .from(branches)
    .where(and(tenantWhere(branches, ctx), eq(branches.id, branchId)))
    .limit(1);
  return row?.instagramHandle ?? null;
}
