// Module: encuentros — servicio del admin: alta y lectura (fase 219, plan 04)
//
// Gerencia crea un encuentro con 1 a 6 fechas elegidas a mano (D-29): un grupo
// (`encuentro_grupos`) y una fila de `encuentros` por fecha. Un encuentro puede
// ser "Asisto" (el alumno toca y listo) o reservable (atado a un horario de
// Reservas). Acá también viven las lecturas del calendario del admin.
//
// Decisiones que implementa:
// - D-03: el lugar es una sede del gimnasio O un texto escrito; un texto no crea sedes.
// - D-05: en modo "Asisto" un domingo es una fecha válida.
// - 221 D-22: un encuentro es para todas las sedes de su país: no hay sedes
//   convocadas (un pedido viejo que las mande se acepta y se ignora).
// - D-16 / D-27: Aura por anotarse de 0 a 5 (el admin siempre lo manda).
// - D-18 / D-28: un reservable toma hora y lugar del horario, sin cupo propio y
//   con Aura 0; cada fecha cae el día de la semana del horario.
// - 221 DP-12: el admin_sede ve los encuentros cuyo lugar es una de sus sedes o
//   que son de su país; sin ninguna sede asignada no ve ninguno.
// - DP-39: una portada con foto solo se acepta si es del R2 propio.
// - DP-45 / DP-46: los números de un reservable salen de Reservas, en una consulta
//   agrupada, y el detalle trae el día de la semana del horario.
// - D-08 / D-15: no toca actividades especiales, pases ni asistencia.

