// Module: encuentros — lecturas del alumno (fase 219, plan 06)
//
// El próximo encuentro (tarjeta de Mi Templo), la página de un encuentro y la
// lista de quiénes van. Solo lectura: anotarse y darse de baja viven en
// `EncuentrosSignupService`.
//
// Decisiones que implementa:
// - D-20 / EVT-06: `getNext` devuelve el más cercano que no empezó entre los
//   del país de quien mira (221 D-21, D-23; de cualquier sede), o `null` (sin
//   encuentros no hay tarjeta).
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
// - T-219-25: otro gimnasio, otro país o cancelado sin inscripción viva
//   responden el mismo 404 `ENCUENTRO_NO_ENCONTRADO`.
// - 221 D-22: lo único que separa un encuentro es el país; la lista de sedes
//   convocadas ya no se lee.
// - 221 DP-18: armar un encuentro se separa en leer una vez (`loadViewContext`,
//   para uno o varios) y armar sin consultar (`assembleView`).
// - 221 D-21, Propuestas 10 y 24, DP-18: `listUpcoming` arma todos los próximos
//   del país con esos dos pasos (la cantidad de consultas no crece con la
//   cantidad de encuentros) y marca cuáles son nuevos (`unseenEncuentroIds`).
//
// Todas las consultas nombran el gimnasio con `tenantWhere` (CON-06).

import { and, asc, eq, gte, inArray, or } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import * as schema from "../../db/schema";
import type {
  EncuentroGrupoRow,
  EncuentroRow,
} from "../../db/schema/encuentros";
import { auraAwardedForReferences } from "../aura/earned";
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
import { buildEncuentroAttendees, loadEncuentroFacesBatch } from "./attendees";
import { unseenEncuentroIds } from "./agora-seen";
import { EncuentroError } from "./errors";
import {
  activeDatesByGroup,
  activeGroupSize,
  branchInfo,
  liveCountsByEncuentro,
  loadEncuentroWithGroup,
  loadMemberViewer,
  reservableSlotCounts,
  slotKey,
  type BranchInfo,
  type GroupDate,
  type LiveCounts,
  type MemberViewer,
} from "./queries";
import {
  ENCUENTRO_AURA_REFERENCE,
  AGORA_UPCOMING_LIMIT,
  MEMBER_LIST_MAX_DAYS_AHEAD,
  canJoin,
  hasStarted,
  placeLabel,
  sameCountry,
} from "./rules";
import type {
  EncuentroAttendeesView,
  MemberEncuentro,
  MemberEncuentroFace,
  UpcomingEncuentros,
} from "./schemas";

/** Caras que trae la página y la tarjeta (la lista completa va por `/attendees`). */
const FACES_LIMIT = 6;
/** Fechas candidatas que mira `getNext` (el resto queda más lejos que cualquier tarjeta). */
const NEXT_CANDIDATES_LIMIT = 40;

type ViewerRow = MemberViewer;

interface ViewerLive {
  id: number;
  status: "asiste" | "espera";
  waitlistPosition: number | null;
}

/** Un encuentro (fecha) con su grupo: lo que se arma como tarjeta. */
interface ViewPair {
  encuentro: EncuentroRow;
  group: EncuentroGrupoRow;
}

/** Estado de quien mira en una fecha, venga de una inscripción o de una reserva. */
interface ViewerDate {
  state: "asiste" | "espera" | "reservado";
  position: number | null;
}

interface DateNumbers {
  going: number;
  waiting: number;
  capacity: number | null;
}

interface FacesResult {
  faces: MemberEncuentroFace[];
  listAvailable: boolean;
}

/** Solo un enlace https se entrega al alumno (doble control: la app también lo revisa). */
function safeLinkUrl(url: string | null): string | null {
  return url !== null && /^https:\/\//i.test(url) ? url : null;
}

/**
 * Todo lo que hace falta para armar uno o varios encuentros, leído una sola vez
 * (`loadViewContext`). Los mapas van por id de fecha, salvo `datesByGroup` (id de
 * grupo), `branches` (id de sede) y `auraByInscripcion` (id de inscripción).
 */
