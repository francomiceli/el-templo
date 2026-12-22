// Module: encuentros — inscripción del alumno (fase 219, plan 05)
//
// "Asisto", lista de espera y baja de un encuentro, con el Aura en la MISMA
// transacción que la inscripción.
//
// Decisiones que implementa:
// - D-06: sin cupo nadie queda afuera (no hay lista de espera).
// - D-09: anotarse no crea reservas ni toca la suscripción.
// - D-10 / DP-15: con "solo activos", quien no tiene `users.status = 'activo'`
//   recibe 403 `ENCUENTRO_NO_HABILITADO`.
// - D-13 / DP-13 / DP-14: con cupo lleno "Asisto" rechaza (409); la lista de
//   espera es un pedido explícito; con lugar entra directo. Al darse de baja un
//   anotado entra el primero de la lista (con su Aura) y se le avisa.
// - D-14: una sola inscripción viva por cuenta (UNIQUE de la 0364). Repetir
//   "Asisto" devuelve el mismo estado, sin otra fila ni otra Aura.
// - D-16 / D-17 / DP-10: el Aura sale del grupo y se acredita una sola vez por
//   inscripción; la baja resta EXACTAMENTE lo acreditado a esa inscripción
//   (neto máximo +n por encuentro). Sin fila de alta no se escribe nada.
// - DP-11: con Aura 0 o el módulo de Aura apagado no se escribe nada.
// - DP-20: la fecha se bloquea con `SELECT ... FOR UPDATE`: dos pedidos
//   simultáneos con un solo lugar dejan uno anotado y el otro con LLENO. El
//   bloqueo es la PRIMERA lectura de la transacción (la primera lectura común
//   fija la foto REPEATABLE READ y los conteos no verían al otro pedido).
// - Hallazgo 2: nunca `spend`; la reversa es un movimiento negativo.
// - T-219-22: el aviso de "¡Conseguiste lugar!" sale después del commit.
// - 221 D-22: cualquiera se anota a un encuentro de su país, sea de la sede que
//   sea; a uno de otro país no (404). El control corre después de "ya está
//   anotado" (quien tiene inscripción viva recibe su estado).
// - Fase 230 (T-06): el alta y la baja se anotan como uso de comunidad DESPUÉS
//   del commit y solo si de verdad pasaron. Subir desde la espera no cuenta.

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import * as schema from "../../db/schema";
import type {
  EncuentroGrupoRow,
  EncuentroRow,
} from "../../db/schema/encuentros";
import { AuraService, type AuraTx } from "../aura/service";
import { COMMUNITY_USE } from "../community-usage/events";
import { recordCommunityUse } from "../community-usage/record-use";
import { readAffectedRows } from "../shared/affected-rows";
import { isModuleEnabled } from "../shared/module-flags";
import { isDuplicateKeyError } from "../shared/sql-errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { EncuentroError } from "./errors";
import { notifyPromoted } from "./notices";
import {
  liveCountsByEncuentro,
  loadEncuentroWithGroup,
  loadMemberViewer,
  type MemberViewer,
} from "./queries";
import {
  ENCUENTRO_AURA_REFERENCE,
  canJoin,
  decideAttend,
  hasStarted,
  sameCountry,
  slotsToPromote,
} from "./rules";
import type { AttendResult, LeaveResult } from "./schemas";

export interface PromotedInscripcion {
  inscripcionId: number;
  userId: number;
}

interface LiveInscripcion {
  id: number;
  status: "asiste" | "espera";
  waitlistPosition: number | null;
}

/** Acredita el Aura de una inscripción que quedó "asiste". Devuelve lo acreditado. */
async function awardAsisto(
  tx: AuraTx,
  ctx: TenantContext,
  aura: AuraService,
  input: {
    userId: number;
    inscripcionId: number;
    encuentroId: number;
    amount: number;
    auraOn: boolean;
  },
): Promise<number> {
  if (!input.auraOn || input.amount <= 0) return 0;
  await aura.awardInTransaction(tx, ctx, {
    userId: input.userId,
    sourceType: "encuentro",
    referenceType: ENCUENTRO_AURA_REFERENCE.asisto,
    referenceId: input.inscripcionId,
    amount: input.amount,
    description: "Encuentro #" + input.encuentroId,
  });
  return input.amount;
}

