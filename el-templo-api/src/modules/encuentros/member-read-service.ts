// Module: encuentros — lecturas del alumno (fase 219, plan 06)
//
// El próximo encuentro (tarjeta de Mi Templo), la página de un encuentro y la
// lista de quiénes van. Solo lectura: anotarse y darse de baja viven en
// `EncuentrosSignupService`.
//
// Decisiones que implementa:
// - D-20 / EVT-06: `getNext` devuelve el más cercano que no empezó entre los
//   convocados a la sede de quien mira, o `null` (sin encuentros no hay tarjeta).
// - D-10 / UI-SPEC 11: un "solo activos" no aparece en `/next` para un alumno no
//   activo; si entra por link, `GET /:id` responde con `viewer.eligible = false`.
// - UI-SPEC 9: un cancelado solo lo ve quien tenía inscripción viva, y hasta su
//   hora de inicio (después es 404, igual que uno ajeno).
// - 218 D-01: caras y lista con las reglas de Reservas (`buildEncuentroAttendees`).
//   "Cuántos van" cuenta a todos los anotados, ocultos incluidos; la espera no suma.
// - D-07 / DP-21: en un reservable los números salen de las reservas del horario
//   y quien mira está "reservado" o en "espera" según su reserva. Aura 0.
// - DP-22: un reservable a más de 31 días no trae caras (`listAvailable: false`).
// - DP-23 / D-29: `otherDates` = las demás fechas del grupo que no empezaron; una
//   cancelada solo si quien mira estaba anotado.
// - DP-31: `change` solo para quien tiene inscripción viva y antes del inicio.
// - T-219-25: otro gimnasio, sede no convocada o cancelado sin inscripción
//   responden el mismo 404 `ENCUENTRO_NO_ENCONTRADO`.
//
// Todas las consultas nombran el gimnasio con `tenantWhere` (CON-06).

import { and, asc, eq, gte, inArray, or, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import * as schema from "../../db/schema";
import type {
  EncuentroGrupoRow,
  EncuentroRow,
} from "../../db/schema/encuentros";
import { auraAwardedForReference } from "../aura/earned";
import {
  getViewerCommunityState,
  type ViewerCommunityState,
} from "../scheduling/community-service";
import { listAccess } from "../scheduling/community-visibility";
import { AttendeesService } from "../scheduling/attendees-service";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  todayInTz,
} from "../shared/date-utils";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { buildEncuentroAttendees } from "./attendees";
import { EncuentroError } from "./errors";
import {
  activeDatesByGroup,
  activeGroupSize,
  branchInfo,
  liveCountsByEncuentro,
  loadEncuentroWithGroup,
  reservableSlotCounts,
  slotKey,
  type GroupDate,
  type LiveCounts,
} from "./queries";
import {
  ENCUENTRO_AURA_REFERENCE,
  MEMBER_LIST_MAX_DAYS_AHEAD,
  canJoin,
  hasStarted,
  placeLabel,
} from "./rules";
import type {
  EncuentroAttendeesView,
  MemberEncuentro,
  MemberEncuentroFace,
} from "./schemas";

/** Caras que trae la página y la tarjeta (la lista completa va por `/attendees`). */
const FACES_LIMIT = 6;
/** Fechas candidatas que mira `getNext` (el resto queda más lejos que cualquier tarjeta). */
const NEXT_CANDIDATES_LIMIT = 40;

interface ViewerRow {
  userId: number;
  status: string | null;
  branchId: number | null;
}

interface ViewerLive {
  id: number;
  status: "asiste" | "espera";
  waitlistPosition: number | null;
}

export class EncuentrosMemberReadService {
  constructor(private readonly fastify: FastifyInstance) {}

  /** `null` si quien mira no es un alumno vivo del gimnasio (staff, borrado, ajeno). */
  private async loadViewer(
    ctx: TenantContext,
    userId: number,
  ): Promise<ViewerRow | null> {
    const [row] = await this.fastify.db
      .select({
        role: schema.users.role,
        status: schema.users.status,
        branchId: schema.users.branchId,
        deletedAt: schema.users.deletedAt,
      })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
      .limit(1);
    if (!row || row.role !== "member" || row.deletedAt !== null) return null;
    return { userId, status: row.status, branchId: row.branchId };
  }