import { and, asc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import * as schema from "../../db/schema";
import type {
  EncuentroGrupoRow,
  EncuentroRow,
} from "../../db/schema/encuentros";
import { AuraService } from "../aura/service";
import { assertBranchesBelongToTenant } from "../communications/branch-scope";
import { resolveEffectiveCapacity } from "../scheduling/capacity";
import { readAffectedRows } from "../shared/affected-rows";
import { enforcedBranchIds } from "../shared/branch-access";
import type { CountryScope } from "../shared/country-scope";
import { addDays, todayInTz } from "../shared/date-utils";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../shared/errors";
import { isModuleEnabled } from "../shared/module-flags";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { getR2PublicBase } from "../shared/video-url";
import { getConsentCutoff } from "../scheduling/community-consent";
import { isGoerShown, loadEncuentroGoers } from "./attendees";
import {
  notifyEncuentroCancelled,
  notifyEncuentroChange,
  notifyPromoted,
} from "./notices";
import { promoteEncuentroWaitlist } from "./signup-service";
import {
  activeDatesByGroup,
  activeGroupSize,
  branchInfo,
  liveCountsByEncuentro,
  countryTimezone,
  loadEncuentroWithGroup,
  reservableSlotCounts,
  resolveEncuentroTimezone,
  slotKey,
  type BranchInfo,
  type DbOrTx,
  type GroupDate,
  type LiveCounts,
  type SlotCounts,
} from "./queries";
import {
  ADMIN_RANGE_MAX_DAYS,
  AURA_MAX,
  AURA_MIN,
  CAPACITY_MAX,
  COVER_KEYS,
  MAX_DATES_PER_GROUP,
  PUSH_BODY_MAX,
  PUSH_TITLE_MAX,
  diffChangedFields,
  hasStarted,
  isOwnCoverUrl,
  mergeChangedFields,
  placeLabel,
  resolveEncuentroCountry,
  startInstant,
  validateEncuentroDates,
  validateTimes,
  type CoverKey,
  type EncuentroMode,
} from "./rules";
import type {
  AdminEncuentroDetail,
  AdminEncuentroSummary,
  AdminAttendeesView,
  AdminCancelResult,
  AdminScheduleOption,
  CreateEncuentroBody,
  UpdateEncuentroBody,
} from "./schemas";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_COVER_KEY: CoverKey = "luces";

export interface EncuentroRowWithGroup {
  encuentro: EncuentroRow;
  group: EncuentroGrupoRow;
}

/** `YYYY-MM-DD` que existe de verdad en el calendario (no "2026-02-31"). */
export function isRealDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const parsed = new Date(value + "T12:00:00Z");
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

/** Texto propio de un aviso: el del PATCH si lo trae (`null` incluido), si no el que ya tenía el grupo. */
function ownText(
  patched: string | null | undefined,
  current: string | null,
): string | null {
  return patched === undefined ? current : patched;
}

/** Texto recortado; vacío pasa a `null`. */
function cleanOptional(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

/**
 * Texto propio de un aviso push (mig 0374): recortado, vacío pasa a `null` y
 * `null` significa "texto automático". Única función de alta y edición.
 */
export function cleanPushText(
  value: string | null | undefined,
  max: number,
): string | null {
  const text = cleanOptional(value);
  if (text !== null && text.length > max) {
    throw new BadRequestError(
      `El texto del aviso es demasiado largo (hasta ${max} letras).`,
    );
  }
  return text;
}

/** Título propio de un aviso: hasta {@link PUSH_TITLE_MAX} letras, vacío = automático. */
export function cleanPushTitle(value: string | null | undefined) {
  return cleanPushText(value, PUSH_TITLE_MAX);
}

/** Cuerpo propio de un aviso: hasta {@link PUSH_BODY_MAX} letras, vacío = automático. */
export function cleanPushBody(value: string | null | undefined) {
  return cleanPushText(value, PUSH_BODY_MAX);
}

/** Título del encuentro: de 1 a 80 letras. */
function cleanTitle(value: string): string {
  const title = value.trim();
  if (title.length < 1 || title.length > 80) {
    throw new BadRequestError("Escribí el título (hasta 80 letras).");
  }
  return title;
}

/** Descripción del encuentro: de 1 a 600 letras. */
function cleanDescription(value: string): string {
  const description = value.trim();
  if (description.length < 1 || description.length > 600) {
    throw new BadRequestError("Escribí la descripción (hasta 600 letras).");
  }
  return description;
}

/** "Qué llevar": opcional, hasta 200 letras. */
function cleanWhatToBring(value: string | null | undefined): string | null {
  const whatToBring = cleanOptional(value);
  if (whatToBring !== null && whatToBring.length > 200) {
    throw new BadRequestError("Lo que hay que llevar es demasiado largo.");
  }
  return whatToBring;
}

/** Enlace externo: opcional, solo https, hasta 500 y una URL de verdad. */
export function cleanLinkUrl(value: string | null | undefined): string | null {
  const url = cleanOptional(value);
  if (url === null) return null;
  if (url.length > 500) {
    throw new BadRequestError("El enlace es demasiado largo.");
  }
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    parsed = null;
  }
  if (
    parsed === null ||
    parsed.protocol !== "https:" ||
    !/^https:\/\//i.test(url) ||
    parsed.hostname === ""
  ) {
    throw new BadRequestError(
      "El enlace tiene que ser una dirección que empiece con https://.",
    );
  }
  return url;
}

/**
 * Texto de un botón (el del enlace o el de anotarse): opcional, hasta 40 letras.
 * Vacío o solo espacios queda en `null` (el texto por defecto).
 */
export function cleanButtonLabel(
  value: string | null | undefined,
): string | null {
  const label = cleanOptional(value);
  if (label !== null && label.length > 40) {
    throw new BadRequestError("El texto del botón es demasiado largo.");
  }
  return label;
}

/**
 * "Mostrar cuántos van" solo existe sin cupo: con cupo (propio o, en un
 * reservable, el del horario) el número se ve siempre y se guarda `true`.
 */
export function normalizeShowGoingCount(
  requested: boolean | undefined,
  capacity: number | null,
  mode: EncuentroMode,
): boolean {
  if (capacity !== null || mode === "reservable") return true;
  return requested ?? true;
}

/** Cupo de un encuentro "Asisto": entero de 1 a 999. */
function cleanCapacity(value: number): number {
  if (!Number.isInteger(value) || value < 1 || value > CAPACITY_MAX) {
    throw new BadRequestError("El cupo tiene que ser de al menos 1.");
  }
  return value;
}

/** Portada (DP-39): un dibujo de la app o una foto del R2 propio. */
function resolveCover(
  kind: "dibujo" | "foto",
  key: string | null | undefined,
  url: string | null | undefined,
): { coverKey: string | null; coverUrl: string | null } {
  if (kind === "dibujo") {
    const resolved = cleanOptional(key) ?? DEFAULT_COVER_KEY;
    if (!(COVER_KEYS as readonly string[]).includes(resolved)) {
      throw new BadRequestError("Ese dibujo de portada no existe.");
    }
    return { coverKey: resolved, coverUrl: null };
  }
  const cleaned = cleanOptional(url);
  if (cleaned === null || !isOwnCoverUrl(cleaned, getR2PublicBase())) {
    throw new BadRequestError("La foto tiene que subirse desde el editor.");
  }
  return { coverKey: null, coverUrl: cleaned };
}

/**
 * Quién ve y toca una fecha en el panel (221 DP-12 y CR-01). Orden:
 * 1. el dueño ve todo (su `?country=` es un filtro de pantalla, no un permiso);
 * 2. sin recorte por sede (`enforced` nulo, rol `admin`) ve solo su país, y sin
 *    país resuelto no ve nada (mismo criterio que `canAccessBranch`);
 * 3. con recorte, una lista de sedes VACÍA significa "no ve nada" y se resuelve
 *    ANTES de mirar el país (si no, un administrador de sede sin sedes asignadas
 *    vería, con los nombres completos de los anotados, todo su país);
 * 4. con sedes, ve la fecha si su lugar es una de ellas o si es de su país.
 */
export function visibleToScope(
  row: { country: string; branchId: number | null },
  scope: {
    enforced: readonly number[] | null;
    country: string | null;
    isOwner: boolean;
  },
): boolean {
  if (scope.isOwner) return true;
  if (scope.enforced === null) {
    return scope.country !== null && row.country === scope.country;
  }
  if (scope.enforced.length === 0) return false;
  if (row.branchId !== null && scope.enforced.includes(row.branchId)) {
    return true;
  }
  return scope.country !== null && row.country === scope.country;
}

interface ScheduleRow {
  id: number;
  branchId: number;
  dayOfWeek: number;
  startTime: string;
}

export class EncuentrosAdminService {
  constructor(private readonly fastify: FastifyInstance) {}

  private get db() {
    return this.fastify.db;
  }

  /** Lo que ve quien pide el panel: ver `visibleToScope` (221 DP-12). */
  private canSee(
    row: Pick<EncuentroRow, "country" | "branchId">,
    scope: CountryScope,
  ): boolean {
    return visibleToScope(row, {
      enforced: enforcedBranchIds(scope),
      country: scope.country,
      isOwner: scope.isOwner,
    });
  }

  // ── Alta ──

  /**
   * Crea el grupo y una fecha por cada día elegido. Todo o nada: ante cualquier
   * 400 no se guarda nada.
   */
  async createGroup(
    ctx: TenantContext,
    userId: number,
    body: CreateEncuentroBody,
    actor: { country: string | null; isOwner: boolean },
    now: Date = new Date(),
  ): Promise<{ groupId: number; encuentroIds: number[] }> {
    const title = cleanTitle(body.title);
    const description = cleanDescription(body.description);
    const whatToBring = cleanWhatToBring(body.whatToBring);
    const linkUrl = cleanLinkUrl(body.linkUrl);
    const linkLabel = cleanButtonLabel(body.linkLabel);
    const goingLabel = cleanButtonLabel(body.goingLabel);
    if (
      !Number.isInteger(body.auraAmount) ||
      body.auraAmount < AURA_MIN ||
      body.auraAmount > AURA_MAX
    ) {
      throw new BadRequestError("El Aura por anotarse va de 0 a 5.");
    }

    const mode = body.mode;
    let startTime = body.startTime;
    let arrivalTime = cleanOptional(body.arrivalTime);
    let placeBranchId: number | null = null;
    let placeName: string | null = null;
    let placeAddress: string | null = null;
    let capacity: number | null = null;
    let auraAmount = body.auraAmount;
    let scheduleId: number | null = null;
    let scheduleDayOfWeek: number | null = null;

    if (mode === "reservable") {
      // D-28: hora y lugar son los del horario; sin cupo propio ni Aura.
      if (body.scheduleId === undefined || body.scheduleId === null) {
        throw new BadRequestError("Elegí el horario de Reservas.");
      }
      const schedule = await this.loadReservableSchedule(ctx, body.scheduleId);
      if (!schedule) {
        throw new BadRequestError("Ese horario no está disponible.");
      }
      scheduleId = schedule.id;
      scheduleDayOfWeek = schedule.dayOfWeek;
      startTime = schedule.startTime;
      placeBranchId = schedule.branchId;
      arrivalTime = null;
      capacity = null;
      auraAmount = 0;
    } else {
      if (body.capacity !== undefined && body.capacity !== null) {
        capacity = cleanCapacity(body.capacity);
      }
      // D-03: una sede del gimnasio O un texto escrito.
      const place = await this.resolvePlace(ctx, {
        placeBranchId: body.placeBranchId ?? null,
        placeName: body.placeName ?? null,
        placeAddress: body.placeAddress ?? null,
      });
      placeBranchId = place.branchId;
      placeName = place.name;
      placeAddress = place.address;
    }

    const timesError = validateTimes(startTime, arrivalTime);
    if (timesError) throw new BadRequestError(timesError);

    const showGoingCount = normalizeShowGoingCount(
      body.showGoingCount,
      capacity,
      mode,
    );

    const info = await branchInfo(
      this.db,
      ctx,
      placeBranchId === null ? [] : [placeBranchId],
    );

    // D-22 / DP-11: el país sale del lugar, del pedido o de quien crea.
    const resolvedCountry = resolveEncuentroCountry({
      placeCountry:
        placeBranchId === null
          ? null
          : (info.get(placeBranchId)?.country ?? null),
      bodyCountry: body.country ?? null,
      actorCountry: actor.country,
      actorIsOwner: actor.isOwner,
    });
    if (!resolvedCountry.ok) {
      if (resolvedCountry.reason === "ajeno") {
        throw new ForbiddenError("No podés crear un encuentro para otro país.");
      }
      throw new BadRequestError("Elegí el país del encuentro.");
    }
    const country = resolvedCountry.country;

    // 221 D-22: zona de la sede del lugar o, en "otro lugar", la de su país.
    const timezone = resolveEncuentroTimezone(
      placeBranchId,
      await countryTimezone(this.db, ctx, country),
      info,
    );

    const dates = [...body.dates];
    if (dates.some((d) => !isRealDate(d))) {
      throw new BadRequestError("Hay una fecha que no existe.");
    }
    const datesError = validateEncuentroDates({
      dates,
      today: todayInTz(timezone, now),
      mode,
      scheduleDayOfWeek,
    });
    if (datesError) throw new BadRequestError(datesError);
    if (dates.some((d) => startInstant(d, startTime, timezone) <= now)) {
      throw new BadRequestError("La fecha y hora ya pasaron.");
    }
    dates.sort();

    // Portada (DP-39).
    const { coverKey, coverUrl } = resolveCover(
      body.coverKind,
      body.coverKey,
      body.coverUrl,
    );

    // Textos propios de los avisos (mig 0374). El de publicación solo cuenta si
    // se avisa al publicar, y los de último llamado y recordatorio solo en
    // "Asisto" (un reservable los recuerda Reservas): fuera de eso se guarda NULL.
    const publishPushTitle = body.notifyOnPublish
      ? cleanPushTitle(body.publishPushTitle)
      : null;
    const publishPushBody = body.notifyOnPublish
      ? cleanPushBody(body.publishPushBody)
      : null;
    const isAsisto = mode === "asisto";
    const lastCallPushTitle = isAsisto
      ? cleanPushTitle(body.lastCallPushTitle)
      : null;
    const lastCallPushBody = isAsisto
      ? cleanPushBody(body.lastCallPushBody)
      : null;
    const reminderPushTitle = isAsisto
      ? cleanPushTitle(body.reminderPushTitle)
      : null;
    const reminderPushBody = isAsisto
      ? cleanPushBody(body.reminderPushBody)
      : null;
    // Mig 0380: cambio, cancelación y "conseguiste lugar", también solo en "Asisto".
    const changePushTitle = isAsisto
      ? cleanPushTitle(body.changePushTitle)
      : null;
    const changePushBody = isAsisto ? cleanPushBody(body.changePushBody) : null;
    const cancelPushTitle = isAsisto
      ? cleanPushTitle(body.cancelPushTitle)
      : null;
    const cancelPushBody = isAsisto ? cleanPushBody(body.cancelPushBody) : null;
    const promotedPushTitle = isAsisto
      ? cleanPushTitle(body.promotedPushTitle)
      : null;
    const promotedPushBody = isAsisto
      ? cleanPushBody(body.promotedPushBody)
      : null;

    return this.db.transaction(async (tx) => {
      const [groupResult] = await tx.insert(schema.encuentroGrupos).values(
        tenantValues(ctx, {
          signupMode: mode,
          scheduleId,
          auraAmount,
          whoCanJoin: body.whoCanJoin,
          notifyOnPublish: body.notifyOnPublish,
          publishPushTitle,
          publishPushBody,
          lastCallPushTitle,
          lastCallPushBody,
          reminderPushTitle,
          reminderPushBody,
          changePushTitle,
          changePushBody,
          cancelPushTitle,
          cancelPushBody,
          promotedPushTitle,
          promotedPushBody,
          createdBy: userId,
        }),
      );
      const groupId = groupResult.insertId;

      const encuentroIds: number[] = [];
      for (const date of dates) {
        const [result] = await tx.insert(schema.encuentros).values(
          tenantValues(ctx, {
            groupId,
            title,
            description,
            whatToBring,
            linkUrl,
            linkLabel,
            linkPremium: body.linkPremium ?? false,
            linkReplacesGoing: body.linkReplacesGoing ?? false,
            goingLabel,
            coverKind: body.coverKind,
            coverKey,
            coverUrl,
            encuentroDate: date,
            startTime,
            arrivalTime,
            branchId: placeBranchId,
            placeName,
            placeAddress,
            capacity,
            showGoingCount,
            // Ya no se usa para decidir nada (221 D-22): la columna se conserva.
            scopeBranchIds: [],
            country,
            timezone,
            createdBy: userId,
          }),
        );
        encuentroIds.push(result.insertId);
      }
      // Publicado desde un borrador: se borra en la misma transacción. Si ya no
      // existe (otro admin lo borró) no pasa nada, el alta sigue.
      if (body.draftId !== undefined) {
        await tx
          .delete(schema.encuentroBorradores)
          .where(
            and(
              tenantWhere(schema.encuentroBorradores, ctx),
              eq(schema.encuentroBorradores.id, body.draftId),
            ),
          );
      }
      return { groupId, encuentroIds };
    });
  }

  /** El horario de Reservas elegible para un reservable, o `null` si no sirve. */
  private async loadReservableSchedule(
    ctx: TenantContext,
    scheduleId: number,
  ): Promise<ScheduleRow | null> {
    const [row] = await this.db
      .select({
        id: schema.schedules.id,
        branchId: schema.schedules.branchId,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
      })
      .from(schema.schedules)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.schedules.branchId),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      )
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
          eq(schema.schedules.isActive, true),
          isNull(schema.schedules.deletedFrom),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  /** Lugar (D-03): una sede del gimnasio O un texto escrito; el texto no crea sedes. */
  private async resolvePlace(
    ctx: TenantContext,
    input: {
      placeBranchId: number | null;
      placeName: string | null;
      placeAddress: string | null;
    },
  ): Promise<{
    branchId: number | null;
    name: string | null;
    address: string | null;
  }> {
    if (input.placeBranchId !== null) {
      await assertBranchesBelongToTenant(this.db, ctx, [input.placeBranchId]);
      return { branchId: input.placeBranchId, name: null, address: null };
    }
    const name = cleanOptional(input.placeName);
    if (name === null) throw new BadRequestError("Escribí el lugar.");
    if (name.length > 80) {
      throw new BadRequestError("El lugar es demasiado largo.");
    }
    const address = cleanOptional(input.placeAddress);
    if (address !== null && address.length > 120) {
      throw new BadRequestError("La dirección es demasiado larga.");
    }
    return { branchId: null, name, address };
  }

  /** Día de la semana (1..6) del horario de un reservable; `null` sin horario. */
  private async scheduleDayOfWeek(
    db: DbOrTx,
    ctx: TenantContext,
    scheduleId: number | null,
  ): Promise<number | null> {
    if (scheduleId === null) return null;
    const [row] = await db
      .select({ dayOfWeek: schema.schedules.dayOfWeek })
      .from(schema.schedules)
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      )
      .limit(1);
    return row?.dayOfWeek ?? null;
  }

  /** Alumnos con inscripción viva (anotados y lista de espera), cuentas borradas fuera. */
  private async liveRecipients(
    db: DbOrTx,
    ctx: TenantContext,
    encuentroId: number,
  ): Promise<number[]> {
    const rows = await db
      .select({ userId: schema.encuentroInscripciones.userId })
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
          eq(schema.encuentroInscripciones.encuentroId, encuentroId),
          inArray(schema.encuentroInscripciones.status, ["asiste", "espera"]),
          isNull(schema.users.deletedAt),
        ),
      )
      .orderBy(asc(schema.encuentroInscripciones.id));
    return rows.map((r) => r.userId);
  }

  // ── Edición ──

  /**
   * Edita UNA fecha (D-29). Reglas: no se toca el modo, el horario, el Aura ni
   * "quién puede anotarse" (DP-36); el cupo no baja de los anotados; las
   * sedes convocadas de un panel viejo se ignoran; en un reservable la hora, el
   * lugar y el cupo son los del horario y la fecha cae el día del horario. Si el cupo sube o se quita, entra
   * la lista de espera en la misma transacción (DP-19). Los anotados reciben el
   * aviso de cambio DESPUÉS del commit (DP-28).
   */
  async updateEncuentro(
    ctx: TenantContext,
    scope: CountryScope,
    id: number,
    body: UpdateEncuentroBody,
    now: Date = new Date(),
  ): Promise<AdminEncuentroDetail> {
    const auraOn = await isModuleEnabled(
      ctx.tenantId,
      "templo-gamification",
      this.db,
    );
    const aura = new AuraService(this.db);

    const outcome = await this.db.transaction(async (tx) => {
      // El bloqueo va PRIMERO (la primera lectura común fija la foto REPEATABLE READ).
      const loaded = await loadEncuentroWithGroup(tx, ctx, id, {
        forUpdate: true,
      });
      if (!loaded || !this.canSee(loaded.encuentro, scope)) {
        throw new NotFoundError("No encontramos ese encuentro.");
      }
      const { encuentro: e, group: g } = loaded;
      if (e.status === "cancelado") {
        throw new BadRequestError("Una fecha cancelada no se edita.");
      }
      if (hasStarted(now, e.encuentroDate, e.startTime, e.timezone)) {
        throw new BadRequestError("El encuentro ya empezó.");
      }
      // 221 D-22: `scopeBranchIds` de un panel viejo no cuenta como cambio.
      const provided = Object.entries(body).some(
        ([key, value]) => key !== "scopeBranchIds" && value !== undefined,
      );
      if (!provided) throw new BadRequestError("No hay nada para cambiar.");

      const mode = g.signupMode;
      let changes: Partial<typeof schema.encuentros.$inferInsert> = {};

      if (body.title !== undefined) changes.title = cleanTitle(body.title);
      if (body.description !== undefined) {
        changes.description = cleanDescription(body.description);
      }
      if (body.whatToBring !== undefined) {
        changes.whatToBring = cleanWhatToBring(body.whatToBring);
      }
      if (body.linkUrl !== undefined) {
        changes.linkUrl = cleanLinkUrl(body.linkUrl);
      }
      if (body.linkLabel !== undefined) {
        changes.linkLabel = cleanButtonLabel(body.linkLabel);
      }
      if (body.linkPremium !== undefined) {
        changes.linkPremium = body.linkPremium;
      }
      if (body.linkReplacesGoing !== undefined) {
        changes.linkReplacesGoing = body.linkReplacesGoing;
      }
      if (body.goingLabel !== undefined) {
        changes.goingLabel = cleanButtonLabel(body.goingLabel);
      }
      if (
        body.coverKind !== undefined ||
        body.coverKey !== undefined ||
        body.coverUrl !== undefined
      ) {
        const kind = body.coverKind ?? e.coverKind;
        const cover = resolveCover(
          kind,
          body.coverKey !== undefined ? body.coverKey : e.coverKey,
          body.coverUrl !== undefined ? body.coverUrl : e.coverUrl,
        );
        changes.coverKind = kind;
        changes.coverKey = cover.coverKey;
        changes.coverUrl = cover.coverUrl;
      }

      // Hora, lugar y cupo.
      let startTime = e.startTime;
      let branchId = e.branchId;
      let placeName = e.placeName;
      let placeAddress = e.placeAddress;
      let timezone = e.timezone;
      let capacity = e.capacity;
      const touchesPlace =
        body.placeBranchId !== undefined ||
        body.placeName !== undefined ||
        body.placeAddress !== undefined;
      const touchesTimeOrCapacity =
        body.startTime !== undefined ||
        body.arrivalTime !== undefined ||
        body.capacity !== undefined;
      if (mode === "reservable") {
        if (touchesPlace || touchesTimeOrCapacity) {
          throw new BadRequestError(
            "En un reservable la hora, el lugar y el cupo son los del horario.",
          );
        }
      } else {
        if (body.startTime !== undefined || body.arrivalTime !== undefined) {
          startTime = body.startTime ?? e.startTime;
          const arrival =
            body.arrivalTime !== undefined
              ? cleanOptional(body.arrivalTime)
              : e.arrivalTime;
          const timesError = validateTimes(startTime, arrival);
          if (timesError) throw new BadRequestError(timesError);
          changes.startTime = startTime;
          changes.arrivalTime = arrival;
        }
        if (touchesPlace) {
          const place = await this.resolvePlace(ctx, {
            placeBranchId:
              body.placeBranchId !== undefined
                ? body.placeBranchId
                : body.placeName !== undefined && body.placeName !== null
                  ? null
                  : e.branchId,
            placeName:
              body.placeName !== undefined ? body.placeName : e.placeName,
            placeAddress:
              body.placeAddress !== undefined
                ? body.placeAddress
                : e.placeAddress,
          });
          branchId = place.branchId;
          placeName = place.name;
          placeAddress = place.address;
          changes.branchId = branchId;
          changes.placeName = placeName;
          changes.placeAddress = placeAddress;
          const info = await branchInfo(
            tx,
            ctx,
            branchId === null ? [] : [branchId],
          );
          // D-22: el país no se edita, así que el lugar tiene que ser del mismo.
          if (branchId !== null) {
            const placeCountry = info.get(branchId)?.country ?? null;
            if (placeCountry !== e.country) {
              throw new BadRequestError(
                "El lugar tiene que ser del mismo país del encuentro.",
              );
            }
          }
          timezone = resolveEncuentroTimezone(
            branchId,
            await countryTimezone(tx, ctx, e.country),
            info,
          );
          changes.timezone = timezone;
        }
        if (body.capacity !== undefined) {
          const wanted =
            body.capacity === null ? null : cleanCapacity(body.capacity);
          const going =
            (await liveCountsByEncuentro(tx, ctx, [e.id])).get(e.id)?.going ??
            0;
          if (wanted !== null && wanted < going) {
            throw new BadRequestError(
              `Ya hay ${going} anotados: el cupo no puede ser menor.`,
            );
          }
          capacity = wanted;
          changes.capacity = capacity;
        }
      }

      // "Mostrar cuántos van": con cupo (el que quedó tras este cambio) siempre true.
      if (body.showGoingCount !== undefined || body.capacity !== undefined) {
        changes.showGoingCount = normalizeShowGoingCount(
          body.showGoingCount ?? e.showGoingCount,
          capacity,
          mode,
        );
      }

      // Fecha.
      let date = e.encuentroDate;
      if (body.date !== undefined && body.date !== e.encuentroDate) {
        if (!isRealDate(body.date)) {
          throw new BadRequestError("Hay una fecha que no existe.");
        }
        const datesError = validateEncuentroDates({
          dates: [body.date],
          today: todayInTz(timezone, now),
          mode,
          scheduleDayOfWeek:
            mode === "reservable"
              ? await this.scheduleDayOfWeek(tx, ctx, g.scheduleId)
              : null,
        });
        if (datesError) throw new BadRequestError(datesError);
        const siblings = await activeDatesByGroup(tx, ctx, [g.id]);
        if (
          (siblings.get(g.id) ?? []).some(
            (d) =>
              d.id !== e.id && d.status === "activo" && d.date === body.date,
          )
        ) {
          throw new BadRequestError("Esa fecha ya está cargada.");
        }
        if (mode === "reservable" && g.scheduleId !== null) {
          const counts = (
            await reservableSlotCounts(tx, ctx, [
              { scheduleId: g.scheduleId, date: e.encuentroDate },
            ])
          ).get(slotKey(g.scheduleId, e.encuentroDate));
          if ((counts?.going ?? 0) + (counts?.waiting ?? 0) > 0) {
            throw new BadRequestError(
              "Ya hay reservas en esa fecha: no se puede mover.",
            );
          }
        }
        date = body.date;
        changes.encuentroDate = date;
      }
      if (
        (changes.encuentroDate !== undefined ||
          changes.startTime !== undefined ||
          changes.timezone !== undefined) &&
        startInstant(date, startTime, timezone) <= now
      ) {
        throw new BadRequestError("La fecha y hora ya pasaron.");
      }

      // Marca de cambio (DP-31) y avisos pendientes (DP-29).
      const diff = diffChangedFields(
        {
          date: e.encuentroDate,
          startTime: e.startTime,
          branchId: e.branchId,
          placeName: e.placeName,
          placeAddress: e.placeAddress,
        },
        { date, startTime, branchId, placeName, placeAddress },
      );
      const info = await branchInfo(
        tx,
        ctx,
        [e.branchId, branchId].flatMap((b) => (b === null ? [] : [b])),
      );
      if (diff.length > 0) {
        changes.changedFields = mergeChangedFields(e.changedFields, diff);
        changes.changedAt = now;
        if (diff.includes("lugar")) {
          const previous = placeLabel({
            branchName:
              e.branchId === null ? null : (info.get(e.branchId)?.name ?? null),
            placeName: e.placeName,
          });
          changes.previousPlace = previous === "" ? null : previous;
        }
        if (diff.includes("fecha") || diff.includes("hora")) {
          changes = {
            ...changes,
            reminderQueuedAt: null,
            lastCallQueuedAt: null,
          };
        }
      }

      // Textos propios del último llamado y del recordatorio: viven en el GRUPO y
      // valen para todas sus fechas. Si el aviso ya salió, el cambio no lo alcanza.
      const groupChanges: Partial<typeof schema.encuentroGrupos.$inferInsert> =
        {};
      if (body.lastCallPushTitle !== undefined) {
        groupChanges.lastCallPushTitle = cleanPushTitle(body.lastCallPushTitle);
      }
      if (body.lastCallPushBody !== undefined) {
        groupChanges.lastCallPushBody = cleanPushBody(body.lastCallPushBody);
      }
      if (body.reminderPushTitle !== undefined) {
        groupChanges.reminderPushTitle = cleanPushTitle(body.reminderPushTitle);
      }
      if (body.reminderPushBody !== undefined) {
        groupChanges.reminderPushBody = cleanPushBody(body.reminderPushBody);
      }
      // Cambio, cancelación y "conseguiste lugar" (mig 0380): salen cada vez que
      // ocurre el hecho, así que un texto nuevo vale ya para los avisos de este mismo PATCH.
      if (body.changePushTitle !== undefined) {
        groupChanges.changePushTitle = cleanPushTitle(body.changePushTitle);
      }
      if (body.changePushBody !== undefined) {
        groupChanges.changePushBody = cleanPushBody(body.changePushBody);
      }
      if (body.cancelPushTitle !== undefined) {
        groupChanges.cancelPushTitle = cleanPushTitle(body.cancelPushTitle);
      }
      if (body.cancelPushBody !== undefined) {
        groupChanges.cancelPushBody = cleanPushBody(body.cancelPushBody);
      }
      if (body.promotedPushTitle !== undefined) {
        groupChanges.promotedPushTitle = cleanPushTitle(body.promotedPushTitle);
      }
      if (body.promotedPushBody !== undefined) {
        groupChanges.promotedPushBody = cleanPushBody(body.promotedPushBody);
      }
      if (
        mode === "reservable" &&
        Object.values(groupChanges).some((value) => value !== null)
      ) {
        throw new BadRequestError(
          "En un reservable los avisos del encuentro los maneja Reservas.",
        );
      }
      if (Object.keys(groupChanges).length > 0) {
        await tx
          .update(schema.encuentroGrupos)
          .set(groupChanges)
          .where(
            and(
              tenantWhere(schema.encuentroGrupos, ctx),
              eq(schema.encuentroGrupos.id, g.id),
            ),
          );
      }

      // Un cuerpo que repite lo que ya está (por ejemplo la misma fecha) no deja nada para escribir.
      if (Object.keys(changes).length > 0) {
        await tx
          .update(schema.encuentros)
          .set(changes)
          .where(
            and(
              tenantWhere(schema.encuentros, ctx),
              eq(schema.encuentros.id, e.id),
            ),
          );
      }

      // Textos propios con los que salen los avisos de ESTE PATCH: los que ya
      // tenía el grupo, o los nuevos si el mismo PATCH los trae.
      const changeOwn = {
        title: ownText(groupChanges.changePushTitle, g.changePushTitle),
        body: ownText(groupChanges.changePushBody, g.changePushBody),
      };
      const promotedOwn = {
        title: ownText(groupChanges.promotedPushTitle, g.promotedPushTitle),
        body: ownText(groupChanges.promotedPushBody, g.promotedPushBody),
      };

      // DP-19: con más lugar (o sin cupo) entra la lista de espera, en orden.
      let promoted: Array<{ inscripcionId: number; userId: number }> = [];
      if (mode === "asisto" && body.capacity !== undefined) {
        promoted = await promoteEncuentroWaitlist(tx, ctx, aura, {
          encuentro: { ...e, capacity },
          group: g,
          auraOn,
          now,
        });
      }

      const recipients =
        diff.length > 0 && mode === "asisto"
          ? await this.liveRecipients(tx, ctx, e.id)
          : [];
      const title = changes.title ?? e.title;
      return {
        diff,
        recipients,
        promoted,
        changeOwn,
        promotedOwn,
        title,
        date,
        startTime,
        place: placeLabel({
          branchName:
            branchId === null ? null : (info.get(branchId)?.name ?? null),
          placeName,
        }),
      };
    });

    // Avisos DESPUÉS del commit: su error solo se loguea (T-219-32).
    if (outcome.diff.length > 0) {
      await notifyEncuentroChange(
        this.fastify,
        ctx,
        {
          encuentroId: id,
          title: outcome.title,
          fields: outcome.diff,
          placeLabel: outcome.place,
          startTime: outcome.startTime,
          date: outcome.date,
          own: outcome.changeOwn,
        },
        outcome.recipients,
      );
    }
    for (const person of outcome.promoted) {
      await notifyPromoted(this.fastify, ctx, {
        userId: person.userId,
        inscripcionId: person.inscripcionId,
        encuentroId: id,
        title: outcome.title,
        date: outcome.date,
        own: outcome.promotedOwn,
      });
    }

    const fresh = await loadEncuentroWithGroup(this.db, ctx, id);
    if (!fresh) throw new NotFoundError("No encontramos ese encuentro.");
    return this.buildDetail(ctx, fresh);
  }

  /**
   * Cancela UNA fecha (D-29). No toca inscripciones ni Aura (UI-SPEC decisión 7):
   * los anotados conservan lo ganado y reciben el aviso.
   */
  async cancelEncuentro(
    ctx: TenantContext,
    scope: CountryScope,
    id: number,
    now: Date = new Date(),
  ): Promise<AdminCancelResult> {
    const loaded = await loadEncuentroWithGroup(this.db, ctx, id);
    if (!loaded || !this.canSee(loaded.encuentro, scope)) {
      throw new NotFoundError("No encontramos ese encuentro.");
    }
    const { encuentro: e, group: g } = loaded;
    if (e.status === "cancelado") {
      throw new BadRequestError("Esa fecha ya estaba cancelada.");
    }
    if (hasStarted(now, e.encuentroDate, e.startTime, e.timezone)) {
      throw new BadRequestError("El encuentro ya empezó.");
    }

    // CAS: solo gana quien encuentra la fecha todavía activa.
    const updated = await this.db
      .update(schema.encuentros)
      .set({ status: "cancelado", cancelledAt: now })
      .where(
        and(
          tenantWhere(schema.encuentros, ctx),
          eq(schema.encuentros.id, e.id),
          eq(schema.encuentros.status, "activo"),
        ),
      );
    if (readAffectedRows(updated) === 0) {
      throw new BadRequestError("Esa fecha ya estaba cancelada.");
    }

    // En un reservable las personas están en Reservas, no en inscripciones.
    const recipients =
      g.signupMode === "asisto"
        ? await this.liveRecipients(this.db, ctx, e.id)
        : [];
    const notified = await notifyEncuentroCancelled(
      this.fastify,
      ctx,
      {
        encuentroId: e.id,
        title: e.title,
        date: e.encuentroDate,
        own: { title: g.cancelPushTitle, body: g.cancelPushBody },
      },
      recipients,
    );
    return { id: e.id, status: "cancelado", notified };
  }

  /**
   * Suma fechas a un grupo copiando la fecha `id` (UI-SPEC decisión 8). No manda
   * aviso de publicación y respeta el tope de 6 fechas activas (DP-35).
   */
  async addDates(
    ctx: TenantContext,
    scope: CountryScope,
    id: number,
    dates: string[],
    userId: number,
    now: Date = new Date(),
  ): Promise<{ encuentroIds: number[] }> {
    return this.db.transaction(async (tx) => {
      // Bloquea la fecha y el grupo: dos altas simultáneas no pasan del tope.
      const loaded = await loadEncuentroWithGroup(tx, ctx, id, {
        forUpdate: true,
      });
      if (!loaded || !this.canSee(loaded.encuentro, scope)) {
        throw new NotFoundError("No encontramos ese encuentro.");
      }
      const { encuentro: e, group: g } = loaded;

      if (dates.some((d) => !isRealDate(d))) {
        throw new BadRequestError("Hay una fecha que no existe.");
      }
      const active = (
        (await activeDatesByGroup(tx, ctx, [g.id])).get(g.id) ?? []
      ).filter((d) => d.status === "activo");
      if (active.length + dates.length > MAX_DATES_PER_GROUP) {
        throw new BadRequestError(
          `Llegaste al tope de ${MAX_DATES_PER_GROUP} fechas.`,
        );
      }
      if (dates.some((d) => active.some((a) => a.date === d))) {
        throw new BadRequestError("Esa fecha ya está cargada.");
      }
      const datesError = validateEncuentroDates({
        dates,
        today: todayInTz(e.timezone, now),
        mode: g.signupMode,
        scheduleDayOfWeek:
          g.signupMode === "reservable"
            ? await this.scheduleDayOfWeek(tx, ctx, g.scheduleId)
            : null,
      });
      if (datesError) throw new BadRequestError(datesError);
      if (dates.some((d) => startInstant(d, e.startTime, e.timezone) <= now)) {
        throw new BadRequestError("La fecha y hora ya pasaron.");
      }

      const encuentroIds: number[] = [];
      for (const date of [...dates].sort()) {
        const [result] = await tx.insert(schema.encuentros).values(
          tenantValues(ctx, {
            groupId: g.id,
            title: e.title,
            description: e.description,
            whatToBring: e.whatToBring,
            linkUrl: e.linkUrl,
            linkLabel: e.linkLabel,
            linkPremium: e.linkPremium,
            linkReplacesGoing: e.linkReplacesGoing,
            goingLabel: e.goingLabel,
            coverKind: e.coverKind,
            coverKey: e.coverKey,
            coverUrl: e.coverUrl,
            encuentroDate: date,
            startTime: e.startTime,
            arrivalTime: e.arrivalTime,
            branchId: e.branchId,
            placeName: e.placeName,
            placeAddress: e.placeAddress,
            capacity: e.capacity,
            showGoingCount: e.showGoingCount,
            // Ya no se usa para decidir nada (221 D-22): la columna se conserva.
            scopeBranchIds: [],
            country: e.country,
            timezone: e.timezone,
            createdBy: userId,
          }),
        );
        encuentroIds.push(result.insertId);
      }
      return { encuentroIds };
    });
  }

  /**
   * Anotados y lista de espera para gerencia: nombre y apellido completos, los
   * ocultos de la comunidad incluidos (marcados) y el puesto de la espera.
   */
  async listAdminAttendees(
    ctx: TenantContext,
    scope: CountryScope,
    id: number,
    now: Date = new Date(),
  ): Promise<AdminAttendeesView> {
    const loaded = await loadEncuentroWithGroup(this.db, ctx, id);
    if (!loaded || !this.canSee(loaded.encuentro, scope)) {
      throw new NotFoundError("No encontramos ese encuentro.");
    }
    const { encuentro: e, group: g } = loaded;
    if (g.signupMode === "reservable") {
      throw new BadRequestError(
        "En un reservable los anotados son las reservas del horario.",
      );
    }

    const todayLocal = todayInTz(e.timezone, now);
    const goers = await loadEncuentroGoers(this.db, ctx, e.id);
    // El staff ve a todos; `hidden` solo marca a quien los alumnos no ven
    // (preferencias, corte sin respuesta y menores).
    const consentCutoff = await getConsentCutoff(this.db, ctx);
    const people = await this.db
      .select({
        userId: schema.users.id,
        lastName: schema.users.lastName,
        branchName: schema.branches.name,
      })
      .from(schema.encuentroInscripciones)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.encuentroInscripciones.userId),
        ),
      )
      .leftJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          eq(schema.encuentroInscripciones.encuentroId, e.id),
          inArray(schema.encuentroInscripciones.status, ["asiste"]),
          isNull(schema.users.deletedAt),
        ),
      );
    const byUser = new Map(people.map((p) => [p.userId, p]));

    const going = goers.map((row) => ({
      userId: row.userId,
      firstName: row.firstName,
      lastName: byUser.get(row.userId)?.lastName ?? "",
      branchName: byUser.get(row.userId)?.branchName ?? "",
      signedAt: row.signedAt.toISOString(),
      hidden: !isGoerShown(row, todayLocal, consentCutoff),
    }));

    const waiting = await this.db
      .select({
        userId: schema.users.id,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        branchName: schema.branches.name,
        position: schema.encuentroInscripciones.waitlistPosition,
      })
      .from(schema.encuentroInscripciones)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.encuentroInscripciones.userId),
        ),
      )
      .leftJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.encuentroInscripciones, ctx),
          eq(schema.encuentroInscripciones.encuentroId, e.id),
          eq(schema.encuentroInscripciones.status, "espera"),
          isNull(schema.users.deletedAt),
        ),
      )
      .orderBy(
        asc(
          sql`COALESCE(${schema.encuentroInscripciones.waitlistPosition}, 0)`,
        ),
        asc(schema.encuentroInscripciones.id),
      );

    return {
      going,
      waitlist: waiting.map((w, index) => ({
        userId: w.userId,
        firstName: w.firstName ?? "",
        lastName: w.lastName ?? "",
        branchName: w.branchName ?? "",
        position: w.position ?? index + 1,
      })),
    };
  }

  // ── Lectura ──

  /** Fechas del rango `[from, to]` para el calendario (hasta 62 días). */
  async list(
    ctx: TenantContext,
    scope: CountryScope,
    range: { from: string; to: string },
  ): Promise<AdminEncuentroSummary[]> {
    const { from, to } = range;
    if (!isRealDate(from) || !isRealDate(to)) {
      throw new BadRequestError("Las fechas del rango no son válidas.");
    }
    if (from > to) {
      throw new BadRequestError("El rango está al revés.");
    }
    if (addDays(from, ADMIN_RANGE_MAX_DAYS - 1) < to) {
      throw new BadRequestError("El rango es demasiado largo.");
    }

    const rows = await this.db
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
          gte(schema.encuentros.encuentroDate, from),
          lte(schema.encuentros.encuentroDate, to),
        ),
      )
      .orderBy(
        asc(schema.encuentros.encuentroDate),
        asc(schema.encuentros.startTime),
        asc(schema.encuentros.id),
      );

    const visible = rows.filter((r) => this.canSee(r.encuentro, scope));
    const { summaries } = await this.buildSummaries(ctx, visible);
    return summaries;
  }

  /** Una fecha con todo lo que el editor necesita. */
  async getDetail(
    ctx: TenantContext,
    scope: CountryScope,
    id: number,
  ): Promise<AdminEncuentroDetail> {
    const loaded = await loadEncuentroWithGroup(this.db, ctx, id);
    if (!loaded || !this.canSee(loaded.encuentro, scope)) {
      throw new NotFoundError("No encontramos ese encuentro.");
    }
    return this.buildDetail(ctx, loaded);
  }

  /** Arma el detalle de una fecha ya cargada (lo reusan las escrituras del plan 05). */
  async buildDetail(
    ctx: TenantContext,
    loaded: EncuentroRowWithGroup,
  ): Promise<AdminEncuentroDetail> {
    const { encuentro: e, group: g } = loaded;
    const { summaries, dates } = await this.buildSummaries(ctx, [loaded]);
    const summary = summaries[0];
    const groupDates = (dates.get(g.id) ?? []).map((d) => ({
      id: d.id,
      date: d.date,
      status: d.status,
    }));

    let scheduleDayOfWeek: number | null = null;
    if (g.signupMode === "reservable" && g.scheduleId !== null) {
      const [schedule] = await this.db
        .select({ dayOfWeek: schema.schedules.dayOfWeek })
        .from(schema.schedules)
        .where(
          and(
            tenantWhere(schema.schedules, ctx),
            eq(schema.schedules.id, g.scheduleId),
          ),
        )
        .limit(1);
      scheduleDayOfWeek = schedule?.dayOfWeek ?? null;
    }

    return {
      ...summary,
      description: e.description,
      whatToBring: e.whatToBring,
      linkUrl: e.linkUrl,
      linkLabel: e.linkLabel,
      linkPremium: e.linkPremium,
      linkReplacesGoing: e.linkReplacesGoing,
      goingLabel: e.goingLabel,
      showGoingCount: e.showGoingCount,
      coverKind: e.coverKind,
      coverKey: e.coverKey,
      coverUrl: e.coverUrl,
      arrivalTime: e.arrivalTime,
      placeBranchId: e.branchId,
      placeName: e.placeName,
      placeAddress: e.placeAddress,
      scopeBranchIds: e.scopeBranchIds,
      country: e.country,
      auraAmount: g.auraAmount,
      whoCanJoin: g.whoCanJoin,
      notifyOnPublish: g.notifyOnPublish,
      publishPushTitle: g.publishPushTitle,
      publishPushBody: g.publishPushBody,
      lastCallPushTitle: g.lastCallPushTitle,
      lastCallPushBody: g.lastCallPushBody,
      reminderPushTitle: g.reminderPushTitle,
      reminderPushBody: g.reminderPushBody,
      changePushTitle: g.changePushTitle,
      changePushBody: g.changePushBody,
      cancelPushTitle: g.cancelPushTitle,
      cancelPushBody: g.cancelPushBody,
      promotedPushTitle: g.promotedPushTitle,
      promotedPushBody: g.promotedPushBody,
      timezone: e.timezone,
      groupDates,
      scheduleDayOfWeek,
    };
  }

  /**
   * Resúmenes de varias fechas con sus conteos. Una consulta por tipo de dato,
   * nunca una por fila: anotados (modo "Asisto"), reservas (reservables),
   * fechas de los grupos y sedes.
   */
  private async buildSummaries(
    ctx: TenantContext,
    rows: readonly EncuentroRowWithGroup[],
  ): Promise<{
    summaries: AdminEncuentroSummary[];
    dates: Map<number, GroupDate[]>;
  }> {
    if (rows.length === 0) return { summaries: [], dates: new Map() };

    const asistoIds = rows
      .filter((r) => r.group.signupMode === "asisto")
      .map((r) => r.encuentro.id);
    const pairs = rows
      .filter(
        (r) =>
          r.group.signupMode === "reservable" && r.group.scheduleId !== null,
      )
      .map((r) => ({
        scheduleId: r.group.scheduleId as number,
        date: r.encuentro.encuentroDate,
      }));
    const groupIds = [...new Set(rows.map((r) => r.group.id))];
    const branchIds = rows.flatMap((r) =>
      r.encuentro.branchId === null ? [] : [r.encuentro.branchId],
    );

    const [liveCounts, slotCounts, dates, info] = await Promise.all([
      liveCountsByEncuentro(this.db, ctx, asistoIds),
      reservableSlotCounts(this.db, ctx, pairs),
      activeDatesByGroup(this.db, ctx, groupIds),
      branchInfo(this.db, ctx, branchIds),
    ]);

    const summaries = rows.map((r) =>
      toSummary(r, liveCounts, slotCounts, dates, info),
    );
    return { summaries, dates };
  }

  /** Horarios elegibles para un reservable (activos, de sedes activas y presenciales). */
  async listReservableSchedules(
    ctx: TenantContext,
    scope: CountryScope,
  ): Promise<AdminScheduleOption[]> {
    const allowed = enforcedBranchIds(scope);
    if (allowed !== null && allowed.length === 0) return [];

    const rows = await this.db
      .select({
        id: schema.schedules.id,
        activityName: schema.activities.name,
        activityCapacity: schema.activities.maxCapacity,
        branchId: schema.branches.id,
        branchName: schema.branches.name,
        branchCapacity: schema.branches.maxCapacity,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
      })
      .from(schema.schedules)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.schedules.branchId),
        ),
      )
      .innerJoin(
        schema.activities,
        and(
          tenantWhere(schema.activities, ctx),
          eq(schema.activities.id, schema.schedules.activityId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.isActive, true),
          isNull(schema.schedules.deletedFrom),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
          allowed === null
            ? undefined
            : inArray(schema.schedules.branchId, [...allowed]),
        ),
      )
      .orderBy(
        asc(schema.schedules.dayOfWeek),
        asc(schema.schedules.startTime),
        asc(schema.schedules.id),
      );

    return rows.map((r) => ({
      id: r.id,
      activityName: r.activityName,
      branchId: r.branchId,
      branchName: r.branchName,
      dayOfWeek: r.dayOfWeek,
      startTime: r.startTime,
      capacity: resolveEffectiveCapacity(r.activityCapacity, r.branchCapacity),
    }));
  }
}

