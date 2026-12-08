/**
 * Invariantes de "la lista del profe" sobre una grilla combinatoria (auditoría 2026-12-08).
 *
 * No repite los casos sueltos de `accionables-rules.test.ts`: genera el producto cartesiano de los
 * hechos de un alumno (prueba, invitación, inicio, última clase, cumpleaños, alta de la cuenta),
 * clasifica a CADA combinación sola y comprueba reglas que valen para toda la grilla. Las reglas
 * salen de la tabla de decisión del dueño, no de la implementación: las fechas se calculan acá con
 * aritmética propia (`isoDaysAgo`) y los "días desde el inicio" son el propio desplazamiento de la
 * grilla, sin llamar a `daysBetween` ni a ninguna regla de `rules.ts`.
 */

import { describe, it, expect } from "vitest";
import type {
  AccionableGroupKey,
  AccionableMemberFacts,
  AccionablesContext,
} from "../../src/modules/accionables/types";
import {
  DEFAULT_ACCIONABLE_TEXTS,
  resolveGymName,
} from "../../src/modules/accionables/texts";
import { classifyAccionables } from "../../src/modules/accionables/rules";

const CLASS_DATE = "2026-12-08";

const CTX: AccionablesContext = {
  classDate: CLASS_DATE,
  referenceDate: CLASS_DATE,
  isClassToday: true,
  isFutureClass: false,
  gymName: "El Templo",
};

const TEXTS = {
  prueba: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.prueba, "El Templo"),
  celebrar: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.celebrar, "El Templo"),
  nuevo: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.nuevo, "El Templo"),
  vuelve: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.vuelve, "El Templo"),
  molestia: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.molestia, "El Templo"),
};

/** `YYYY-MM-DD` de hace `days` días respecto de la clase (negativo = futuro). Aritmética propia. */
function isoDaysAgo(days: number): string {
  const [y, m, d] = CLASS_DATE.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d) - days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

// ─── La grilla ───────────────────────────────────────────────────────────────

/** Una combinación de la grilla; los desplazamientos son "hace N días" (negativo = futuro). */
interface Combo {
  isTrial: boolean;
  invitation: boolean;
  /** `users.role === 'member'` (false = cuenta de coach, recepción o gestión). */
  isMemberRole: boolean;
  /** Inicio (primera membresía) hace N días; null = nunca empezó. */
  startAgo: number | null;
  /** Última asistencia anterior a la clase hace N días; null = ninguna. */
  prevAgo: number | null;
  birthdayToday: boolean;
  /** Alta de la cuenta hace N días (91, 183, 365 y 800 caen en aniversarios de 3, 6, 12 y 24 meses). */
  createdAgo: number;
}

const START_AGO = [null, 400, 45, 30, 29, 10, 0, -5];
const PREV_AGO = [null, 1, 13, 14, 29, 30, 200];
const CREATED_AGO = [91, 183, 365, 366, 800];

function buildCombos(): Combo[] {
  const combos: Combo[] = [];
  for (const isTrial of [false, true]) {
    for (const invitation of [false, true]) {
      for (const isMemberRole of [false, true]) {
        for (const startAgo of START_AGO) {
          for (const prevAgo of PREV_AGO) {
            for (const birthdayToday of [false, true]) {
              for (const createdAgo of CREATED_AGO) {
                combos.push({
                  isTrial,
                  invitation,
                  isMemberRole,
                  startAgo,
                  prevAgo,
                  birthdayToday,
                  createdAgo,
                });
              }
            }
          }
        }
      }
    }
  }
  return combos;
}

function factsOf(c: Combo): AccionableMemberFacts {
  return {
    memberId: 1,
    isTrial: c.isTrial,
    invitation: c.invitation ? { used: 1, budget: 3 } : null,
    isMemberRole: c.isMemberRole,
    dateOfBirth: c.birthdayToday ? "1990-12-08" : "1990-03-01",
    createdAt: isoDaysAgo(c.createdAgo),
    questionnaire: null,
    priorTrialCount: 0,
    firstStartDate: c.startAgo === null ? null : isoDaysAgo(c.startAgo),
    classesSinceStart: 0,
    comienzoReadCount: null,
    previousAttendanceDate: c.prevAgo === null ? null : isoDaysAgo(c.prevAgo),
    checkInRows: [],
  };
}

/** Grupo -> dato que se le ve al alumno en ese grupo. */
type Placement = Map<AccionableGroupKey, string | null>;

interface Result {
  combo: Combo;
  groups: Placement;
}

const RESULTS: Result[] = buildCombos().map((combo) => {
  const view = classifyAccionables([factsOf(combo)], CTX, TEXTS);
  const groups: Placement = new Map();
  for (const g of view.groups) groups.set(g.key, g.members[0].detail);
  return { combo, groups };
});

/**
 * Comprueba `check` en cada combinación que cumple `applies` y devuelve las que lo violan (vacío =
 * el invariante vale). También exige que `applies` toque alguna combinación: si no, el invariante
 * pasaría en vacío.
 */
function violations(
  applies: (c: Combo) => boolean,
  check: (r: Result) => boolean,
): string[] {
  const subject = RESULTS.filter((r) => applies(r.combo));
  expect(subject.length).toBeGreaterThan(0);
  return subject
    .filter((r) => !check(r))
    .map(
      (r) => `${JSON.stringify(r.combo)} -> ${JSON.stringify([...r.groups])}`,
    );
}

