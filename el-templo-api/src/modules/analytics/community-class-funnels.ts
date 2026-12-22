// Module: analytics — embudos de Aura y de la lista de la clase (fase 231, plan 05)
/**
 * Módulo PURO: arma los embudos de B-5 que se cuentan por ASISTENCIA (cada
 * clase es una oportunidad de regalar o de mirar la lista). Nada de base ni de
 * reloj.
 *
 * Reglas comunes (REQ-08, D-15, D-21, PD-20, PD-21):
 * - Una asistencia entra en el alcance por la sede y el país de la PROPIA
 *   asistencia, no por la sede de la persona en la quincena.
 * - "Tiene la app" es `everOpenedApp` de la ficha de ESA quincena (D-21), no
 *   `hasApp`. La ficha se busca en el mapa completo de la quincena: la persona
 *   puede tener otra sede ese período y no estar en el mapa recortado.
 * - Cada paso exige los anteriores y se divide por el paso MEDIDO anterior.
 * - `lost` es la resta contra el paso medido anterior; `worst` marca uno solo
 *   (el de mayor pérdida, el primero si empatan) y ninguno si nadie se pierde.
 *
 * `dataset.appDays` ya trae un día de margen a cada lado de las dos quincenas:
 * el día siguiente al último domingo cuenta aunque caiga en la quincena que
 * sigue. No se recorta a la quincena.
 */

import { addDays } from "../shared/date-utils";
import { isWellhubAttendanceSource } from "../shared/wellhub-sources";
import { isWithin, ratio } from "./community-definitions";
import type { CommunityAttendance, CommunityDataset } from "./community-loader";
import {
  inScope,
  type PeriodFichas,
  type PersonInPeriod,
} from "./community-people";
import { unmeasured } from "./community-unmeasured";
import type {
  GiftFunnelBlock,
  ListFunnelBlock,
  Quincena,
  Scope,
  StepValue,
} from "./community-types";

type FunnelScope = Pick<Scope, "branchId" | "country">;
type Test = (attendance: CommunityAttendance) => boolean;
type Fichas = Map<number, PersonInPeriod>;

/** D-15: las asistencias de la quincena que caen en el alcance por SU sede y SU país. */
function attendancesOf(
  dataset: CommunityDataset,
  period: Quincena,
  scope: FunnelScope,
): CommunityAttendance[] {
  return dataset.attendances.filter(
    (attendance) =>
      isWithin(attendance.sessionDate, period) &&
      inScope(
        {
          branchId: attendance.branchId,
          country: dataset.branches.get(attendance.branchId)?.country ?? "",
        },
        scope,
      ),
  );
}

/**
 * Cuántas asistencias llegan a cada paso: cada una cuenta mientras pase las
 * condiciones en orden, así cada paso es un subconjunto del anterior.
 */
function chainCounts(
  rows: readonly CommunityAttendance[],
  tests: readonly Test[],
): number[] {
  const counts = tests.map(() => 0);
  for (const row of rows) {
    for (let step = 0; step < tests.length; step += 1) {
      if (!tests[step](row)) break;
      counts[step] += 1;
    }
  }
  return counts;
}

/** El primer paso es la base de la cuenta (`ratio` null); los demás, sobre el anterior. */
function stepValues(counts: readonly number[]): StepValue[] {
  return counts.map((count, step) => ({
    count,
    ratio: step === 0 ? null : ratio(count, counts[step - 1]),
  }));
}

/** Lo que se pierde en cada paso respecto del medido anterior; el primero no pierde. */
function lostBetween(counts: readonly number[]): (number | null)[] {
  return counts.map((count, step) =>
    step === 0 ? null : counts[step - 1] - count,
  );
}

/** Índice del paso con más pérdida (el primero si empatan); -1 si nadie se pierde. */
function worstStep(lost: readonly (number | null)[]): number {
  let worst = -1;
  let most = 0;
  lost.forEach((value, step) => {
    if (value !== null && value > most) {
      most = value;
      worst = step;
    }
  });
  return worst;
}

const attendedTest: Test = () => true;

/** D-21: "tiene la app" mira la ficha de la quincena de la columna. */
function hasAppTest(fichas: Fichas): Test {
  return (attendance) => fichas.get(attendance.userId)?.everOpenedApp === true;
}

/** Abrió la app el día de la clase o el que se indica (+1 Aura, -1 lista). */
function openedAppTest(dataset: CommunityDataset, otherDay: 1 | -1): Test {
  return (attendance) => {
    const days = dataset.appDays.get(attendance.userId);
    if (days === undefined) return false;
    return (
      days.has(attendance.sessionDate) ||
      days.has(addDays(attendance.sessionDate, otherDay))
    );
  };
}

// ---------------------------------------------------------------------------
// Aura
// ---------------------------------------------------------------------------

const GIFT_STEPS = [
  { key: "attended", label: "Asistencias", at: 0 },
  { key: "has_app", label: "El alumno tiene la app", at: 1 },
  { key: "opened_app", label: "Abrió la app ese día o el siguiente", at: 2 },
  { key: "gift_sheet", label: "Abrió la hoja de regalar", at: null },
  { key: "gave", label: "Regaló Aura", at: 3 },
] as const;

