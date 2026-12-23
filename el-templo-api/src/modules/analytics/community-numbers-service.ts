// Module: analytics — fachada de los números y las listas de Comunidad (fase 231, plan 03)
/**
 * Fachada de `GET /community/numbers` y `GET /community/people`.
 *
 * Todos los bloques salen de las MISMAS fichas (`buildPeriodPeople`), ya
 * recortadas por `inScope`, así "Descargar números" baja exactamente lo que se
 * ve y cada lista es la selección que cuenta su número (L-02).
 *
 * Para sumar un bloque (planes 04 a 06): una función pura `buildX(people)` en
 * su módulo, el campo en `CommunityNumbers` (types) y en el schema de la
 * respuesta, una línea en `getNumbers`, y, si abre una lista, su `ListKey` en
 * `community-lists.ts`. Nada de volver a la base ni de repetir el alcance.
 *
 * Los nombres de las personas salen SOLO de `getPeople` (T-231-08).
 */

import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import { todayInTz, DEFAULT_TENANT_TIMEZONE } from "../shared/date-utils";
import { AppError } from "../shared/errors";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { closedQuincenas, previousQuincena } from "./community-definitions";
import { buildCuts } from "./community-cuts";
import { buildComeback } from "./community-comeback";
import { buildGiftFunnel, buildListFunnel } from "./community-class-funnels";
import {
  buildGroups,
  buildMovement,
  type ScopedPeople,
} from "./community-groups";
import { resolveList, parseListKey } from "./community-lists";
import {
  loadCommunityDataset,
  type CommunityDataset,
} from "./community-loader";
import { loadEncuentrosFunnel } from "./community-encuentros-funnel";
import { buildNear } from "./community-near";
import { loadShareFunnel } from "./community-share-funnel";
import {
  buildPeriodPeople,
  inScope,
  placeResolver,
  type PeriodFichas,
  type PersonInPeriod,
} from "./community-people";
import { buildTraits } from "./community-traits";
import type {
  CommunityNumbers,
  CommunityNumbersHeader,
  PeopleList,
  Quincena,
  Scope,
} from "./community-types";

/** D-18: lo que se lee "como está hoy", también para una quincena pasada. */
export const CURRENT_STATE_NOTE =
  "La foto, la respuesta al cartel y las notificaciones son las de hoy, también cuando mirás una quincena anterior.";

/** Filtros de las dos rutas. El país sale de `request.scope`, nunca del cliente. */
export interface CommunityFilters {
  branchId?: number;
  country?: "AR" | "ES";
  /** Primer día (lunes) de una quincena cerrada de las que se ofrecen. */
  quincena?: string;
}

interface Prepared {
  header: CommunityNumbersHeader;
  people: ScopedPeople;
  /** Lo que leyó el cargador y las fichas SIN recorte: los bloques por asistencia (plan 05) filtran solos. */
  dataset: CommunityDataset;
  fichas: PeriodFichas;
}

const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

export class CommunityNumbersService {
  constructor(
    private db: MySql2Database<typeof schema>,
    private log: FastifyBaseLogger,
  ) {}

  /** Todos los números de la pantalla (sin nombres de personas). */
  async getNumbers(
    ctx: TenantContext,
    filters: CommunityFilters,
    now: Date = new Date(),
  ): Promise<CommunityNumbers> {
    const { header, people, dataset, fichas } = await this.prepare(
      ctx,
      filters,
      now,
    );
    // Compartir y encuentros no salen de las asistencias: leen sus tablas y
    // entran por la sede que decide `placeResolver` (PD-24).
    const placeOf = placeResolver(fichas.current, dataset.branches);
    const [shareFunnel, encuentros] = await Promise.all([
      loadShareFunnel(this.db, ctx, header.quincena, placeOf, header.scope),
      loadEncuentrosFunnel(
        this.db,
        ctx,
        header.quincena,
        placeOf,
        header.scope,
        now,
      ),
    ]);
    const numbers: CommunityNumbers = {
      ...header,
      groups: buildGroups(people),
      movement: buildMovement(people),
      traits: buildTraits(people.current, people.previous),
      near: buildNear(people.current, people.previous),
      comeback: buildComeback(dataset, fichas, header.scope),
      giftFunnel: buildGiftFunnel(dataset, fichas, header.scope),
      listFunnel: buildListFunnel(dataset, fichas, header.scope),
      shareFunnel,
      encuentros,
      cuts: buildCuts(people.current, people.previous, header.scope),
    };
    this.log.debug(
      {
        attendedCurrent: numbers.groups.attended.current,
        attendedPrevious: numbers.groups.attended.previous,
        moved: numbers.movement.moved.numerator,
      },
      "community numbers",
    );
    return numbers;
  }

