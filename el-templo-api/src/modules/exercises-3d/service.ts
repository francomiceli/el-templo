// Módulo: exercises-3d — revisión de los ejercicios con cuerpo 3D.
import { and, desc, eq, type SQL } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";

export type Verdict = "pass" | "fail";

export interface Review {
  id: number;
  exerciseKey: string;
  revision: number;
  verdict: Verdict;
  comment: string | null;
  reviewerUserId: number;
  reviewerName: string;
  updatedAt: string;
}

export interface SaveReviewInput {
  exerciseKey: string;
  revision: number;
  verdict: Verdict;
  comment?: string | null;
}

export class Exercise3dReviewService {
  constructor(
    private readonly db: MySql2Database<typeof schema>,
    private readonly log: FastifyBaseLogger,
  ) {}

  /** Todas las revisiones del gimnasio, la más reciente primero. */
  async listReviews(ctx: TenantContext): Promise<Review[]> {
    return this.selectReviews(ctx);
  }

  /**
   * Guarda MI veredicto sobre una revisión de un ejercicio. Upsert sobre
   * `uq_exercise_3d_reviews_tenant_key_rev_reviewer`: volver a marcar pisa la
   * misma fila, nunca duplica.
   */
  async saveReview(
    ctx: TenantContext,
    reviewerUserId: number,
    input: SaveReviewInput,
  ): Promise<Review> {
    const exerciseKey = input.exerciseKey.trim();
    const comment = input.comment?.trim() || null;
    const now = new Date();

    await this.db
      .insert(schema.exercise3dReviews)
      .values(
        tenantValues(ctx, {
          exerciseKey,
          revision: input.revision,
          reviewerUserId,
          verdict: input.verdict,
          comment,
          createdAt: now,
          updatedAt: now,
        }),
      )
      .onDuplicateKeyUpdate({
        // `updatedAt` explícito: re-marcar igual también cuenta como revisado.
        set: { verdict: input.verdict, comment, updatedAt: now },
      });

    const [review] = await this.selectReviews(
      ctx,
      and(
        eq(schema.exercise3dReviews.exerciseKey, exerciseKey),
        eq(schema.exercise3dReviews.revision, input.revision),
        eq(schema.exercise3dReviews.reviewerUserId, reviewerUserId),
      ),
    );
    if (!review) {
      throw new Error("La revisión recién guardada no se pudo releer");
    }

    this.log.info(
      {
        reviewId: review.id,
        exerciseKey,
        revision: input.revision,
        verdict: input.verdict,
        reviewerUserId,
      },
      "Revisión de ejercicio 3D guardada",
    );
    return review;
  }

  private async selectReviews(
    ctx: TenantContext,
    filter?: SQL,
  ): Promise<Review[]> {
    const rows = await this.db
      .select({
        id: schema.exercise3dReviews.id,
        exerciseKey: schema.exercise3dReviews.exerciseKey,
        revision: schema.exercise3dReviews.revision,
        verdict: schema.exercise3dReviews.verdict,
        comment: schema.exercise3dReviews.comment,
        reviewerUserId: schema.exercise3dReviews.reviewerUserId,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        updatedAt: schema.exercise3dReviews.updatedAt,
      })
      .from(schema.exercise3dReviews)
      .innerJoin(
        schema.users,
        and(
          eq(schema.users.id, schema.exercise3dReviews.reviewerUserId),
          tenantWhere(schema.users, ctx),
        ),
      )
      .where(and(tenantWhere(schema.exercise3dReviews, ctx), filter))
      .orderBy(
        desc(schema.exercise3dReviews.updatedAt),
        desc(schema.exercise3dReviews.id),
      );

    return rows.map(({ firstName, lastName, updatedAt, ...row }) => ({
      ...row,
      reviewerName: `${firstName ?? ""} ${lastName ?? ""}`.trim(),
      updatedAt: updatedAt.toISOString(),
    }));
  }
}