/** Deja las personas en espera numeradas de 1 a n (por puesto y, si empatan, por id). */
async function renumberWaitlist(
  tx: AuraTx,
  ctx: TenantContext,
  encuentroId: number,
): Promise<void> {
  const waiting = await tx
    .select({
      id: schema.encuentroInscripciones.id,
      waitlistPosition: schema.encuentroInscripciones.waitlistPosition,
    })
    .from(schema.encuentroInscripciones)
    .where(
      and(
        tenantWhere(schema.encuentroInscripciones, ctx),
        eq(schema.encuentroInscripciones.encuentroId, encuentroId),
        eq(schema.encuentroInscripciones.status, "espera"),
      ),
    )
    .orderBy(
      asc(schema.encuentroInscripciones.waitlistPosition),
      asc(schema.encuentroInscripciones.id),
    );
  for (let i = 0; i < waiting.length; i++) {
    if (waiting[i].waitlistPosition === i + 1) continue;
    await tx
      .update(schema.encuentroInscripciones)
      .set({ waitlistPosition: i + 1 })
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          eq(schema.encuentroInscripciones.id, waiting[i].id),
        ),
      );
  }
}

/**
 * D-13: pasa de la lista de espera a "asiste" a quienes entran por el lugar
 * liberado, en orden de puesto. Cada uno recibe su Aura en la misma transacción.
 * El llamador ya tiene la fecha bloqueada y avisa DESPUÉS del commit (plan 07
 * la usa también cuando el admin sube el cupo).
 */
export async function promoteEncuentroWaitlist(
  tx: AuraTx,
  ctx: TenantContext,
  aura: AuraService,
  input: {
    encuentro: EncuentroRow;
    group: EncuentroGrupoRow;
    auraOn: boolean;
    now: Date;
  },
): Promise<PromotedInscripcion[]> {
  const { encuentro, group, auraOn, now } = input;
  const counts = (await liveCountsByEncuentro(tx, ctx, [encuentro.id])).get(
    encuentro.id,
  ) ?? { going: 0, waiting: 0 };
  const free = slotsToPromote({
    capacity: encuentro.capacity,
    going: counts.going,
    waiting: counts.waiting,
  });
  if (free <= 0) return [];

  // Las cuentas borradas no cuentan en la espera (mismo criterio que los conteos).
  const candidates = await tx
    .select({
      id: schema.encuentroInscripciones.id,
      userId: schema.encuentroInscripciones.userId,
    })
    .from(schema.encuentroInscripciones)
    .innerJoin(
      schema.users,
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.id, schema.encuentroInscripciones.userId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.encuentroInscripciones, ctx),
        eq(schema.encuentroInscripciones.encuentroId, encuentro.id),
        eq(schema.encuentroInscripciones.status, "espera"),
        isNull(schema.users.deletedAt),
      ),
    )
    .orderBy(
      asc(schema.encuentroInscripciones.waitlistPosition),
      asc(schema.encuentroInscripciones.id),
    )
    .limit(free);

  const promoted: PromotedInscripcion[] = [];
  for (const candidate of candidates) {
    // CAS: solo gana quien encuentra la fila todavía en espera.
    const updated = await tx
      .update(schema.encuentroInscripciones)
      .set({ status: "asiste", waitlistPosition: null, promotedAt: now })
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          eq(schema.encuentroInscripciones.id, candidate.id),
          eq(schema.encuentroInscripciones.status, "espera"),
        ),
      );
    if (readAffectedRows(updated) === 0) continue;
    await awardAsisto(tx, ctx, aura, {
      userId: candidate.userId,
      inscripcionId: candidate.id,
      encuentroId: encuentro.id,
      amount: group.auraAmount,
      auraOn,
    });
    promoted.push({ inscripcionId: candidate.id, userId: candidate.userId });
  }
  await renumberWaitlist(tx, ctx, encuentro.id);
  return promoted;
}

export class EncuentrosSignupService {
  private readonly aura: AuraService;

  constructor(private readonly fastify: FastifyInstance) {
    this.aura = new AuraService(fastify.db);
  }