/** PD-20: las asistencias que habilitaron un regalo vigente de alumno. */
function giftAttendanceIds(dataset: CommunityDataset): Set<number> {
  const ids = new Set<number>();
  for (const gift of dataset.gifts) {
    if (gift.kind === "alumno" && gift.giverAttendanceId !== null) {
      ids.add(gift.giverAttendanceId);
    }
  }
  return ids;
}

/** Los pasos medidos del embudo de Aura, en orden. */
function giftCounts(
  dataset: CommunityDataset,
  fichas: Fichas,
  rows: readonly CommunityAttendance[],
  gaveFrom: ReadonlySet<number>,
): number[] {
  return chainCounts(rows, [
    attendedTest,
    hasAppTest(fichas),
    openedAppTest(dataset, 1),
    (attendance) => gaveFrom.has(attendance.id),
  ]);
}

/**
 * B-5, Aura: asistió, tiene la app, abrió la app, abrió la hoja (sin medir) y
 * regaló, partido por cómo se tomó la asistencia (REQ-09).
 */
export function buildGiftFunnel(
  dataset: CommunityDataset,
  fichas: PeriodFichas,
  scope: FunnelScope,
): GiftFunnelBlock {
  const rows = attendancesOf(dataset, dataset.periods.current, scope);
  const bySource = {
    all: rows,
    qr: rows.filter((row) => row.source === "qr"),
    manual: rows.filter((row) => row.source === "manual"),
    wellhub: rows.filter((row) => isWellhubAttendanceSource(row.source)),
  };
  const gaveFrom = giftAttendanceIds(dataset);
  const countsOf = (list: readonly CommunityAttendance[]): number[] =>
    giftCounts(dataset, fichas.current, list, gaveFrom);
  const counts = {
    all: countsOf(bySource.all),
    qr: countsOf(bySource.qr),
    manual: countsOf(bySource.manual),
    wellhub: countsOf(bySource.wellhub),
  };
  const values = {
    all: stepValues(counts.all),
    qr: stepValues(counts.qr),
    manual: stepValues(counts.manual),
    wellhub: stepValues(counts.wellhub),
  };
  const lost = lostBetween(counts.all);
  const worst = worstStep(lost);

  const previous = giftCounts(
    dataset,
    fichas.previous,
    attendancesOf(dataset, dataset.periods.previous, scope),
    gaveFrom,
  );

  return {
    // El último paso sobre "abrió la app" de la quincena anterior.
    previousGave: ratio(previous[3], previous[2]),
    steps: GIFT_STEPS.map((step) => {
      if (step.at === null) {
        return {
          key: step.key,
          label: step.label,
          worst: false,
          lost: null,
          ...unmeasured("gift.sheet"),
          all: null,
          qr: null,
          manual: null,
          wellhub: null,
        };
      }
      return {
        key: step.key,
        label: step.label,
        worst: step.at === worst,
        lost: lost[step.at],
        measured: true as const,
        reason: null,
        since: null,
        all: values.all[step.at],
        qr: values.qr[step.at],
        manual: values.manual[step.at],
        wellhub: values.wellhub[step.at],
      };
    }),
  };
}

// ---------------------------------------------------------------------------
// Lista de la clase
// ---------------------------------------------------------------------------

const LIST_STEPS = [
  { key: "attended", label: "Asistencias" },
  { key: "has_app", label: "El alumno tiene la app" },
  { key: "opened_app", label: "Abrió la app ese día o el anterior" },
  { key: "opened_list", label: "Abrió la lista de esa clase" },
] as const;

/** PD-21: existe su fila de lista para ese horario y esa clase, sin importar cuándo la abrió. */
function listOpenedTest(dataset: CommunityDataset): Test {
  const opened = new Set(
    dataset.listOpens.map(
      (open) => `${open.userId}|${open.scheduleId}|${open.sessionDate}`,
    ),
  );
  return (attendance) =>
    attendance.scheduleId !== null &&
    opened.has(
      `${attendance.userId}|${attendance.scheduleId}|${attendance.sessionDate}`,
    );
}

function listCounts(
  dataset: CommunityDataset,
  fichas: Fichas,
  period: Quincena,
  scope: FunnelScope,
  listOpened: Test,
): number[] {
  return chainCounts(attendancesOf(dataset, period, scope), [
    attendedTest,
    hasAppTest(fichas),
    openedAppTest(dataset, -1),
    listOpened,
  ]);
}

/** B-5, lista de la clase: asistió, tiene la app, abrió la app y abrió la lista de esa clase. */
export function buildListFunnel(
  dataset: CommunityDataset,
  fichas: PeriodFichas,
  scope: FunnelScope,
): ListFunnelBlock {
  const listOpened = listOpenedTest(dataset);
  const current = listCounts(
    dataset,
    fichas.current,
    dataset.periods.current,
    scope,
    listOpened,
  );
  const previous = listCounts(
    dataset,
    fichas.previous,
    dataset.periods.previous,
    scope,
    listOpened,
  );
  const currentValues = stepValues(current);
  const previousValues = stepValues(previous);
  const lost = lostBetween(current);
  const worst = worstStep(lost);
  return {
    steps: LIST_STEPS.map((step, index) => ({
      key: step.key,
      label: step.label,
      worst: index === worst,
      lost: lost[index],
      current: currentValues[index],
      previous: previousValues[index],
    })),
  };
}