function detailOf(r: Result, key: AccionableGroupKey): string {
  return r.groups.get(key) ?? "";
}

// ─── Invariantes ─────────────────────────────────────────────────────────────

describe("invariantes de la lista del profe (grilla combinatoria)", () => {
  it("la grilla es grande y cubre las combinaciones", () => {
    expect(RESULTS.length).toBe(2 * 2 * 2 * 8 * 7 * 2 * 5);
  });

  it("I-0a: todo invitado con marca está en 'prueba' y su dato empieza con 'Invitación'", () => {
    const bad = violations(
      (c) => c.invitation,
      (r) => detailOf(r, "prueba").startsWith("Invitación"),
    );
    expect(bad).toEqual([]);
  });

  it("I-0b: nadie de prueba o con invitación sale en 'nuevo', en 'vuelve' ni con aniversario", () => {
    const bad = violations(
      (c) => c.isTrial || c.invitation,
      (r) =>
        !r.groups.has("nuevo") &&
        !r.groups.has("vuelve") &&
        !detailOf(r, "celebrar").includes("🎉"),
    );
    expect(bad).toEqual([]);
  });

  it("I-0c: todo el que cumple años ese día está en 'celebrar'", () => {
    const bad = violations(
      (c) => c.birthdayToday,
      (r) => detailOf(r, "celebrar").includes("🎂"),
    );
    expect(bad).toEqual([]);
  });

  it("I-1: quien no es de prueba y empezó hace 0 a 29 días está en 'nuevo'", () => {
    const bad = violations(
      (c) =>
        !c.isTrial &&
        !c.invitation &&
        c.startAgo !== null &&
        c.startAgo >= 0 &&
        c.startAgo <= 29,
      (r) => r.groups.has("nuevo"),
    );
    expect(bad).toEqual([]);
  });

  it("I-2: quien no es de prueba y tiene el inicio en el futuro está en 'nuevo' como 'día 1' y no en 'vuelve'", () => {
    const bad = violations(
      (c) =>
        !c.isTrial && !c.invitation && c.startAgo !== null && c.startAgo < 0,
      (r) =>
        detailOf(r, "nuevo").startsWith("día 1 ") && !r.groups.has("vuelve"),
    );
    expect(bad).toEqual([]);
  });

  it("I-4a: todo alumno (rol member) sin inicio está en 'prueba' y no en 'nuevo' ni 'vuelve'", () => {
    const bad = violations(
      (c) => c.isMemberRole && c.startAgo === null,
      (r) =>
        r.groups.has("prueba") &&
        !r.groups.has("nuevo") &&
        !r.groups.has("vuelve"),
    );
    expect(bad).toEqual([]);
  });

  it("I-4b: una cuenta que no es de alumno, sin inicio ni reserva de prueba ni invitación, NO está en 'prueba'", () => {
    const bad = violations(
      (c) =>
        !c.isMemberRole && c.startAgo === null && !c.isTrial && !c.invitation,
      (r) => !r.groups.has("prueba"),
    );
    expect(bad).toEqual([]);
  });

  it("I-6: nadie que nunca vino o vuelve tras 30 días o más sin venir tiene aniversario; con menos de 30 días sí hay quien lo tiene", () => {
    const bad = violations(
      (c) => c.prevAgo === null || c.prevAgo >= 30,
      (r) => !detailOf(r, "celebrar").includes("🎉"),
    );
    expect(bad).toEqual([]);

    // Que no pase en vacío: con ausencia menor a 30 días el aniversario existe en la grilla.
    const conAniversario = RESULTS.filter(
      (r) =>
        r.combo.prevAgo !== null &&
        r.combo.prevAgo < 30 &&
        detailOf(r, "celebrar").includes("🎉"),
    );
    expect(conAniversario.length).toBeGreaterThan(0);
  });

  it("I-7: quien queda sin ningún grupo no es de prueba, empezó hace 30 días o más (o es una cuenta del equipo sin inicio), no cumple años y vino hace menos de 14 días, nunca vino o su última clase es anterior a su inicio", () => {
    const bad = violations(
      () => true,
      (r) => {
        if (r.groups.size > 0) return true;
        const c = r.combo;
        const noEsDePrueba =
          !c.isTrial &&
          !c.invitation &&
          !(c.startAgo === null && c.isMemberRole);
        const inicioViejo =
          c.startAgo === null ? !c.isMemberRole : c.startAgo >= 30;
        const vinoHaceMenosDe14 = c.prevAgo === null || c.prevAgo < 14;
        // Una clase anterior al inicio era la de prueba: no cuenta como ausencia.
        const claseAnteriorAlInicio =
          c.prevAgo !== null && c.startAgo !== null && c.prevAgo > c.startAgo;
        return (
          noEsDePrueba &&
          inicioViejo &&
          !c.birthdayToday &&
          (vinoHaceMenosDe14 || claseAnteriorAlInicio)
        );
      },
    );
    expect(bad).toEqual([]);
    // Que no pase en vacío: hay combinaciones sin ningún grupo.
    expect(RESULTS.some((r) => r.groups.size === 0)).toBe(true);
  });
});