/** Una fila ya cargada a su resumen, con los mapas de conteos de `buildSummaries`. */
function toSummary(
  row: EncuentroRowWithGroup,
  liveCounts: ReadonlyMap<number, LiveCounts>,
  slotCounts: ReadonlyMap<string, SlotCounts>,
  dates: ReadonlyMap<number, GroupDate[]>,
  info: ReadonlyMap<number, BranchInfo>,
): AdminEncuentroSummary {
  const { encuentro: e, group: g } = row;
  const mode = g.signupMode;

  let going = 0;
  let waiting = 0;
  let capacity: number | null = e.capacity;
  if (mode === "reservable") {
    // DP-45: sin horario (se borró) los números quedan en cero.
    const counts =
      g.scheduleId === null
        ? undefined
        : slotCounts.get(slotKey(g.scheduleId, e.encuentroDate));
    going = counts?.going ?? 0;
    waiting = counts?.waiting ?? 0;
    capacity = counts?.capacity ?? null;
  } else {
    const counts = liveCounts.get(e.id);
    going = counts?.going ?? 0;
    waiting = counts?.waiting ?? 0;
  }

  return {
    id: e.id,
    groupId: g.id,
    groupSize: activeGroupSize(dates.get(g.id)),
    title: e.title,
    date: e.encuentroDate,
    startTime: e.startTime,
    mode,
    status: e.status,
    capacity,
    goingCount: going,
    waitlistCount: waiting,
    placeLabel: placeLabel({
      branchName:
        e.branchId === null ? null : (info.get(e.branchId)?.name ?? null),
      placeName: e.placeName,
    }),
    scheduleId: g.scheduleId,
  };
}
