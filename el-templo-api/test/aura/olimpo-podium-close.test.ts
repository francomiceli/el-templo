/**
 * Fase 226 (plan 04, D-07 y D-08) — cierre de podios del Olimpo contra MySQL real.
 *
 * `runOlimpoPodiumClose` es un paso del tick de notificaciones: al cerrar cada
 * semana y cada mes guarda en `olimpo_podiums` a los 3 primeros de cada sede. Acá
 * se llama directo, con las dependencias de verdad (`defaultPodiumCloseDeps`) y un
 * "ahora" inyectado. Los unitarios del plan 03 usan un `fakeDb` que no evalúa el
 * `where`: la ventana del período, la puerta de privacidad, la sede y el
 * aislamiento entre gimnasios solo los prueba este archivo.
 *
 * Reglas del archivo
 * ------------------
 *   - Ningún id de usuario fijo: los alumnos se crean y se leen de lo que devuelven
 *     los fixtures.
 *   - Ninguna fecha fija: todo sale de `now` y de `olimpoPeriodWindow(..., 'pasada')`
 *     con la zona de CADA sede. La fecha de estreno se FIJA en cada test.
 *   - Los movimientos de Aura se siembran un minuto después del inicio de la ventana
 *     cerrada de la zona del alumno (nunca el día UTC en lugar del día local de la sede).
 *   - El podio guardado se compara contra `OlimpoService.getBoard` con período
 *     `pasada` y la sede: lo que se guarda es lo que mostró la pantalla.
 *
 * Una nota sobre D-07
 * -------------------
 * «El podio de Aura recibida no cuenta» significa que no se guarda el podio de las
 * tablas `recibida` y `recibida_mes`. La tabla SUMADA (la que se guarda) incluye el
 * regalo recibido, igual que en la pantalla («Toda el Aura ... y la que te regalan»,
 * `olimpo-tables.ts`): por eso el caso del regalo compara contra la tabla sumada y
 * muestra que NO es la tabla de recibida.
 *
 * COMO CORRERLO (solo CI o una base local)
 * ----------------------------------------
 *   pnpm exec vitest run test/aura/olimpo-podium-close.test.ts --hookTimeout=480000
 */

process.env.DRY_RUN = "true";

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
} from "vitest";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import { and, eq, inArray, like, or } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestPlan,
} from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  addMonths,
  buildClassDateTime,
  dowInTz,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import { GIFT_REFERENCE } from "../../src/modules/aura/gift-rules";
import {
  olimpoPeriodWindow,
  type OlimpoPeriodWindow,
} from "../../src/modules/aura/olimpo-period";
import { runOlimpoPodiumClose } from "../../src/modules/aura/olimpo-podiums";
import {
  periodEndOf,
  readUserPodiums,
  type PodiumKind,
} from "../../src/modules/aura/olimpo-podium-store";
import { podiumMarkKey } from "../../src/modules/aura/olimpo-podium-rules";
import {
  OlimpoService,
  type OlimpoRowView,
} from "../../src/modules/aura/olimpo-service";
import { ACHIEVEMENTS_LAUNCH_SETTING_KEY } from "../../src/modules/share/achievement-launch";
import { COMMUNITY_CONSENT_CURRENT_VERSION } from "../../src/modules/scheduling/community-consent-text";
import { setModuleFlag } from "../fixtures/module-flags";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import {
  ENC_CTX,
  firstBranch,
  ownerToken,
  seedActiveMember,
  seedMemberWithPlan,
} from "../encuentros/_fixtures";

const MADRID = "Europe/Madrid";
/** Se adelanta a Buenos Aires casi un día entero: el domingo de acá ya es lunes allá. */
const AUCKLAND = "Pacific/Auckland";
const MARCA_PREFIJO = "olimpo.podium_closed.";
const UN_MINUTO = 60_000;

const ACEPTO = {
  communityGeneral: true,
  communityVisible: true,
  communityOlimpo: true,
  communityConsent: "acepto" as const,
  communityConsentVersion: COMMUNITY_CONSENT_CURRENT_VERSION,
};

/** Nombres de pila de un test: solo letras y ninguno contiene a otro. */
const NOMBRES = [
  "Aldana",
  "Bruno",
  "Camila",
  "Dario",
  "Elena",
  "Fabian",
  "Gisela",
  "Hernan",
  "Ivana",
  "Julian",
  "Karina",
  "Lautaro",
  "Mariana",
  "Nicolas",
  "Olivia",
  "Pablo",
] as const;

type Perfil = Partial<typeof schema.memberProfiles.$inferInsert>;
type FuenteAura = typeof schema.auraTransactions.$inferInsert.sourceType;
type FilaPodio = typeof schema.olimpoPodiums.$inferSelect;

interface Persona {
  id: number;
  nombre: string;
}

interface OpcionesAlumno {
  /** Aura que se siembra dentro de la ventana CERRADA de su zona (por defecto la semana). */
  aura?: number;
  branchId?: number;
  zona?: string;
  kind?: PodiumKind;
  perfil?: Perfil | null;
  /** `false`: alumno activo pero sin membresía en vigor. */
  plan?: boolean;
  nacimiento?: string;
}

/** Lo que se compara de cada fila del podio (sin ids de fila ni fechas de creación). */
interface Resumen {
  userId: number;
  puesto: number;
  aura: number;
}

/** Misma fecha con `years` años menos. */
function yearsAgo(today: string, years: number): string {
  const md = today.slice(4) === "-02-29" ? "-02-28" : today.slice(4);
  return `${Number(today.slice(0, 4)) - years}${md}`;
}

/** Un minuto después del inicio de la ventana: siempre adentro, lejos de los bordes. */
function dentroDe(ventana: OlimpoPeriodWindow): Date {
  return new Date(ventana.from.getTime() + UN_MINUTO);
}