interface ViewContext {
  state: ViewerCommunityState;
  datesByGroup: Map<number, GroupDate[]>;
  branches: Map<number, BranchInfo>;
  numbers: Map<number, DateNumbers>;
  liveByDate: Map<number, ViewerDate>;
  inscripcionByEncuentro: Map<number, number>;
  auraByInscripcion: Map<number, number>;
  faces: Map<number, FacesResult>;
}

export class EncuentrosMemberReadService {
  constructor(private readonly fastify: FastifyInstance) {}

  /** `null` si quien mira no es un alumno vivo del gimnasio (staff, borrado, ajeno). */
  private async loadViewer(
    ctx: TenantContext,
    userId: number,
  ): Promise<ViewerRow | null> {
    return loadMemberViewer(this.fastify.db, ctx, userId);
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
   * empezó, de su país (o con inscripción viva) y elegible (221 D-21, D-23).
   */
  async getNext(
    ctx: TenantContext,
    userId: number,
    now: Date = new Date(),
  ): Promise<{ encuentro: MemberEncuentro | null }> {
    const viewer = await this.loadViewer(ctx, userId);
    if (!viewer) return { encuentro: null };
    const [first] = await this.upcomingPairs(ctx, viewer, now, 1);
    if (!first) return { encuentro: null };
    return { encuentro: await this.buildView(ctx, viewer, first, now) };
  }

  /**
   * Las fechas que quien mira puede ver como próximas, en orden (fecha, hora,
   * id), hasta `limit`: del país de quien mira (o con inscripción viva), que no
   * empezaron, con el cancelado solo si tenía inscripción viva y con el
   * elegible (o con inscripción viva). Una sola definición para el próximo de
   * Mi Templo y para la lista de Ágora (221 D-21, D-23, DP-18).
   */
  private async upcomingPairs(
    ctx: TenantContext,
    viewer: ViewerRow,
    now: Date,
    limit: number,
  ): Promise<ViewPair[]> {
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
          eq(schema.encuentroInscripciones.userId, viewer.userId),
          inArray(schema.encuentroInscripciones.status, ["asiste", "espera"]),
          gte(schema.encuentros.encuentroDate, yesterday),
        ),
      );
    const liveIds = liveRows.map((row) => row.encuentroId);

    // Sin país (sin sede) no se ve nada, salvo lo que ya tiene inscripción viva.
    const inCountry =
      viewer.country === null
        ? undefined
        : eq(schema.encuentros.country, viewer.country);
    const reach =
      liveIds.length > 0
        ? or(inCountry, inArray(schema.encuentros.id, liveIds))
        : inCountry;
    if (!reach) return [];

    // Candidatos de sobra: los filtros de abajo descartan algunos y la lista no
    // tiene que quedar corta (el próximo de Mi Templo sigue mirando 40).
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
      .limit(Math.max(NEXT_CANDIDATES_LIMIT, limit * 2));