  /**
   * Quien mira tiene que ser un alumno vivo del gimnasio (staff y borrados: 404).
   * Se lee con `loadMemberViewer` dentro de la transacción (221 D-21).
   */
  private async loadViewer(
    tx: AuraTx,
    ctx: TenantContext,
    userId: number,
  ): Promise<MemberViewer> {
    const viewer = await loadMemberViewer(tx, ctx, userId);
    if (!viewer) throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
    return viewer;
  }

  private async liveInscription(
    tx: AuraTx,
    ctx: TenantContext,
    encuentroId: number,
    userId: number,
  ): Promise<LiveInscripcion | null> {
    const [row] = await tx
      .select({
        id: schema.encuentroInscripciones.id,
        status: schema.encuentroInscripciones.status,
        waitlistPosition: schema.encuentroInscripciones.waitlistPosition,
      })
      .from(schema.encuentroInscripciones)
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          eq(schema.encuentroInscripciones.encuentroId, encuentroId),
          eq(schema.encuentroInscripciones.userId, userId),
          inArray(schema.encuentroInscripciones.status, ["asiste", "espera"]),
        ),
      )
      .limit(1);
    if (!row || row.status === "baja") return null;
    return {
      id: row.id,
      status: row.status,
      waitlistPosition: row.waitlistPosition,
    };
  }

  private async counts(
    tx: AuraTx,
    ctx: TenantContext,
    encuentroId: number,
  ): Promise<{ goingCount: number; waitlistCount: number }> {
    const found = (await liveCountsByEncuentro(tx, ctx, [encuentroId])).get(
      encuentroId,
    );
    return {
      goingCount: found?.going ?? 0,
      waitlistCount: found?.waiting ?? 0,
    };
  }

  /** Puesto siguiente de la lista de espera de una fecha. */
  private async nextWaitlistPosition(
    tx: AuraTx,
    ctx: TenantContext,
    encuentroId: number,
  ): Promise<number> {
    const [row] = await tx
      .select({
        last: sql<number>`COALESCE(MAX(${schema.encuentroInscripciones.waitlistPosition}), 0)`,
      })
      .from(schema.encuentroInscripciones)
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          eq(schema.encuentroInscripciones.encuentroId, encuentroId),
          eq(schema.encuentroInscripciones.status, "espera"),
        ),
      );
    return Number(row?.last ?? 0) + 1;
  }

  /**
   * "Asisto". Idempotente: con inscripción viva devuelve su estado. Los rechazos
   * son `EncuentroError` (el orden de las comprobaciones es parte del contrato).
   */
  async attend(
    ctx: TenantContext,
    userId: number,
    encuentroId: number,
    opts: { waitlist?: boolean },
    now: Date = new Date(),
  ): Promise<AttendResult> {
    const auraOn = await isModuleEnabled(
      ctx.tenantId,
      "templo-gamification",
      this.fastify.db,
    );

    const outcome = await this.fastify.db.transaction(async (tx) => {
      // DP-20: la fecha queda bloqueada hasta el commit. Va PRIMERO, antes de
      // cualquier lectura común: la primera lectura común de la transacción fija
      // la foto de la base (REPEATABLE READ) y, si el bloqueo llega después, los
      // conteos no ven lo que otro pedido acaba de confirmar (sobrecupo).
      const loaded = await loadEncuentroWithGroup(tx, ctx, encuentroId, {
        forUpdate: true,
      });
      if (!loaded) throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
      const { encuentro, group } = loaded;
      const viewer = await this.loadViewer(tx, ctx, userId);

      // D-14: ya está anotado o en espera.
      const existing = await this.liveInscription(
        tx,
        ctx,
        encuentro.id,
        userId,
      );
      if (existing) {
        return {
          state: existing.status,
          waitlistPosition: existing.waitlistPosition,
          auraAwarded: 0,
          ...(await this.counts(tx, ctx, encuentro.id)),
          joined: false,
        };
      }

      if (!sameCountry(encuentro.country, viewer.country)) {
        throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
      }
      if (group.signupMode === "reservable") {
        throw new EncuentroError("ENCUENTRO_RESERVABLE");
      }
      if (encuentro.status === "cancelado") {
        throw new EncuentroError("ENCUENTRO_CANCELADO");
      }
      if (
        hasStarted(
          now,
          encuentro.encuentroDate,
          encuentro.startTime,
          encuentro.timezone,
        )
      ) {
        throw new EncuentroError("ENCUENTRO_EMPEZADO");
      }
      if (
        !canJoin({
          whoCanJoin: group.whoCanJoin,
          userStatus: viewer.status ?? "",
        })
      ) {
        throw new EncuentroError("ENCUENTRO_NO_HABILITADO");
      }

      const before = await this.counts(tx, ctx, encuentro.id);
      const decision = decideAttend({
        capacity: encuentro.capacity,
        going: before.goingCount,
        wantsWaitlist: opts.waitlist === true,
      });
      if (decision === "lleno") throw new EncuentroError("ENCUENTRO_LLENO");

      const position =
        decision === "espera"
          ? await this.nextWaitlistPosition(tx, ctx, encuentro.id)
          : null;

      let inscripcionId: number;
      try {
        const [inserted] = await tx
          .insert(schema.encuentroInscripciones)
          .values(
            tenantValues(ctx, {
              encuentroId: encuentro.id,
              userId,
              status: decision,
              waitlistPosition: position,
            }),
          )
          .$returningId();
        inscripcionId = inserted.id;
      } catch (err: unknown) {
        if (!isDuplicateKeyError(err).isDuplicate) throw err;
        // Otra pestaña ganó la carrera: se devuelve su estado.
        const winner = await this.liveInscription(
          tx,
          ctx,
          encuentro.id,
          userId,
        );
        if (!winner) throw err;
        return {
          state: winner.status,
          waitlistPosition: winner.waitlistPosition,
          auraAwarded: 0,
          ...(await this.counts(tx, ctx, encuentro.id)),
          joined: false,
        };
      }

      let auraAwarded = 0;
      if (decision === "asiste") {
        auraAwarded = await awardAsisto(tx, ctx, this.aura, {
          userId,
          inscripcionId,
          encuentroId: encuentro.id,
          amount: group.auraAmount,
          auraOn,
        });
      }

      this.fastify.log.info(
        { encuentroId: encuentro.id, userId, inscripcionId, state: decision },
        "Alumno anotado a un encuentro",
      );
      return {
        state: decision,
        waitlistPosition: position,
        auraAwarded,
        ...(await this.counts(tx, ctx, encuentro.id)),
        joined: true,
      };
    });

    // Fuera de la transacción: el registro no puede deshacer la inscripción.
    const { joined, ...result } = outcome;
    if (joined) {
      await recordCommunityUse(this.fastify.db, ctx, this.fastify.log, userId, {
        event: COMMUNITY_USE.encuentroSignup,
        encuentroId,
      });
    }
    return result;
  }

  /**
   * Baja. Hasta la hora de inicio. Resta del Aura exactamente lo acreditado a
   * esa inscripción y, si liberó un lugar, promueve a la lista de espera.
   * Idempotente: sin inscripción viva devuelve `auraRemoved: 0`.
   */
  async leave(
    ctx: TenantContext,
    userId: number,
    encuentroId: number,
    now: Date = new Date(),
  ): Promise<LeaveResult> {
    const auraOn = await isModuleEnabled(
      ctx.tenantId,
      "templo-gamification",
      this.fastify.db,
    );

    const outcome = await this.fastify.db.transaction(async (tx) => {
      // El bloqueo va primero (ver `attend`): sin él la foto de la base queda vieja.
      const loaded = await loadEncuentroWithGroup(tx, ctx, encuentroId, {
        forUpdate: true,
      });
      if (!loaded) throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
      const { encuentro, group } = loaded;
      const viewer = await this.loadViewer(tx, ctx, userId);

      const live = await this.liveInscription(tx, ctx, encuentro.id, userId);
      if (!live) {
        if (!sameCountry(encuentro.country, viewer.country)) {
          throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
        }
        return {
          auraRemoved: 0,
          ...(await this.counts(tx, ctx, encuentro.id)),
          promoted: [] as PromotedInscripcion[],
          encuentro,
          group,
          left: false,
        };
      }

      if (encuentro.status === "cancelado") {
        throw new EncuentroError("ENCUENTRO_CANCELADO");
      }
      if (
        hasStarted(
          now,
          encuentro.encuentroDate,
          encuentro.startTime,
          encuentro.timezone,
        )
      ) {
        throw new EncuentroError("ENCUENTRO_EMPEZADO");
      }

      // CAS: solo gana quien encuentra la fila todavía en el estado leído.
      const updated = await tx
        .update(schema.encuentroInscripciones)
        .set({ status: "baja", leftAt: now, waitlistPosition: null })
        .where(
          and(
            tenantWhere(schema.encuentroInscripciones, ctx),
            eq(schema.encuentroInscripciones.id, live.id),
            eq(schema.encuentroInscripciones.status, live.status),
          ),
        );
      if (readAffectedRows(updated) === 0) {
        return {
          auraRemoved: 0,
          ...(await this.counts(tx, ctx, encuentro.id)),
          promoted: [] as PromotedInscripcion[],
          encuentro,
          group,
          left: false,
        };
      }

      let auraRemoved = 0;
      let promoted: PromotedInscripcion[] = [];
      if (live.status === "asiste") {
        auraRemoved = await this.reverseAsisto(tx, ctx, {
          userId,
          inscripcionId: live.id,
          encuentroId: encuentro.id,
        });
        promoted = await promoteEncuentroWaitlist(tx, ctx, this.aura, {
          encuentro,
          group,
          auraOn,
          now,
        });
      } else {
        await renumberWaitlist(tx, ctx, encuentro.id);
      }

      this.fastify.log.info(
        {
          encuentroId: encuentro.id,
          userId,
          inscripcionId: live.id,
          was: live.status,
          auraRemoved,
          promoted: promoted.length,
        },
        "Alumno se dio de baja de un encuentro",
      );
      return {
        auraRemoved,
        ...(await this.counts(tx, ctx, encuentro.id)),
        promoted,
        encuentro,
        group,
        left: true,
      };
    });

    if (outcome.left) {
      await recordCommunityUse(this.fastify.db, ctx, this.fastify.log, userId, {
        event: COMMUNITY_USE.encuentroLeave,
        encuentroId,
      });
    }

    // Avisos DESPUÉS del commit: su error solo se loguea (T-219-22).
    for (const person of outcome.promoted) {
      await notifyPromoted(this.fastify, ctx, {
        userId: person.userId,
        inscripcionId: person.inscripcionId,
        encuentroId: outcome.encuentro.id,
        title: outcome.encuentro.title,
        date: outcome.encuentro.encuentroDate,
        own: {
          title: outcome.group.promotedPushTitle,
          body: outcome.group.promotedPushBody,
        },
      });
    }
    return {
      auraRemoved: outcome.auraRemoved,
      goingCount: outcome.goingCount,
      waitlistCount: outcome.waitlistCount,
    };
  }

  /**
   * DP-10: resta exactamente lo acreditado a ESA inscripción. Sin fila de alta
   * (Aura 0, módulo apagado, o promovida sin Aura) no se escribe nada.
   */
  private async reverseAsisto(
    tx: AuraTx,
    ctx: TenantContext,
    input: { userId: number; inscripcionId: number; encuentroId: number },
  ): Promise<number> {
    const [award] = await tx
      .select({ amount: schema.auraTransactions.amount })
      .from(schema.auraTransactions)
      .where(
        and(
          tenantWhere(schema.auraTransactions, ctx),
          eq(schema.auraTransactions.userId, input.userId),
          eq(schema.auraTransactions.sourceType, "encuentro"),
          eq(
            schema.auraTransactions.referenceType,
            ENCUENTRO_AURA_REFERENCE.asisto,
          ),
          eq(schema.auraTransactions.referenceId, input.inscripcionId),
        ),
      )
      .limit(1);
    if (!award || award.amount === 0) return 0;

    const newBalance = await this.aura.awardInTransaction(tx, ctx, {
      userId: input.userId,
      sourceType: "encuentro",
      referenceType: ENCUENTRO_AURA_REFERENCE.baja,
      referenceId: input.inscripcionId,
      amount: -award.amount,
      description: "Baja del encuentro #" + input.encuentroId,
    });
    // La reversa no usa `spend`: si ya había canjeado esos puntos el saldo queda
    // negativo. No se bloquea la baja, pero queda rastro.
    if (newBalance < 0) {
      this.fastify.log.warn(
        {
          userId: input.userId,
          encuentroId: input.encuentroId,
          amount: award.amount,
          newBalance,
        },
        "Baja de encuentro con el saldo de Aura en negativo (ya había usado esos puntos)",
      );
    }
    return award.amount;
  }
}