  /** Las personas de una lista (la misma selección que cuenta su número). */
  async getPeople(
    ctx: TenantContext,
    filters: CommunityFilters,
    listKey: string,
    now: Date = new Date(),
  ): Promise<PeopleList> {
    const key = parseListKey(listKey);
    if (key === null) throw new AppError("Lista desconocida", 400);
    const { header, people } = await this.prepare(ctx, filters, now);
    const list = resolveList(key, people, header.scope.branchName);
    this.log.debug(
      { listKey: list.listKey, total: list.total },
      "community people",
    );
    return list;
  }

  /**
   * Resuelve el alcance y la quincena, carga el dataset, arma las fichas de las
   * dos quincenas y aplica `inScope` (la única que decide el alcance).
   */
  private async prepare(
    ctx: TenantContext,
    filters: CommunityFilters,
    now: Date,
  ): Promise<Prepared> {
    const country = filters.country ?? null;
    const branches = await this.db
      .select({
        id: schema.branches.id,
        name: schema.branches.name,
        country: schema.branches.country,
        timezone: schema.branches.timezone,
      })
      .from(schema.branches)
      .where(tenantWhere(schema.branches, ctx));

    let branchName: string | null = null;
    if (filters.branchId !== undefined) {
      const chosen = branches.find((branch) => branch.id === filters.branchId);
      if (chosen === undefined) throw new AppError("Sede inexistente", 404);
      branchName = chosen.name;
    }

    // PD-02: la quincena está cerrada cuando lo está en TODAS las sedes del
    // alcance, así que manda el día local más atrasado.
    const inReach = branches.filter(
      (branch) =>
        (filters.branchId === undefined || branch.id === filters.branchId) &&
        (country === null || branch.country === country),
    );
    const today = inReach
      .map((branch) => todayInTz(branch.timezone, now))
      .reduce<
        string | null
      >((oldest, day) => (oldest === null || day < oldest ? day : oldest), null);
    const options = closedQuincenas(
      today ?? todayInTz(DEFAULT_TENANT_TIMEZONE, now),
    );
    if (options.length === 0) {
      throw new AppError("Todavía no hay una quincena cerrada", 400);
    }

    let current: Quincena = options[0];
    if (filters.quincena !== undefined) {
      const chosen = DATE_SHAPE.test(filters.quincena)
        ? options.find((option) => option.start === filters.quincena)
        : undefined;
      if (chosen === undefined) {
        throw new AppError("Quincena inválida", 400);
      }
      current = chosen;
    }
    const previous = previousQuincena(current);

    const dataset = await loadCommunityDataset(this.db, ctx, {
      current,
      previous,
    });
    const currentAll = buildPeriodPeople(dataset, current);
    const previousAll = buildPeriodPeople(dataset, previous);

    const scope: Scope = {
      branchId: filters.branchId ?? null,
      branchName,
      country,
    };
    const within = (people: Map<number, PersonInPeriod>): PersonInPeriod[] =>
      [...people.values()].filter((person) => inScope(person, scope));

    return {
      header: {
        quincena: current,
        previous,
        options,
        scope,
        currentStateNote: CURRENT_STATE_NOTE,
      },
      people: {
        current: within(currentAll),
        previous: within(previousAll),
        previousByUser: previousAll,
      },
      dataset,
      fichas: { current: currentAll, previous: previousAll },
    };
  }
}