function porUsuario(a: Resumen, b: Resumen): number {
  return a.userId - b.userId;
}

describe("Fase 226-04: cierre de podios del Olimpo", () => {
  let app: FastifyInstance;
  let branchAr: number;
  /** Segunda sede del mismo país y la misma zona que `branchAr`. */
  let branchAr2: number;
  let branchEs: number;
  let branchNz: number;
  let tz: string;
  let pais: string;
  let today: string;
  /** El "ahora" del test: cada test lo toma al empezar, y el domingo de Auckland lo cambia. */
  let now: Date;
  let planId: number | undefined;
  let nombreSeq = 0;
  let refSeq = 926000;
  let mailSeq = 0;
  let segundoUsado = false;
  const nombres = new Map<number, string>();
  /** Lo que el cierre registró con `log.error` (los errores de un período no suben: se loguean). */
  const errores: unknown[][] = [];

  /**
   * Un logger que anota los `error` y deja pasar todo lo demás: el cierre se traga
   * el error de un período y sigue, así que sin esto un fallo se vería solo como
   * «faltan filas», sin la causa.
   */
  let logPrueba: FastifyBaseLogger;

  // ── Siembra ────────────────────────────────────────────────────────────────

  /** La ventana CERRADA (`pasada`) de un tipo de período en una zona, con el `now` del test. */
  function ventana(kind: PodiumKind, zona = tz): OlimpoPeriodWindow {
    return olimpoPeriodWindow(kind, zona, now, "pasada");
  }

  function siguienteNombre(): string {
    const nombre = NOMBRES[nombreSeq % NOMBRES.length];
    nombreSeq += 1;
    return nombre;
  }

  async function guardarPerfil(userId: number, set: Perfil): Promise<void> {
    await app.db
      .insert(schema.memberProfiles)
      .values(tenantValues(ENC_CTX, { userId, ...set }))
      .onDuplicateKeyUpdate({ set });
  }

  /** Una fila del libro de Aura con `createdAt` explícito. */
  async function fila(
    userId: number,
    amount: number,
    createdAt: Date,
    opts: {
      fuente?: FuenteAura;
      referencia?: string | null;
      ctx?: TenantContext;
    } = {},
  ): Promise<void> {
    refSeq += 1;
    await app.db.insert(schema.auraTransactions).values(
      tenantValues(opts.ctx ?? ENC_CTX, {
        userId,
        sourceType: opts.fuente ?? ("attendance" as const),
        amount,
        referenceType: opts.referencia ?? null,
        referenceId: refSeq,
        createdAt,
      }),
    );
  }

  /**
   * Alumno de una sede: por defecto adulto, con plan vigente, "Acepto" y visible en
   * el Olimpo. Si trae `aura` la suma un minuto después del inicio de la ventana
   * CERRADA de su zona.
   */
  async function alumno(opts: OpcionesAlumno = {}): Promise<Persona> {
    const branchId = opts.branchId ?? branchAr;
    const zona = opts.zona ?? tz;
    const nombre = siguienteNombre();

    let seeded: { id: number };
    if (opts.plan === false) {
      seeded = await seedActiveMember(app, { branchId });
    } else {
      const withPlan = await seedMemberWithPlan(app, { branchId, planId });
      planId = withPlan.planId;
      seeded = withPlan;
    }
    await app.db
      .update(schema.users)
      .set({
        firstName: nombre,
        lastName: `Ap${nombre}`,
        ...(opts.nacimiento ? { dateOfBirth: opts.nacimiento } : {}),
      })
      .where(
        and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, seeded.id)),
      );
    const perfil =
      opts.perfil === undefined
        ? { ...ACEPTO, communityConsentAt: new Date() }
        : opts.perfil;
    if (perfil !== null) await guardarPerfil(seeded.id, perfil);
    if (opts.aura !== undefined) {
      await fila(
        seeded.id,
        opts.aura,
        dentroDe(ventana(opts.kind ?? "week", zona)),
      );
    }
    nombres.set(seeded.id, nombre);
    return { id: seeded.id, nombre };
  }

  /** Alguien del equipo (coach) con plan vigente, "Acepto" y mucha Aura. */
  async function equipo(aura: number): Promise<Persona> {
    mailSeq += 1;
    const email = `staff-226-04-${mailSeq}-${Date.now().toString(36)}@test.com`;
    const nombre = siguienteNombre();
    const id = await createStaffUser(app, {
      email,
      password: "Test1234!",
      firstName: nombre,
      lastName: `Ap${nombre}`,
      role: "coach",
      branchId: branchAr,
    });
    await guardarPerfil(id, { ...ACEPTO, communityConsentAt: new Date() });
    if (planId === undefined) {
      const plan = await createTestPlan(app, await ownerToken(app), {
        name: `Plan equipo 226-04 ${Date.now()}`,
      });
      planId = plan.id;
    }
    await app.db.insert(schema.subscriptions).values(
      tenantValues(ENC_CTX, {
        userId: id,
        planId,
        branchId: branchAr,
        status: "active" as const,
        startDate: addDays(today, -10),
        endDate: addDays(today, 20),
        pricePaid: 0,
        currency: "ARS" as const,
        priceTypeApplied: "regular" as const,
      }),
    );
    await fila(id, aura, dentroDe(ventana("week")));
    nombres.set(id, nombre);
    return { id, nombre };
  }

  /** Fija (o borra, con `null`) la fecha de estreno de las hazañas de un gimnasio. */
  async function fijarEstreno(
    fecha: string | null,
    ctx: TenantContext = ENC_CTX,
  ): Promise<void> {
    if (fecha === null) {
      await app.db
        .delete(schema.tenantSettings)
        .where(
          and(
            tenantWhere(schema.tenantSettings, ctx),
            eq(
              schema.tenantSettings.settingKey,
              ACHIEVEMENTS_LAUNCH_SETTING_KEY,
            ),
          ),
        );
      return;
    }
    await app.db
      .insert(schema.tenantSettings)
      .values(
        tenantValues(ctx, {
          settingKey: ACHIEVEMENTS_LAUNCH_SETTING_KEY,
          settingValue: fecha,
        }),
      )
      .onDuplicateKeyUpdate({ set: { settingValue: fecha } });
  }

  /** Borra la fecha de estreno y todas las marcas de cierre del gimnasio. */
  async function limpiarClaves(ctx: TenantContext = ENC_CTX): Promise<void> {
    await app.db
      .delete(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ctx),
          or(
            eq(
              schema.tenantSettings.settingKey,
              ACHIEVEMENTS_LAUNCH_SETTING_KEY,
            ),
            like(schema.tenantSettings.settingKey, `${MARCA_PREFIJO}%`),
          ),
        ),
      );
  }

  /** Inserta un podio a mano (solo el caso de `readUserPodiums`: no pasa por el cierre). */
  async function insertarPodio(
    userId: number,
    kind: PodiumKind,
    start: string,
    puesto: number,
    aura: number,
  ): Promise<void> {
    await app.db.insert(schema.olimpoPodiums).values(
      tenantValues(ENC_CTX, {
        userId,
        periodKind: kind,
        periodStart: start,
        branchId: branchAr,
        podiumPlace: puesto,
        aura,
      }),
    );
  }

  // ── Lecturas ───────────────────────────────────────────────────────────────

  /** El cierre de verdad, con el `now` del test. Falla si registró un error de período. */
  async function correr(
    opts: { ctx?: TenantContext; ahora?: Date; tolerarErrores?: boolean } = {},
  ) {
    const res = await runOlimpoPodiumClose(
      app.db,
      opts.ctx ?? ENC_CTX,
      logPrueba,
      opts.ahora ?? now,
    );
    if (!opts.tolerarErrores) {
      expect(errores, "el cierre registró un error en un período").toEqual([]);
    }
    return res;
  }

  /** Filas guardadas del gimnasio (todas, o de un tipo), en el orden en que se insertaron. */
  async function podios(
    kind?: PodiumKind,
    ctx: TenantContext = ENC_CTX,
  ): Promise<FilaPodio[]> {
    return app.db
      .select()
      .from(schema.olimpoPodiums)
      .where(
        and(
          tenantWhere(schema.olimpoPodiums, ctx),
          kind === undefined
            ? undefined
            : eq(schema.olimpoPodiums.periodKind, kind),
        ),
      )
      .orderBy(schema.olimpoPodiums.id);
  }

  function resumen(filas: readonly FilaPodio[]): Resumen[] {
    return filas
      .map((f) => ({ userId: f.userId, puesto: f.podiumPlace, aura: f.aura }))
      .sort(porUsuario);
  }

  /** Lo esperado, escrito con las personas que devolvió la siembra: `[persona, puesto, aura]`. */
  function esperado(...items: Array<[Persona, number, number]>): Resumen[] {
    return items
      .map(([persona, puesto, aura]) => ({
        userId: persona.id,
        puesto,
        aura,
      }))
      .sort(porUsuario);
  }

  async function claveDe(
    settingKey: string,
    ctx: TenantContext = ENC_CTX,
  ): Promise<string | null> {
    const [row] = await app.db
      .select({ value: schema.tenantSettings.settingValue })
      .from(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ctx),
          eq(schema.tenantSettings.settingKey, settingKey),
        ),
      );
    return row ? row.value : null;
  }

  async function borrarClave(
    settingKey: string,
    ctx: TenantContext = ENC_CTX,
  ): Promise<void> {
    await app.db
      .delete(schema.tenantSettings)
      .where(
        and(
          tenantWhere(schema.tenantSettings, ctx),
          eq(schema.tenantSettings.settingKey, settingKey),
        ),
      );
  }

  /** La fecha de «hoy» más temprana entre las zonas de las sedes activas (el estreno por defecto). */
  async function hoyMasTempranoDeLasZonas(): Promise<string> {
    const zonas = await app.db
      .selectDistinct({ zona: schema.branches.timezone })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ENC_CTX),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      );
    const hoyes = zonas.map((z) => todayInTz(z.zona, now));
    return hoyes.reduce((min, d) => (d < min ? d : min));
  }

  /**
   * La tabla del Olimpo que ve `viewer` (la sede tiene que ser la suya: con un plan de
   * una sola sede la pantalla no deja elegir otra). Período siempre `pasada`.
   */
  async function pantalla(
    viewer: Persona,
    tabla: "semana" | "mes" | "recibida",
    sedeId: number,
  ): Promise<OlimpoRowView[]> {
    const res = await new OlimpoService(app).getBoard(
      ENC_CTX,
      viewer.id,
      { tabla, periodo: "pasada", sede: String(sedeId) },
      now,
    );
    expect(res.access.canSee).toBe(true);
    expect(res.selected?.period).toBe("pasada");
    return res.board?.rows ?? [];
  }

  /** Del podio guardado de una sede: `nombre`, `puesto` y `aura`, listos para comparar con la pantalla. */
  function delPodioGuardado(filas: readonly FilaPodio[], sedeId: number) {
    return filas
      .filter((f) => f.branchId === sedeId)
      .map((f) => ({
        nombre: nombres.get(f.userId) ?? `sin-nombre-${f.userId}`,
        puesto: f.podiumPlace,
        aura: f.aura,
      }))
      .sort((a, b) => a.puesto - b.puesto || a.nombre.localeCompare(b.nombre));
  }

  /** De lo que muestra la pantalla: las filas con puesto 1 a 3 (el podio). */
  function delTablero(filas: readonly OlimpoRowView[]) {
    return filas
      .filter((r) => r.rank <= 3)
      .map((r) => ({ nombre: r.firstName, puesto: r.rank, aura: r.aura }))
      .sort((a, b) => a.puesto - b.puesto || a.nombre.localeCompare(b.nombre));
  }

  /** El domingo de esta semana (hora de la sede) a las 12:00: en Auckland ya es lunes. */
  function domingoAlMediodia(): Date {
    const domingo = addDays(todayInTz(tz), 7 - dowInTz(tz, new Date()));
    return buildClassDateTime(domingo, "12:00", tz);
  }

  // ── Ciclo de vida ──────────────────────────────────────────────────────────

  beforeAll(async () => {
    app = await createTestApp();
    const branch = await firstBranch(app);
    branchAr = branch.id;
    tz = branch.timezone;
    today = todayInTz(tz);
    const [propia] = await app.db
      .select({ country: schema.branches.country })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ENC_CTX),
          eq(schema.branches.id, branchAr),
        ),
      );
    pais = propia.country;

    // Defensivo: una corrida abortada pudo dejar estas sedes (el código es único por gimnasio).
    const CODIGOS = ["T22604-A2", "T22604-ES", "T22604-NZ"];
    await cleanAllTestData(app);
    await app.db
      .delete(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ENC_CTX),
          inArray(schema.branches.code, CODIGOS),
        ),
      );
    const [ar2] = await app.db
      .insert(schema.branches)
      .values(
        tenantValues(ENC_CTX, {
          name: "Sede AR 2 226-04",
          code: CODIGOS[0],
          country: pais,
          timezone: tz,
        }),
      )
      .$returningId();
    branchAr2 = ar2.id;
    const [es] = await app.db
      .insert(schema.branches)
      .values(
        tenantValues(ENC_CTX, {
          name: "Sede ES 226-04",
          code: CODIGOS[1],
          country: "ES",
          timezone: MADRID,
        }),
      )
      .$returningId();
    branchEs = es.id;
    const [nz] = await app.db
      .insert(schema.branches)
      .values(
        tenantValues(ENC_CTX, {
          name: "Sede NZ 226-04",
          code: CODIGOS[2],
          country: "NZ",
          timezone: AUCKLAND,
        }),
      )
      .$returningId();
    branchNz = nz.id;

    const base = app.log;
    logPrueba = new Proxy(base, {
      get(target, prop, receiver): unknown {
        if (prop === "error") {
          return (...args: unknown[]): void => {
            errores.push(args);
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    });
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await limpiarClaves();
    planId = undefined;
    nombreSeq = 0;
    nombres.clear();
    errores.length = 0;
    now = new Date();
  });

  afterEach(async () => {
    await limpiarClaves();
    // El test de gamificación apagada deja el módulo del gimnasio 1 prendido de nuevo.
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", true);
  });

  afterAll(async () => {
    await limpiarClaves();
    await cleanAllTestData(app);
    if (segundoUsado) {
      await setModuleFlag(app, TENANT_DOS, "templo-gamification", false);
      await limpiarSegundoGimnasio(app);
    }
    await app.db
      .delete(schema.branches)
      .where(inArray(schema.branches.id, [branchAr2, branchEs, branchNz]));
    await app.close();
  });

  // ── Qué se guarda y que coincide con la pantalla (D-07) ────────────────────

  describe("la semana cerrada", () => {
    it("guarda a los tres primeros de la sede con puesto, sede, lunes y Aura; el de 10 y el de 5 no", async () => {
      const w = ventana("week");
      await fijarEstreno(w.start);
      const a = await alumno({ aura: 30 });
      const b = await alumno({ aura: 30 });
      const c = await alumno({ aura: 20 });
      const d = await alumno({ aura: 10 });
      const e = await alumno({ aura: 5 });

      const res = await correr();

      expect(res.periods).toBeGreaterThanOrEqual(1);
      const filas = await podios("week");
      expect(resumen(filas)).toEqual(
        esperado([a, 1, 30], [b, 1, 30], [c, 3, 20]),
      );
      for (const f of filas) {
        expect(f.periodKind).toBe("week");
        expect(f.periodStart).toBe(w.start);
        expect(f.branchId).toBe(branchAr);
        expect(f.tenantId).toBe(ENC_CTX.tenantId);
      }
      // Es el lunes de la zona de la sede (1 = lunes).
      expect(new Date(`${w.start}T12:00:00Z`).getUTCDay()).toBe(1);
      const guardados = filas.map((f) => f.userId);
      expect(guardados).not.toContain(d.id);
      expect(guardados).not.toContain(e.id);
    });

    it("el podio guardado es el mismo que muestra la pantalla del Olimpo en 'Semana pasada' de esa sede", async () => {
      await fijarEstreno(ventana("week").start);
      const a = await alumno({ aura: 30 });
      await alumno({ aura: 30 });
      await alumno({ aura: 20 });
      await alumno({ aura: 10 });
      const e = await alumno({ aura: 5 });

      await correr();

      const guardado = delPodioGuardado(await podios("week"), branchAr);
      const enPantalla = delTablero(await pantalla(e, "semana", branchAr));
      // La pantalla también muestra al de 10 y al de 5 (puestos 4 y 5): el podio son 1 a 3.
      expect(enPantalla).toHaveLength(3);
      expect(guardado).toEqual(enPantalla);
      // El mismo resultado mirando desde otro alumno.
      expect(delTablero(await pantalla(a, "semana", branchAr))).toEqual(
        guardado,
      );
      // Con el empate: 1, 1 y 3.
      expect(guardado.map((g) => g.puesto)).toEqual([1, 1, 3]);
    });

    it("solo cuenta la ventana cerrada: antes, después y el instante exacto de su fin quedan afuera", async () => {
      const w = ventana("week");
      await fijarEstreno(w.start);
      const ultimoMinuto = await alumno();
      const primerInstanteDeEsta = await alumno();
      const dosSemanasAtras = await alumno();
      const semanaEnCurso = await alumno();
      const adentro = await alumno({ aura: 10 });
      await fila(ultimoMinuto.id, 30, new Date(w.to.getTime() - UN_MINUTO));
      // `to` está EXCLUIDO: es el primer instante de la semana en curso.
      await fila(primerInstanteDeEsta.id, 40, w.to);
      await fila(
        dosSemanasAtras.id,
        50,
        new Date(w.from.getTime() - UN_MINUTO),
      );
      await fila(semanaEnCurso.id, 60, new Date(w.to.getTime() + 3_600_000));

      await correr();

      expect(resumen(await podios("week"))).toEqual(
        esperado([ultimoMinuto, 1, 30], [adentro, 2, 10]),
      );
    });
  });

  describe("el mes cerrado", () => {
    it("guarda el podio del mes con period_kind 'month' y el día 1 como inicio, igual que la tabla del mes", async () => {
      const m = ventana("month");
      await fijarEstreno(m.start);
      const a = await alumno({ kind: "month", aura: 50 });
      const b = await alumno({ kind: "month", aura: 50 });
      const c = await alumno({ kind: "month", aura: 40 });
      const d = await alumno({ kind: "month", aura: 10 });
      const e = await alumno({ kind: "month", aura: 5 });

      await correr();

      const filas = await podios("month");
      expect(resumen(filas)).toEqual(
        esperado([a, 1, 50], [b, 1, 50], [c, 3, 40]),
      );
      for (const f of filas) {
        expect(f.periodKind).toBe("month");
        expect(f.periodStart).toBe(m.start);
        expect(f.periodStart.slice(8)).toBe("01");
        expect(f.branchId).toBe(branchAr);
      }
      expect(filas.map((f) => f.userId)).not.toContain(d.id);
      expect(filas.map((f) => f.userId)).not.toContain(e.id);
      expect(await claveDe(podiumMarkKey("month", pais, tz))).toBe(m.start);
      // Y es lo que muestra la pantalla de la tabla del mes, mes pasado.
      expect(delPodioGuardado(filas, branchAr)).toEqual(
        delTablero(await pantalla(e, "mes", branchAr)),
      );
    });
  });

  describe("qué Aura cuenta (D-07)", () => {
    it("un movimiento de la semana EN CURSO no cuenta: quien solo tiene Aura de esta semana no aparece", async () => {
      const w = ventana("week");
      await fijarEstreno(w.start);
      const soloEstaSemana = await alumno();
      const conAura = await alumno({ aura: 5 });
      await fila(soloEstaSemana.id, 999, new Date(w.to.getTime() + UN_MINUTO));

      await correr();

      expect(resumen(await podios("week"))).toEqual(esperado([conAura, 1, 5]));
    });

    it("el podio sale de la tabla sumada, que incluye el regalo recibido (como la pantalla), y no de la de recibida", async () => {
      const w = ventana("week");
      await fijarEstreno(w.start);
      const soloAsistencia = await alumno({ aura: 50 });
      const conRegalo = await alumno({ aura: 40 });
      await fila(conRegalo.id, 30, dentroDe(w), {
        fuente: "social",
        referencia: GIFT_REFERENCE.gift,
      });

      await correr();

      const filas = await podios("week");
      // 40 de asistencia + 30 de regalo = 70 en la tabla sumada: va primero.
      expect(resumen(filas)).toEqual(
        esperado([conRegalo, 1, 70], [soloAsistencia, 2, 50]),
      );
      expect(delPodioGuardado(filas, branchAr)).toEqual(
        delTablero(await pantalla(soloAsistencia, "semana", branchAr)),
      );
      // La tabla de recibida es OTRA lista (solo el regalo, 30): el podio no sale de ahí.
      const recibida = await pantalla(soloAsistencia, "recibida", branchAr);
      expect(recibida.map((r) => [r.firstName, r.aura])).toEqual([
        [conRegalo.nombre, 30],
      ]);
      expect(delPodioGuardado(filas, branchAr)).not.toEqual(
        delTablero(recibida),
      );
      // No se guardó ningún podio de las tablas de recibida (solo 'week' y 'month').
      for (const f of await podios()) {
        expect(["week", "month"]).toContain(f.periodKind);
      }
    });
  });

  describe("sedes y privacidad", () => {
    it("dos sedes del mismo país y zona: cada una tiene su podio; el 4.º de una no entra aunque supere al 1.º de la otra", async () => {
      await fijarEstreno(ventana("week").start);
      const a1 = await alumno({ aura: 100 });
      const a2 = await alumno({ aura: 90 });
      const a3 = await alumno({ aura: 80 });
      const a4 = await alumno({ aura: 70 });
      const b1 = await alumno({ branchId: branchAr2, aura: 20 });
      const b2 = await alumno({ branchId: branchAr2, aura: 10 });

      await correr();

      const filas = await podios("week");
      expect(resumen(filas)).toEqual(
        esperado(
          [a1, 1, 100],
          [a2, 2, 90],
          [a3, 3, 80],
          [b1, 1, 20],
          [b2, 2, 10],
        ),
      );
      const sedeDe = new Map(filas.map((f) => [f.userId, f.branchId]));
      for (const p of [a1, a2, a3]) expect(sedeDe.get(p.id)).toBe(branchAr);
      for (const p of [b1, b2]) expect(sedeDe.get(p.id)).toBe(branchAr2);
      expect(sedeDe.has(a4.id)).toBe(false);
      // Cada sede, comparada con lo que ve un alumno de esa sede.
      expect(delPodioGuardado(filas, branchAr)).toEqual(
        delTablero(await pantalla(a4, "semana", branchAr)),
      );
      expect(delPodioGuardado(filas, branchAr2)).toEqual(
        delTablero(await pantalla(b2, "semana", branchAr2)),
      );
    });

    it("un oculto, un menor, uno sin plan en vigor y uno del equipo con mucha Aura no quedan guardados: el podio se completa con los visibles", async () => {
      await fijarEstreno(ventana("week").start);
      const oculto = await alumno({
        aura: 999,
        perfil: {
          ...ACEPTO,
          communityOlimpo: false,
          communityConsentAt: new Date(),
        },
      });
      const menor = await alumno({
        aura: 998,
        nacimiento: yearsAgo(todayInTz(tz, now), 16),
      });
      const sinPlan = await alumno({ aura: 997, plan: false });
      const delEquipo = await equipo(996);
      const v1 = await alumno({ aura: 30 });
      const v2 = await alumno({ aura: 20 });
      const v3 = await alumno({ aura: 10 });
      const v4 = await alumno({ aura: 5 });

      await correr();

      const filas = await podios("week");
      const guardados = filas.map((f) => f.userId);
      expect(guardados, "oculto en la comunidad").not.toContain(oculto.id);
      expect(guardados, "menor de edad").not.toContain(menor.id);
      expect(guardados, "sin plan en vigor").not.toContain(sinPlan.id);
      expect(guardados, "del equipo").not.toContain(delEquipo.id);
      expect(guardados, "cuarto visible").not.toContain(v4.id);
      expect(resumen(filas)).toEqual(
        esperado([v1, 1, 30], [v2, 2, 20], [v3, 3, 10]),
      );
    });
  });

  // ── Estreno (D-08) ─────────────────────────────────────────────────────────

  describe("fecha de estreno", () => {
    it("estreno el día siguiente al fin de la semana cerrada: no se guarda nada y la marca no se escribe", async () => {
      const w = ventana("week");
      const estreno = addDays(w.end, 1);
      await fijarEstreno(estreno);
      await alumno({ aura: 30 });
      await alumno({ aura: 20 });

      await correr();

      expect(await podios("week")).toEqual([]);
      expect(await claveDe(podiumMarkKey("week", pais, tz))).toBeNull();
      // La fecha de estreno quedó como estaba: el cierre no la pisa.
      expect(await claveDe(ACHIEVEMENTS_LAUNCH_SETTING_KEY)).toBe(estreno);
    });

    it("estreno el último día de la semana cerrada: se guarda (el día del estreno es inclusivo)", async () => {
      const w = ventana("week");
      await fijarEstreno(w.end);
      const a = await alumno({ aura: 30 });
      const b = await alumno({ aura: 20 });

      await correr();

      expect(resumen(await podios("week"))).toEqual(
        esperado([a, 1, 30], [b, 2, 20]),
      );
      expect(await claveDe(podiumMarkKey("week", pais, tz))).toBe(w.start);
    });

    it("estreno a mitad de la semana cerrada: la semana que estaba en curso ese día sí se guarda", async () => {
      const w = ventana("week");
      await fijarEstreno(addDays(w.start, 3));
      const a = await alumno({ aura: 30 });

      await correr();

      expect(resumen(await podios("week"))).toEqual(esperado([a, 1, 30]));
    });

    it("sin fecha de estreno guardada: la primera corrida la escribe (hoy de la zona), no guarda el período ya cerrado y una segunda no la cambia", async () => {
      await fijarEstreno(null);
      await alumno({ aura: 30 });
      await alumno({ aura: 20 });
      const hoy = await hoyMasTempranoDeLasZonas();

      await correr();

      expect(await claveDe(ACHIEVEMENTS_LAUNCH_SETTING_KEY)).toBe(hoy);
      expect(hoy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(await podios()).toEqual([]);

      // Se corre la fecha a otro día: el cierre no la pisa.
      const otra = addDays(hoy, 3);
      await fijarEstreno(otra);
      await correr();
      expect(await claveDe(ACHIEVEMENTS_LAUNCH_SETTING_KEY)).toBe(otra);
      expect(await podios()).toEqual([]);
    });
  });

  // ── Idempotencia y marca ───────────────────────────────────────────────────

  describe("idempotencia y marca", () => {
    it("dos corridas seguidas dejan las mismas filas y la segunda no cierra nada", async () => {
      await fijarEstreno(ventana("week").start);
      const a = await alumno({ aura: 30 });
      const b = await alumno({ aura: 20 });
      const c = await alumno({ aura: 10 });

      const primera = await correr();
      const despuesDeLaPrimera = await podios("week");
      const segunda = await correr();

      expect(primera.periods).toBeGreaterThanOrEqual(1);
      expect(segunda).toEqual({ periods: 0, rows: 0 });
      const despuesDeLaSegunda = await podios("week");
      expect(despuesDeLaSegunda).toHaveLength(3);
      expect(despuesDeLaSegunda.map((f) => f.id)).toEqual(
        despuesDeLaPrimera.map((f) => f.id),
      );
      expect(resumen(despuesDeLaSegunda)).toEqual(
        esperado([a, 1, 30], [b, 2, 20], [c, 3, 10]),
      );
    });

    it("dos corridas a la vez dejan las mismas filas, una por alumno, y ninguna lanza", async () => {
      const w = ventana("week");
      await fijarEstreno(w.start);
      const a = await alumno({ aura: 30 });
      const b = await alumno({ aura: 20 });
      const c = await alumno({ aura: 10 });

      // Un error de un período no sube (se registra): si un proceso perdiera un
      // bloqueo, el otro igual guarda y el próximo tick repite. Lo que se exige
      // es que no haya filas repetidas ni una excepción.
      const resultados = await Promise.all([
        correr({ tolerarErrores: true }),
        correr({ tolerarErrores: true }),
      ]);

      expect(resultados).toHaveLength(2);
      const filas = await podios("week");
      expect(filas).toHaveLength(3);
      expect(new Set(filas.map((f) => f.userId)).size).toBe(3);
      expect(resumen(filas)).toEqual(
        esperado([a, 1, 30], [b, 2, 20], [c, 3, 10]),
      );
      expect(await claveDe(podiumMarkKey("week", pais, tz))).toBe(w.start);
    });

    it("la marca vale el lunes cerrado y manda: sin filas no se recalcula; sin marca se guarda de nuevo sin duplicar", async () => {
      const w = ventana("week");
      await fijarEstreno(w.start);
      const a = await alumno({ aura: 30 });
      const b = await alumno({ aura: 20 });
      const llave = podiumMarkKey("week", pais, tz);

      await correr();
      expect(await claveDe(llave)).toBe(w.start);
      const original = await podios("week");
      expect(original).toHaveLength(2);

      // Con la marca puesta no se recalcula, aunque falten las filas.
      await app.db
        .delete(schema.olimpoPodiums)
        .where(tenantWhere(schema.olimpoPodiums, ENC_CTX));
      await correr();
      expect(await podios("week")).toEqual([]);

      // Sin la marca se vuelve a guardar.
      await borrarClave(llave);
      await correr();
      const reguardadas = await podios("week");
      expect(resumen(reguardadas)).toEqual(esperado([a, 1, 30], [b, 2, 20]));
      expect(await claveDe(llave)).toBe(w.start);

      // Y repetir sin la marca no duplica ni pisa las filas ya guardadas.
      await borrarClave(llave);
      await correr();
      const otraVez = await podios("week");
      expect(otraVez).toHaveLength(2);
      expect(otraVez.map((f) => f.id)).toEqual(reguardadas.map((f) => f.id));
    });
  });

  describe("gamificación apagada", () => {
    it("no guarda nada ni escribe marcas, pero la fecha de estreno queda escrita", async () => {
      await fijarEstreno(null);
      await alumno({ aura: 30 });
      await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);
      const hoy = await hoyMasTempranoDeLasZonas();

      const res = await correr();

      expect(res).toEqual({ periods: 0, rows: 0 });
      expect(await podios()).toEqual([]);
      expect(await claveDe(podiumMarkKey("week", pais, tz))).toBeNull();
      expect(await claveDe(ACHIEVEMENTS_LAUNCH_SETTING_KEY)).toBe(hoy);
    });
  });

  // ── Zonas ──────────────────────────────────────────────────────────────────

  describe("cada zona con su calendario", () => {
    it("una sede de Madrid guarda su podio con el lunes de SU zona y no se mezcla con la de Buenos Aires", async () => {
      const wAr = ventana("week");
      const wEs = ventana("week", MADRID);
      await fijarEstreno(wAr.start < wEs.start ? wAr.start : wEs.start);
      const esA = await alumno({
        branchId: branchEs,
        zona: MADRID,
        aura: 30,
      });
      const esB = await alumno({
        branchId: branchEs,
        zona: MADRID,
        aura: 20,
      });
      const arA = await alumno({ aura: 50 });
      const arB = await alumno({ aura: 10 });

      await correr();

      const filas = await podios("week");
      expect(resumen(filas)).toEqual(
        esperado([esA, 1, 30], [esB, 2, 20], [arA, 1, 50], [arB, 2, 10]),
      );
      for (const f of filas) {
        const deMadrid = f.userId === esA.id || f.userId === esB.id;
        expect(f.branchId).toBe(deMadrid ? branchEs : branchAr);
        expect(f.periodStart).toBe(deMadrid ? wEs.start : wAr.start);
      }
      expect(await claveDe(podiumMarkKey("week", "ES", MADRID))).toBe(
        wEs.start,
      );
      expect(await claveDe(podiumMarkKey("week", pais, tz))).toBe(wAr.start);
      expect(delPodioGuardado(filas, branchEs)).toEqual(
        delTablero(await pantalla(esB, "semana", branchEs)),
      );
    });

    it("el domingo de Buenos Aires, Auckland ya cerró otra semana: cada zona guarda la suya", async () => {
      now = domingoAlMediodia();
      const wAr = ventana("week");
      const wNz = ventana("week", AUCKLAND);
      // Precondición: a esa hora Auckland ya está en el lunes siguiente.
      expect(wNz.start).not.toBe(wAr.start);
      await fijarEstreno(wAr.start < wNz.start ? wAr.start : wNz.start);
      const delSur = await alumno({
        branchId: branchNz,
        zona: AUCKLAND,
        aura: 70,
      });
      const delPlata = await alumno({ aura: 40 });

      await correr();

      const filas = await podios("week");
      expect(resumen(filas)).toEqual(
        esperado([delSur, 1, 70], [delPlata, 1, 40]),
      );
      const porUsuarioId = new Map(filas.map((f) => [f.userId, f]));
      expect(porUsuarioId.get(delSur.id)?.periodStart).toBe(wNz.start);
      expect(porUsuarioId.get(delSur.id)?.branchId).toBe(branchNz);
      expect(porUsuarioId.get(delPlata.id)?.periodStart).toBe(wAr.start);
      expect(porUsuarioId.get(delPlata.id)?.branchId).toBe(branchAr);
      expect(await claveDe(podiumMarkKey("week", "NZ", AUCKLAND))).toBe(
        wNz.start,
      );
      expect(await claveDe(podiumMarkKey("week", pais, tz))).toBe(wAr.start);
    });
  });

  // ── Otro gimnasio ──────────────────────────────────────────────────────────

  describe("otro gimnasio", () => {
    it("cada gimnasio cierra con lo suyo: ninguna fila cruza, ni el Aura de uno corre el puesto del otro", async () => {
      await fijarEstreno(ventana("week").start);
      const delTemplo = await alumno({ aura: 30 });

      const gym2 = await seedSecondTenant(app);
      segundoUsado = true;
      const ctx2: TenantContext = { tenantId: TENANT_DOS };
      const socio = gym2.socios[0];
      const [sede2] = await app.db
        .select({
          zona: schema.branches.timezone,
          country: schema.branches.country,
        })
        .from(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, ctx2),
            eq(schema.branches.id, gym2.branchId),
          ),
        );
      const zona2 = sede2.zona ?? DEFAULT_TENANT_TIMEZONE;
      const w2 = olimpoPeriodWindow("week", zona2, now, "pasada");
      await app.db.insert(schema.subscriptions).values(
        tenantValues(ctx2, {
          userId: socio.id,
          planId: gym2.planId,
          branchId: gym2.branchId,
          status: "active" as const,
          startDate: addDays(today, -10),
          endDate: addDays(today, 40),
          pricePaid: 15000,
          currency: "ARS" as const,
          priceTypeApplied: "regular" as const,
        }),
      );
      await app.db
        .insert(schema.memberProfiles)
        .values(tenantValues(ctx2, { userId: socio.id, ...ACEPTO }));
      await fila(socio.id, 999, dentroDe(w2), { ctx: ctx2 });
      await fijarEstreno(w2.start, ctx2);
      await setModuleFlag(app, TENANT_DOS, "templo-gamification", true);

      try {
        // El cierre del gimnasio 1: solo escribe filas con su tenant_id.
        await correr();
        expect(resumen(await podios("week"))).toEqual(
          esperado([delTemplo, 1, 30]),
        );
        expect(await podios(undefined, ctx2)).toEqual([]);
        expect(
          await claveDe(podiumMarkKey("week", sede2.country, zona2), ctx2),
        ).toBeNull();

        // El cierre del gimnasio 2: sus filas con su tenant_id, y las del 1 intactas.
        const delUno = await podios();
        await correr({ ctx: ctx2 });
        const delDos = await podios(undefined, ctx2);
        expect(delDos.map((f) => [f.userId, f.podiumPlace, f.aura])).toEqual([
          [socio.id, 1, 999],
        ]);
        for (const f of delDos) {
          expect(f.tenantId).toBe(TENANT_DOS);
          expect(f.branchId).toBe(gym2.branchId);
        }
        expect((await podios()).map((f) => f.id)).toEqual(
          delUno.map((f) => f.id),
        );
        expect(
          await claveDe(podiumMarkKey("week", sede2.country, zona2), ctx2),
        ).toBe(w2.start);
      } finally {
        await setModuleFlag(app, TENANT_DOS, "templo-gamification", false);
        await limpiarClaves(ctx2);
      }
    });
  });

  // ── Lectura de los podios de un alumno ─────────────────────────────────────

  describe("readUserPodiums", () => {
    it("devuelve los podios del alumno del más nuevo al más viejo (a igual fecha, el mes antes que la semana), con el fin de cada período, y nada de otro alumno", async () => {
      // Un mes que empieza en lunes: así se puede probar el empate de fecha con datos válidos.
      let inicio = ventana("month").start;
      for (let i = 0; i < 48; i += 1) {
        if (new Date(`${inicio}T12:00:00Z`).getUTCDay() === 1) break;
        inicio = addMonths(inicio, -1);
      }
      expect(new Date(`${inicio}T12:00:00Z`).getUTCDay()).toBe(1);

      const yo = await alumno();
      const otro = await alumno();
      const sinPodios = await alumno();
      const masNueva = addDays(inicio, 7);
      const masVieja = addDays(inicio, -7);
      // Se insertan desordenadas a propósito.
      await insertarPodio(yo.id, "week", masVieja, 1, 20);
      await insertarPodio(yo.id, "week", inicio, 3, 30);
      await insertarPodio(yo.id, "week", masNueva, 1, 50);
      await insertarPodio(yo.id, "month", inicio, 2, 40);
      await insertarPodio(otro.id, "week", masNueva, 2, 45);

      const mios = await readUserPodiums(app.db, ENC_CTX, yo.id);

      expect(mios).toEqual([
        {
          kind: "week",
          start: masNueva,
          end: addDays(masNueva, 6),
          place: 1,
          aura: 50,
        },
        {
          kind: "month",
          start: inicio,
          end: addDays(addMonths(inicio, 1), -1),
          place: 2,
          aura: 40,
        },
        {
          kind: "week",
          start: inicio,
          end: addDays(inicio, 6),
          place: 3,
          aura: 30,
        },
        {
          kind: "week",
          start: masVieja,
          end: addDays(masVieja, 6),
          place: 1,
          aura: 20,
        },
      ]);
      // El fin del mes sale de la misma cuenta que usa el cierre.
      expect(periodEndOf("month", inicio)).toBe(mios[1].end);
      expect(await readUserPodiums(app.db, ENC_CTX, otro.id)).toEqual([
        {
          kind: "week",
          start: masNueva,
          end: addDays(masNueva, 6),
          place: 2,
          aura: 45,
        },
      ]);
      expect(await readUserPodiums(app.db, ENC_CTX, sinPodios.id)).toEqual([]);
    });
  });
});