    const live = new Set(liveIds);
    const pairs: ViewPair[] = [];
    for (const { encuentro, group } of candidates) {
      if (pairs.length >= limit) break;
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
      pairs.push({ encuentro, group });
    }
    return pairs;
  }

  /**
   * Todos los próximos encuentros del país de quien mira (de cualquier sede), en
   * orden de fecha, hora e id, hasta `AGORA_UPCOMING_LIMIT`. Cada fecha es un
   * elemento (Propuesta 10) con el mismo `MemberEncuentro` que `GET /:id` y si es
   * nuevo para quien mira; `unseenCount` sale de la misma regla (D-24). Un
   * encuentro al que no puede anotarse no llega y un cancelado solo llega a quien
   * estaba anotado (Propuesta 24): son los filtros de `getNext`. Quien no es
   * alumno, o no tiene país, recibe la lista vacía.
   */
  async listUpcoming(
    ctx: TenantContext,
    userId: number,
    now: Date = new Date(),
  ): Promise<UpcomingEncuentros> {
    const viewer = await this.loadViewer(ctx, userId);
    if (!viewer || viewer.country === null) {
      return { items: [], unseenCount: 0 };
    }
    const pairs = await this.upcomingPairs(
      ctx,
      viewer,
      now,
      AGORA_UPCOMING_LIMIT,
    );
    if (pairs.length === 0) {
      const unseen = await unseenEncuentroIds(
        this.fastify.db,
        ctx,
        viewer,
        now,
      );
      return { items: [], unseenCount: unseen.size };
    }
    const [vc, unseen] = await Promise.all([
      this.loadViewContext(ctx, viewer, pairs, now),
      unseenEncuentroIds(this.fastify.db, ctx, viewer, now),
    ]);
    return {
      items: pairs.map((pair) => ({
        encuentro: this.assembleView(viewer, pair, vc, now),
        isNew: unseen.has(pair.encuentro.id),
      })),
      unseenCount: unseen.size,
    };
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
    return this.buildView(ctx, viewer, { encuentro, group }, now);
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
   * Carga la fecha y aplica las reglas de visibilidad: otro gimnasio, otro país
   * (sin inscripción viva) y cancelado sin inscripción viva o ya empezado dan el
   * mismo 404.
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
    const reachable = sameCountry(encuentro.country, viewer.country);
    if (!reachable && !live)
      throw new EncuentroError("ENCUENTRO_NO_ENCONTRADO");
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

  /**
   * Arma el `MemberEncuentro` del contrato (aspecto aparte: lo dibuja la app) en
   * dos pasos: leer todo lo que necesita (`loadViewContext`) y armar sin
   * consultar (`assembleView`). Con un solo par es lo que usan Mi Templo y la
   * página del encuentro; la lista de Ágora usa los mismos dos pasos con todos
   * los pares (DP-18).
   */
  private async buildView(
    ctx: TenantContext,
    viewer: ViewerRow,
    pair: ViewPair,
    now: Date,
  ): Promise<MemberEncuentro> {
    const vc = await this.loadViewContext(ctx, viewer, [pair], now);
    return this.assembleView(viewer, pair, vc, now);
  }

  /**
   * Lee UNA vez, para todos los pares, lo que hace falta para armarlos: el
   * estado de comunidad de quien mira, las fechas de cada grupo, las sedes, los
   * números de cada fecha, el estado de quien mira en cada una, el Aura de sus
   * inscripciones y las caras. La cantidad de consultas no depende de cuántos
   * pares "Asisto" haya; solo un reservable pide sus caras a Reservas de a uno.
   */
  private async loadViewContext(
    ctx: TenantContext,
    viewer: ViewerRow,
    pairs: readonly ViewPair[],
    now: Date,
  ): Promise<ViewContext> {
    const db = this.fastify.db;
    const groups = new Map<number, EncuentroGrupoRow>();
    const branchIds = new Set<number>();
    for (const { encuentro, group } of pairs) {
      groups.set(group.id, group);
      if (encuentro.branchId !== null) branchIds.add(encuentro.branchId);
    }

    const [state, groupDates, branches] = await Promise.all([
      getViewerCommunityState(db, ctx, viewer.userId),
      activeDatesByGroup(db, ctx, [...groups.keys()]),
      branchInfo(db, ctx, [...branchIds]),
    ]);

    const datesByGroup = new Map<number, GroupDate[]>();
    for (const { encuentro, group } of pairs) {
      if (datesByGroup.has(group.id)) continue;
      datesByGroup.set(
        group.id,
        groupDates.get(group.id) ?? [
          {
            id: encuentro.id,
            date: encuentro.encuentroDate,
            startTime: encuentro.startTime,
            status: encuentro.status,
          },
        ],
      );
    }

    // Qué fechas son "Asisto" y cuáles reservables (con y sin horario).
    const asistoIds: number[] = [];
    const reservableDates: Array<{
      id: number;
      scheduleId: number | null;
      date: string;
    }> = [];
    const datesBySchedule = new Map<number, Set<string>>();
    for (const [groupId, group] of groups) {
      const dates = datesByGroup.get(groupId) ?? [];
      if (group.signupMode !== "reservable") {
        for (const d of dates) asistoIds.push(d.id);
        continue;
      }
      for (const d of dates) {
        reservableDates.push({
          id: d.id,
          scheduleId: group.scheduleId,
          date: d.date,
        });
        if (group.scheduleId === null) continue;
        const set = datesBySchedule.get(group.scheduleId) ?? new Set<string>();
        set.add(d.date);
        datesBySchedule.set(group.scheduleId, set);
      }
    }

    const [numbers, asistoLive, bookingsBySchedule, faces] = await Promise.all([
      this.dateNumbers(ctx, { asistoIds, reservableDates }),
      this.viewerLiveByEncuentro(ctx, viewer.userId, asistoIds),
      Promise.all(
        [...datesBySchedule].map(
          async ([scheduleId, dates]) =>
            [
              scheduleId,
              await this.viewerBookingsByDate(ctx, viewer.userId, scheduleId, [
                ...dates,
              ]),
            ] as const,
        ),
      ),
      this.loadFaces(ctx, viewer, state, pairs, now),
    ]);

    // Quien mira en cada fecha, venga de inscripciones o de reservas.
    const liveByDate = new Map<number, ViewerDate>();
    const inscripcionByEncuentro = new Map<number, number>();
    for (const [encuentroId, row] of asistoLive) {
      liveByDate.set(encuentroId, {
        state: row.status,
        position: row.waitlistPosition,
      });
      inscripcionByEncuentro.set(encuentroId, row.id);
    }
    const bookingsOf = new Map(bookingsBySchedule);
    for (const d of reservableDates) {
      if (d.scheduleId === null) continue;
      const booking = bookingsOf.get(d.scheduleId)?.get(d.date);
      if (booking) {
        liveByDate.set(d.id, {
          state: booking.state,
          position: booking.position,
        });
      }
    }

    // Aura vigente de la inscripción viva de cada par (0 si todavía no se acreditó).
    const auraRefs: number[] = [];
    for (const { encuentro } of pairs) {
      const inscripcionId = inscripcionByEncuentro.get(encuentro.id);
      if (
        inscripcionId !== undefined &&
        liveByDate.get(encuentro.id)?.state === "asiste"
      ) {
        auraRefs.push(inscripcionId);
      }
    }
    const auraByInscripcion = await auraAwardedForReferences(
      db,
      ctx,
      viewer.userId,
      "encuentro",
      ENCUENTRO_AURA_REFERENCE.asisto,
      auraRefs,
    );

    return {
      state,
      datesByGroup,
      branches,
      numbers,
      liveByDate,
      inscripcionByEncuentro,
      auraByInscripcion,
      faces,
    };
  }

  /**
   * Arma el `MemberEncuentro` de un par con lo que `loadViewContext` ya leyó.
   * No toca la base: solo lee los mapas del contexto.
   */
  private assembleView(
    viewer: ViewerRow,
    pair: ViewPair,
    vc: ViewContext,
    now: Date,
  ): MemberEncuentro {
    const { encuentro, group } = pair;
    const reservable = group.signupMode === "reservable";
    const dates = vc.datesByGroup.get(group.id) ?? [];
    const { state } = vc;

    const mine = vc.liveByDate.get(encuentro.id);
    const started = hasStarted(
      now,
      encuentro.encuentroDate,
      encuentro.startTime,
      encuentro.timezone,
    );

    const inscripcionId = vc.inscripcionByEncuentro.get(encuentro.id);
    const auraEarned =
      mine?.state === "asiste" && inscripcionId !== undefined
        ? Math.max(0, vc.auraByInscripcion.get(inscripcionId) ?? 0)
        : 0;

    const access = listAccess({
      isStaff: state.isStaff,
      hasPlanInEffect: state.hasPlanInEffect,
      viewerVisible: state.visible,
    });
    const { faces, listAvailable } = vc.faces.get(encuentro.id) ?? {
      faces: [],
      listAvailable: false,
    };

    const here = vc.numbers.get(encuentro.id);
    const branch =
      encuentro.branchId === null
        ? undefined
        : vc.branches.get(encuentro.branchId);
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
          (d.status === "activo" || vc.liveByDate.has(d.id)),
      )
      .map((d) => {
        const counts = vc.numbers.get(d.id);
        const theirs = vc.liveByDate.get(d.id);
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
      // Solo se dibuja un https (doble control con la app).
      linkUrl: safeLinkUrl(encuentro.linkUrl),
      linkLabel: encuentro.linkLabel,
      linkPremium: encuentro.linkPremium,
      linkReplacesGoing: encuentro.linkReplacesGoing,
      goingLabel: encuentro.goingLabel,
      // Con cupo (el del encuentro o el del horario) el número se ve siempre.
      showGoingCount:
        encuentro.showGoingCount || (here?.capacity ?? null) !== null,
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
   * Anotados, espera y cupo de cada fecha pedida (una consulta por tipo, sin
   * importar cuántas fechas ni cuántos grupos). En un reservable salen de las
   * reservas del horario (D-07) y la espera de la página queda en 0 (la
   * gestiona Reservas); sin horario, todo en 0 y sin cupo.
   */
  private async dateNumbers(
    ctx: TenantContext,
    input: {
      asistoIds: readonly number[];
      reservableDates: ReadonlyArray<{
        id: number;
        scheduleId: number | null;
        date: string;
      }>;
    },
  ): Promise<Map<number, DateNumbers>> {
    const db = this.fastify.db;
    const numbers = new Map<number, DateNumbers>();

    const slotPairs: Array<{ scheduleId: number; date: string }> = [];
    for (const d of input.reservableDates) {
      if (d.scheduleId === null) {
        numbers.set(d.id, { going: 0, waiting: 0, capacity: null });
      } else {
        slotPairs.push({ scheduleId: d.scheduleId, date: d.date });
      }
    }

    // Cupo de cada fecha "Asisto": sale de su propia fila (se puede editar por fecha).
    const capacityRead =
      input.asistoIds.length === 0
        ? Promise.resolve([])
        : db
            .select({
              id: schema.encuentros.id,
              capacity: schema.encuentros.capacity,
            })
            .from(schema.encuentros)
            .where(
              and(
                tenantWhere(schema.encuentros, ctx),
                inArray(schema.encuentros.id, [...input.asistoIds]),
              ),
            );
    const [slots, counts, capacityRows] = await Promise.all([
      reservableSlotCounts(db, ctx, slotPairs),
      liveCountsByEncuentro(db, ctx, input.asistoIds),
      capacityRead,
    ]);

    for (const d of input.reservableDates) {
      if (d.scheduleId === null) continue;
      const slot = slots.get(slotKey(d.scheduleId, d.date));
      numbers.set(d.id, {
        going: slot?.going ?? 0,
        waiting: 0,
        capacity: slot?.capacity ?? null,
      });
    }
    const capacityById = new Map<number, number | null>();
    for (const row of capacityRows) capacityById.set(row.id, row.capacity);
    for (const id of input.asistoIds) {
      const found: LiveCounts = counts.get(id) ?? { going: 0, waiting: 0 };
      numbers.set(id, {
        going: found.going,
        waiting: found.waiting,
        capacity: capacityById.get(id) ?? null,
      });
    }
    return numbers;
  }

  /**
   * Hasta 6 caras de quienes van de cada par, con las reglas de visibilidad de
   * quien mira. Los "Asisto" salen todos de una sola lectura
   * (`loadEncuentroFacesBatch`); cada reservable pide su lista a Reservas.
   */
  private async loadFaces(
    ctx: TenantContext,
    viewer: ViewerRow,
    state: ViewerCommunityState,
    pairs: readonly ViewPair[],
    now: Date,
  ): Promise<Map<number, FacesResult>> {
    const result = new Map<number, FacesResult>();

    const asisto = pairs.filter(
      ({ group }) => group.signupMode !== "reservable",
    );
    const batch = await loadEncuentroFacesBatch(
      this.fastify,
      ctx,
      viewer.userId,
      asisto.map(({ encuentro }) => ({
        encuentroId: encuentro.id,
        todayLocal: todayInTz(encuentro.timezone, now),
      })),
      { limit: FACES_LIMIT, state },
    );
    for (const { encuentro } of asisto) {
      result.set(encuentro.id, {
        faces: (batch.get(encuentro.id) ?? []).map(toFace),
        listAvailable: true,
      });
    }

    for (const { encuentro, group } of pairs) {
      if (group.signupMode !== "reservable") continue;
      result.set(
        encuentro.id,
        await this.reservableFaces(
          ctx,
          viewer,
          encuentro,
          group.scheduleId,
          now,
        ),
      );
    }
    return result;
  }

  /** Caras de un reservable: la lista de Reservas, solo dentro de la ventana (DP-22). */
  private async reservableFaces(
    ctx: TenantContext,
    viewer: ViewerRow,
    encuentro: EncuentroRow,
    scheduleId: number | null,
    now: Date,
  ): Promise<FacesResult> {
    const today = todayInTz(encuentro.timezone, now);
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