  /** Inscripciones vivas de quien mira en las fechas pedidas, por id de fecha. */
  private async viewerLiveByEncuentro(
    ctx: TenantContext,
    userId: number,
    encuentroIds: readonly number[],
  ): Promise<Map<number, ViewerLive>> {
    const live = new Map<number, ViewerLive>();
    if (encuentroIds.length === 0) return live;
    const rows = await this.fastify.db
      .select({
        id: schema.encuentroInscripciones.id,
        encuentroId: schema.encuentroInscripciones.encuentroId,
        status: schema.encuentroInscripciones.status,
        waitlistPosition: schema.encuentroInscripciones.waitlistPosition,
      })
      .from(schema.encuentroInscripciones)
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          eq(schema.encuentroInscripciones.userId, userId),
          inArray(schema.encuentroInscripciones.encuentroId, [...encuentroIds]),
          inArray(schema.encuentroInscripciones.status, ["asiste", "espera"]),
        ),
      );
    for (const row of rows) {
      if (row.status === "baja") continue;
      live.set(row.encuentroId, {
        id: row.id,
        status: row.status,
        waitlistPosition: row.waitlistPosition,
      });
    }
    return live;
  }

  /**
   * Reservas vivas de quien mira en un horario, por fecha (reservable, DP-21).
   * `reservado`, `qr_escaneado` y `confirmado` cuentan como "reservado".
   */
  private async viewerBookingsByDate(
    ctx: TenantContext,
    userId: number,
    scheduleId: number,
    dates: readonly string[],
  ): Promise<
    Map<string, { state: "reservado" | "espera"; position: number | null }>
  > {
    const byDate = new Map<
      string,
      { state: "reservado" | "espera"; position: number | null }
    >();
    if (dates.length === 0) return byDate;
    const rows = await this.fastify.db
      .select({
        date: schema.bookings.bookingDate,
        status: schema.bookings.status,
        waitlistPosition: schema.bookings.waitlistPosition,
      })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, userId),
          eq(schema.bookings.scheduleId, scheduleId),
          inArray(schema.bookings.bookingDate, [...dates]),
          inArray(schema.bookings.status, [
            "reservado",
            "qr_escaneado",
            "confirmado",
            "lista_espera",
          ]),
        ),
      );
    for (const row of rows) {
      byDate.set(row.date, {
        state: row.status === "lista_espera" ? "espera" : "reservado",
        position: row.status === "lista_espera" ? row.waitlistPosition : null,
      });
    }
    return byDate;
  }

  /**
   * El próximo encuentro de quien mira: el primero (por fecha y hora) que no
   * empezó, convocado a su sede (o con inscripción viva) y elegible.
   */
  async getNext(
    ctx: TenantContext,
    userId: number,
    now: Date = new Date(),
  ): Promise<{ encuentro: MemberEncuentro | null }> {
    const viewer = await this.loadViewer(ctx, userId);
    if (!viewer) return { encuentro: null };

    const db = this.fastify.db;
    const yesterday = addDays(todayInTz(DEFAULT_TENANT_TIMEZONE, now), -1);

    // Inscripciones vivas de quien mira (las del futuro cercano): una consulta
    // acotada por la misma ventana de fechas.
    const liveRows = await db
      .select({ encuentroId: schema.encuentroInscripciones.encuentroId })
      .from(schema.encuentroInscripciones)
      .innerJoin(
        schema.encuentros,
        and(
          tenantWhere(schema.encuentros, ctx),
          eq(schema.encuentros.id, schema.encuentroInscripciones.encuentroId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          eq(schema.encuentroInscripciones.userId, userId),
          inArray(schema.encuentroInscripciones.status, ["asiste", "espera"]),
          gte(schema.encuentros.encuentroDate, yesterday),
        ),
      );
    const liveIds = liveRows.map((row) => row.encuentroId);

    const convenedHere =
      viewer.branchId === null
        ? undefined
        : sql`JSON_CONTAINS(scope_branch_ids, ${JSON.stringify(viewer.branchId)})`;
    const reach =
      liveIds.length > 0
        ? or(convenedHere, inArray(schema.encuentros.id, liveIds))
        : convenedHere;
    if (!reach) return { encuentro: null };

    const candidates = await db
      .select({ encuentro: schema.encuentros, group: schema.encuentroGrupos })
      .from(schema.encuentros)
      .innerJoin(
        schema.encuentroGrupos,
        and(
          tenantWhere(schema.encuentroGrupos, ctx),
          eq(schema.encuentroGrupos.id, schema.encuentros.groupId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.encuentros, ctx),
          gte(schema.encuentros.encuentroDate, yesterday),
          reach,
        ),
      )
      .orderBy(
        asc(schema.encuentros.encuentroDate),
        asc(schema.encuentros.startTime),
        asc(schema.encuentros.id),
      )
      .limit(NEXT_CANDIDATES_LIMIT);
    if (candidates.length === 0) return { encuentro: null };

    const live = new Set(liveIds);
    for (const { encuentro, group } of candidates) {
      if (
        hasStarted(
          now,
          encuentro.encuentroDate,
          encuentro.startTime,
          encuentro.timezone,
        )
      ) {
        continue;
      }
      const hasLive = live.has(encuentro.id);
      if (encuentro.status === "cancelado" && !hasLive) continue;
      const eligible =
        hasLive ||
        canJoin({
          whoCanJoin: group.whoCanJoin,
          userStatus: viewer.status ?? "",
        });
      if (!eligible) continue;
      return {
        encuentro: await this.buildView(ctx, viewer, encuentro, group, now),
      };
    }
    return { encuentro: null };
  }

  /** La página de un encuentro. 404 si no es visible para quien mira. */
  async getDetail(
    ctx: TenantContext,
    userId: number,
    id: number,
    now: Date = new Date(),
  ): Promise<MemberEncuentro> {
    const { viewer, encuentro, group } = await this.loadVisible(
      ctx,
      userId,
      id,
      now,
    );
    return this.buildView(ctx, viewer, encuentro, group, now);
  }

  /** Quiénes van (solo modo "Asisto"; un reservable da 404). */
  async getAttendees(
    ctx: TenantContext,
    userId: number,
    id: number,
    now: Date = new Date(),
  ): Promise<EncuentroAttendeesView> {
    const { encuentro, group } = await this.loadVisible(ctx, userId, id, now);
    if (group.signupMode === "reservable") {
      throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
    }
    const [list, counts] = await Promise.all([
      buildEncuentroAttendees(this.fastify, ctx, userId, {
        encuentroId: encuentro.id,
        todayLocal: todayInTz(encuentro.timezone, now),
      }),
      liveCountsByEncuentro(this.fastify.db, ctx, [encuentro.id]),
    ]);
    return {
      ...list,
      capacity: encuentro.capacity,
      waitlistCount: counts.get(encuentro.id)?.waiting ?? 0,
      title: encuentro.title,
      date: encuentro.encuentroDate,
    };
  }

  /**
   * Carga la fecha y aplica las reglas de visibilidad: otro gimnasio, sede no
   * convocada (sin inscripción viva) y cancelado sin inscripción viva o ya
   * empezado dan el mismo 404.
   */
  private async loadVisible(
    ctx: TenantContext,
    userId: number,
    id: number,
    now: Date,
  ): Promise<{
    viewer: ViewerRow;
    encuentro: EncuentroRow;
    group: EncuentroGrupoRow;
  }> {
    const viewer = await this.loadViewer(ctx, userId);
    if (!viewer) throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
    const loaded = await loadEncuentroWithGroup(this.fastify.db, ctx, id);
    if (!loaded) throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
    const { encuentro, group } = loaded;

    const live = (await this.viewerLiveByEncuentro(ctx, userId, [id])).has(id);
    const convened =
      viewer.branchId !== null &&
      encuentro.scopeBranchIds.includes(viewer.branchId);
    if (!convened && !live) throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
    if (
      encuentro.status === "cancelado" &&
      (!live ||
        hasStarted(
          now,
          encuentro.encuentroDate,
          encuentro.startTime,
          encuentro.timezone,
        ))
    ) {
      throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
    }
    return { viewer, encuentro, group };
  }

  /** Arma el `MemberEncuentro` del contrato (aspecto aparte: lo dibuja la app). */
  private async buildView(
    ctx: TenantContext,
    viewer: ViewerRow,
    encuentro: EncuentroRow,
    group: EncuentroGrupoRow,
    now: Date,
  ): Promise<MemberEncuentro> {
    const db = this.fastify.db;
    const reservable = group.signupMode === "reservable";
    const scheduleId = reservable ? group.scheduleId : null;

    const dates = (await activeDatesByGroup(db, ctx, [group.id])).get(
      group.id,
    ) ?? [
      {
        id: encuentro.id,
        date: encuentro.encuentroDate,
        startTime: encuentro.startTime,
        status: encuentro.status,
      },
    ];
    const allIds = dates.map((d) => d.id);

    const [state, info] = await Promise.all([
      getViewerCommunityState(db, ctx, viewer.userId),
      branchInfo(
        db,
        ctx,
        encuentro.branchId === null ? [] : [encuentro.branchId],
      ),
    ]);

    const numbers = await this.slotNumbers(ctx, {
      reservable,
      scheduleId,
      dates,
      allIds,
    });

    // Quien mira en cada fecha del grupo, venga de inscripciones o de reservas.
    const liveByDate = new Map<
      number,
      { state: "asiste" | "espera" | "reservado"; position: number | null }
    >();
    let inscripcionId: number | null = null;
    if (reservable) {
      if (scheduleId !== null) {
        const bookings = await this.viewerBookingsByDate(
          ctx,
          viewer.userId,
          scheduleId,
          dates.map((d) => d.date),
        );
        for (const d of dates) {
          const booking = bookings.get(d.date);
          if (booking) {
            liveByDate.set(d.id, {
              state: booking.state,
              position: booking.position,
            });
          }
        }
      }
    } else {
      const live = await this.viewerLiveByEncuentro(ctx, viewer.userId, allIds);
      for (const [encuentroId, row] of live) {
        liveByDate.set(encuentroId, {
          state: row.status,
          position: row.waitlistPosition,
        });
      }
      inscripcionId = live.get(encuentro.id)?.id ?? null;
    }

    const mine = liveByDate.get(encuentro.id);
    const started = hasStarted(
      now,
      encuentro.encuentroDate,
      encuentro.startTime,
      encuentro.timezone,
    );

    // Aura vigente de la inscripción viva (0 si todavía no se acreditó nada).
    let auraEarned = 0;
    if (mine?.state === "asiste" && inscripcionId !== null) {
      auraEarned = Math.max(
        0,
        await auraAwardedForReference(
          db,
          ctx,
          viewer.userId,
          "encuentro",
          ENCUENTRO_AURA_REFERENCE.asisto,
          inscripcionId,
        ),
      );
    }

    const access = listAccess({
      isStaff: state.isStaff,
      hasPlanInEffect: state.hasPlanInEffect,
      viewerVisible: state.visible,
    });
    const { faces, listAvailable } = await this.loadFaces(ctx, viewer, state, {
      encuentro,
      reservable,
      scheduleId,
      now,
    });

    const here = numbers.get(encuentro.id);
    const branch =
      encuentro.branchId === null ? undefined : info.get(encuentro.branchId);
    const changeFields = encuentro.changedFields ?? [];
    const change =
      mine !== undefined &&
      !started &&
      changeFields.length > 0 &&
      encuentro.changedAt !== null
        ? { fields: changeFields, at: encuentro.changedAt.toISOString() }
        : null;

    const otherDates = dates
      .filter((d) => d.id !== encuentro.id)
      .filter(
        (d) =>
          !hasStarted(now, d.date, d.startTime, encuentro.timezone) &&
          (d.status === "activo" || liveByDate.has(d.id)),
      )
      .map((d) => {
        const counts = numbers.get(d.id);
        const theirs = liveByDate.get(d.id);
        const capacity = counts?.capacity ?? null;
        return {
          id: d.id,
          date: d.date,
          startTime: d.startTime,
          status: d.status,
          viewerState:
            theirs === undefined
              ? ("none" as const)
              : theirs.state === "espera"
                ? ("espera" as const)
                : ("asiste" as const),
          full: capacity !== null && (counts?.going ?? 0) >= capacity,
        };
      });

    return {
      id: encuentro.id,
      groupId: group.id,
      groupSize: activeGroupSize(dates),
      title: encuentro.title,
      description: encuentro.description,
      whatToBring: encuentro.whatToBring,
      cover: {
        kind: encuentro.coverKind,
        key: encuentro.coverKey,
        url: encuentro.coverUrl,
      },
      date: encuentro.encuentroDate,
      startTime: encuentro.startTime,
      arrivalTime: encuentro.arrivalTime,
      timezone: encuentro.timezone,
      place: {
        branchId: encuentro.branchId,
        name: placeLabel({
          branchName: branch?.name ?? null,
          placeName: encuentro.placeName,
        }),
        address: encuentro.placeAddress ?? branch?.address ?? null,
        // Solo acompaña al aviso de cambio: lo ve quien lo está siguiendo.
        previousName:
          change !== null && change.fields.includes("lugar")
            ? encuentro.previousPlace
            : null,
      },
      mode: group.signupMode,
      scheduleId: group.scheduleId,
      auraAmount: reservable ? 0 : group.auraAmount,
      whoCanJoin: group.whoCanJoin,
      capacity: here?.capacity ?? null,
      goingCount: here?.going ?? 0,
      waitlistCount: here?.waiting ?? 0,
      status: encuentro.status,
      started,
      change,
      viewer: {
        state: mine?.state ?? "none",
        waitlistPosition: mine?.state === "espera" ? mine.position : null,
        eligible: canJoin({
          whoCanJoin: group.whoCanJoin,
          userStatus: viewer.status ?? "",
        }),
        auraEarned,
        visible: state.visible,
        canSeeList: access.canSeeList,
        listReason: access.reason,
      },
      faces,
      listAvailable,
      otherDates,
    };
  }

  /**
   * Anotados, espera y cupo de cada fecha del grupo (una consulta por tipo, sin
   * importar cuántas fechas). En un reservable salen de las reservas del
   * horario (D-07) y la espera de la página queda en 0 (la gestiona Reservas).
   */
  private async slotNumbers(
    ctx: TenantContext,
    input: {
      reservable: boolean;
      scheduleId: number | null;
      dates: readonly GroupDate[];
      allIds: readonly number[];
    },
  ): Promise<
    Map<number, { going: number; waiting: number; capacity: number | null }>
  > {
    const db = this.fastify.db;
    const numbers = new Map<
      number,
      { going: number; waiting: number; capacity: number | null }
    >();
    if (input.reservable) {
      if (input.scheduleId === null) {
        for (const d of input.dates) {
          numbers.set(d.id, { going: 0, waiting: 0, capacity: null });
        }
        return numbers;
      }
      const scheduleId = input.scheduleId;
      const slots = await reservableSlotCounts(
        db,
        ctx,
        input.dates.map((d) => ({ scheduleId, date: d.date })),
      );
      for (const d of input.dates) {
        const slot = slots.get(slotKey(scheduleId, d.date));
        numbers.set(d.id, {
          going: slot?.going ?? 0,
          waiting: 0,
          capacity: slot?.capacity ?? null,
        });
      }
      return numbers;
    }
    const counts = await liveCountsByEncuentro(db, ctx, input.allIds);
    const byId = new Map<number, number | null>();
    // Cupo de cada fecha: sale de su propia fila (se puede editar por fecha).
    const capacityRows = await db
      .select({
        id: schema.encuentros.id,
        capacity: schema.encuentros.capacity,
      })
      .from(schema.encuentros)
      .where(
        and(
          tenantWhere(schema.encuentros, ctx),
          inArray(schema.encuentros.id, [...input.allIds]),
        ),
      );
    for (const row of capacityRows) byId.set(row.id, row.capacity);
    for (const id of input.allIds) {
      const found: LiveCounts = counts.get(id) ?? { going: 0, waiting: 0 };
      numbers.set(id, {
        going: found.going,
        waiting: found.waiting,
        capacity: byId.get(id) ?? null,
      });
    }
    return numbers;
  }

  /** Hasta 6 caras de quienes van, con las reglas de visibilidad de quien mira. */
  private async loadFaces(
    ctx: TenantContext,
    viewer: ViewerRow,
    state: ViewerCommunityState,
    input: {
      encuentro: EncuentroRow;
      reservable: boolean;
      scheduleId: number | null;
      now: Date;
    },
  ): Promise<{ faces: MemberEncuentroFace[]; listAvailable: boolean }> {
    const { encuentro, reservable, scheduleId, now } = input;
    const today = todayInTz(encuentro.timezone, now);

    if (!reservable) {
      const list = await buildEncuentroAttendees(
        this.fastify,
        ctx,
        viewer.userId,
        {
          encuentroId: encuentro.id,
          todayLocal: today,
          limit: FACES_LIMIT,
          state,
        },
      );
      return {
        faces: list.attendees.map(toFace),
        listAvailable: true,
      };
    }

    // DP-22: la lista de Reservas solo llega a 31 días; sin horario no hay lista.
    const inWindow =
      encuentro.encuentroDate >= today &&
      encuentro.encuentroDate <= addDays(today, MEMBER_LIST_MAX_DAYS_AHEAD);
    if (scheduleId === null || !inWindow) {
      return { faces: [], listAvailable: false };
    }
    try {
      const view = await new AttendeesService(this.fastify).getSlotAttendees(
        ctx,
        viewer.userId,
        scheduleId,
        encuentro.encuentroDate,
      );
      return {
        faces: view.attendees.slice(0, FACES_LIMIT).map(toFace),
        listAvailable: true,
      };
    } catch (err: unknown) {
      this.fastify.log.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "encuentros: no se pudo leer la lista del horario reservable",
      );
      return { faces: [], listAvailable: false };
    }
  }
}

function toFace(row: {
  firstName: string;
  lastInitial: string | null;
  photoUrl: string | null;
  photoId: number | null;
  isMe: boolean;
}): MemberEncuentroFace {
  return {
    firstName: row.firstName,
    lastInitial: row.lastInitial,
    photoUrl: row.photoUrl,
    photoId: row.photoId,
    isMe: row.isMe,
  };
}
