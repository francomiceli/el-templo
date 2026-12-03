// Module: encuentros — borradores del asistente de alta (migración 0374)
//
// El admin guarda el asistente a medias en el servidor y lo publica después. Lo
// ve cualquier admin del gimnasio (no hay dueño: `created_by`/`updated_by` solo
// sirven para mostrar quién lo tocó por última vez).
//
// - `form` es un objeto opaco que arma y lee el admin: el servidor no lo valida
//   campo por campo (el alta real valida al publicar), solo le pone un tope de
//   tamaño. `title` es una copia de `form.title` (recortada) para listar.
// - Un borrador ajeno (de otro gimnasio) o inexistente responde 404 (nunca 403).
// - Publicar desde un borrador lo borra en la transacción del alta
//   (`EncuentrosAdminService.createGroup`, campo `draftId`), no acá.
// - Toda consulta pasa por `tenantWhere`/`tenantValues` con el `ctx` de la ruta.

import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import * as schema from "../../db/schema";
import { BadRequestError, NotFoundError } from "../shared/errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { DRAFT_FORM_MAX_CHARS, DRAFT_TITLE_MAX } from "./rules";
import type { DraftDetail, DraftListItem } from "./schemas";

const NOT_FOUND_MESSAGE = "No encontramos ese borrador.";

/** Nombre para listar: el título del form recortado, o `null` si no hay. */
export function draftTitleOf(form: Record<string, unknown>): string | null {
  const raw = form.title;
  if (typeof raw !== "string") return null;
  const title = raw.trim().slice(0, DRAFT_TITLE_MAX).trim();
  return title === "" ? null : title;
}

/** Rechaza (400) un form que pasa el tope de tamaño. */
function assertFormSize(form: Record<string, unknown>): void {
  if (JSON.stringify(form).length > DRAFT_FORM_MAX_CHARS) {
    throw new BadRequestError("El borrador es demasiado grande.");
  }
}

export class EncuentroDraftsService {
  constructor(private readonly fastify: FastifyInstance) {}

  private get db() {
    return this.fastify.db;
  }

  /** Del más recién guardado al más viejo. */
  async list(ctx: TenantContext): Promise<DraftListItem[]> {
    const rows = await this.db
      .select({
        id: schema.encuentroBorradores.id,
        title: schema.encuentroBorradores.title,
        updatedAt: schema.encuentroBorradores.updatedAt,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
      })
      .from(schema.encuentroBorradores)
      .leftJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.encuentroBorradores.updatedBy),
        ),
      )
      .where(tenantWhere(schema.encuentroBorradores, ctx))
      .orderBy(
        desc(schema.encuentroBorradores.updatedAt),
        desc(schema.encuentroBorradores.id),
      );
    return rows.map((r) => {
      const name = [r.firstName, r.lastName]
        .filter((part): part is string => !!part && part.trim() !== "")
        .join(" ");
      return {
        id: r.id,
        title: r.title,
        updatedAt: r.updatedAt.toISOString(),
        updatedByName: name === "" ? null : name,
      };
    });
  }

  async get(ctx: TenantContext, id: number): Promise<DraftDetail> {
    const [row] = await this.db
      .select()
      .from(schema.encuentroBorradores)
      .where(
        and(
          tenantWhere(schema.encuentroBorradores, ctx),
          eq(schema.encuentroBorradores.id, id),
        ),
      )
      .limit(1);
    if (!row) throw new NotFoundError(NOT_FOUND_MESSAGE);
    return {
      id: row.id,
      title: row.title,
      form: row.form,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async create(
    ctx: TenantContext,
    userId: number,
    form: Record<string, unknown>,
  ): Promise<{ id: number }> {
    assertFormSize(form);
    const [result] = await this.db.insert(schema.encuentroBorradores).values(
      tenantValues(ctx, {
        title: draftTitleOf(form),
        form,
        createdBy: userId,
        updatedBy: userId,
      }),
    );
    return { id: result.insertId };
  }

  async update(
    ctx: TenantContext,
    userId: number,
    id: number,
    form: Record<string, unknown>,
  ): Promise<{ id: number }> {
    assertFormSize(form);
    // Se lee primero: un id ajeno o inexistente es 404, y el UPDATE de abajo no
    // depende de cuántas filas "cambió" MySQL.
    const [existing] = await this.db
      .select({ id: schema.encuentroBorradores.id })
      .from(schema.encuentroBorradores)
      .where(
        and(
          tenantWhere(schema.encuentroBorradores, ctx),
          eq(schema.encuentroBorradores.id, id),
        ),
      )
      .limit(1);
    if (!existing) throw new NotFoundError(NOT_FOUND_MESSAGE);
    await this.db
      .update(schema.encuentroBorradores)
      .set({
        title: draftTitleOf(form),
        form,
        updatedBy: userId,
        // Siempre se mueve, aunque el form sea idéntico: sube al principio de la lista.
        updatedAt: new Date(),
      })
      .where(
        and(
          tenantWhere(schema.encuentroBorradores, ctx),
          eq(schema.encuentroBorradores.id, id),
        ),
      );
    return { id };
  }

  async remove(ctx: TenantContext, id: number): Promise<void> {
    const [result] = await this.db
      .delete(schema.encuentroBorradores)
      .where(
        and(
          tenantWhere(schema.encuentroBorradores, ctx),
          eq(schema.encuentroBorradores.id, id),
        ),
      );
    if (result.affectedRows !== 1) throw new NotFoundError(NOT_FOUND_MESSAGE);
  }
}
