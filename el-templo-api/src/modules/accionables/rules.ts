/**
 * Accionables del profe (fase 222): reglas puras de los cinco grupos.
 *
 * Sin base de datos ni reloj propio: reciben los hechos de cada alumno
 * (`AccionableMemberFacts`) y el contexto de la clase (`AccionablesContext`).
 * Son la única fuente de verdad de quién entra en cada grupo y qué dato se ve al
 * lado del nombre (DP-1); los planes 04 y 05 solo les pasan datos.
 *
 * - D-01: un alumno puede estar en varios grupos; en cada uno se ve solo su dato (D-19).
 * - D-02: orden fijo de los grupos; los vacíos no se mandan.
 * - D-04: sin filas de registro (`checkInRows: null`, rol sin permiso) el grupo
 *   "molestia" no existe.
 * - D-05: "prueba" entra por `isTrial`, por tener una invitación vigente o por ser un alumno que nunca
 *   empezó (`isTrialLike`); el dato lleva solo lo que haya (DP-6, DP-7) y, para el invitado,
 *   "Invitación · 1/3" (hotfix 2026-12-08).
 * - Auditoría 2026-12-08 (fila 3): el alumno (`isMemberRole`) sin ningún inicio va en "prueba" aunque su
 *   reserva sea común; una cuenta de coach, recepción o gestión sin inicio no entra en ningún grupo.
 * - D-06 / DP-5: "nuevo" son los días 1 a 30 desde `firstStartDate`, la MENOR entre la
 *   primera paga y la primera asistencia Wellhub (`firstStartDateOf`).
 * - D-07 / DP-3 / DP-4: "molestia" mira la ventana de 7 días que termina en la fecha de
 *   referencia; la molestia moderada sale solo con una "ninguna" posterior.
 * - D-09: "vuelve" con 14 días o más desde la asistencia anterior.
 * - D-10: "celebrar" usa `ageOnBirthday` y `milestoneInWindow` sin cambiar su regla.
 * - Hotfix 2026-12-08 (sin duplicados que se contradicen): el aniversario de "celebrar" sale solo a
 *   quien ya empezó y pasó su primer mes (`pastFirstMonth`), nunca en una prueba. "Nuevo" y "vuelve"
 *   no toman a la persona de prueba (ya está en "prueba", con su "2.ª prueba"), y "vuelve" no cuenta
 *   una asistencia anterior al inicio (la clase de prueba de alguien que después compró).
 * - Auditoría 2026-12-08 (fila 5): `firstStartDate` también cuenta la primera membresía regalada o del equipo
 *   (la arma `facts.ts`); "nuevo" sale igual que con una paga.
 * - Auditoría 2026-12-08 (fila 4): quien ya compró y cuya membresía empieza después de la clase sale en
 *   "nuevo" como "día 1 · 1.ª clase"; no es aniversario ni "vuelve".
 * - Auditoría 2026-12-08 (fila 2): el invitado con la cuenta "inactiva" y los accesos vigentes también trae
 *   su marca de invitación (`invitation-roster-tag.ts`); acá es `isTrialLike` como cualquier invitado.
 * - Auditoría 2026-12-08 (fila 6): quien está anotado por Wellhub y no tiene inicio empieza el día de la
 *   clase (`facts.ts`): "día 1 · 1.ª clase" en "nuevo".
 * - Auditoría 2026-12-08 (fila 9): el aniversario ("🎉 N en <gimnasio>") sale solo a quien viene viniendo:
 *   con una clase anterior de hace menos de 30 días (`ANIVERSARIO_MAX_AUSENCIA_DAYS`); el cumpleaños no cambia.
 * - 222.1 D-13 / DP-10: el dato de "nuevo" suma " · Tu camino 3/7 · último: ..." cuando el alumno
 *   es elegible a la tarjeta, la haya terminado o no (`comienzoReadCount !== null`); no cambia quién entra.
 */

import { ageOnBirthday } from "../shared/birthdays";
import { addDays } from "../shared/date-utils";
import { milestoneInWindow } from "../shared/tenure-milestones";
import { comienzoProfeLabel } from "../comienzo/rules";
import { ACCIONABLE_GROUP_TITLES } from "./texts";
import {
  ACCIONABLE_GROUP_KEYS,
  type AccionableGroupKey,
  type AccionableGroupMember,
  type AccionableGroupView,
  type AccionableInvitation,
  type AccionableMemberFacts,
  type AccionableQuestionnaire,
  type AccionableText,
  type AccionablesContext,
  type AccionablesView,
} from "./types";

const MS_PER_DAY = 86_400_000;

/** Días de "Nuevo" (D-06): del día 1 al 30. */
export const NUEVO_DAYS = 30;
/** Días sin venir para "Vuelve tras ausencia" (D-09). */
const VUELVE_MIN_DAYS = 14;
/** Días de ausencia a partir de los cuales ya no se muestra el aniversario ("viene viniendo", fila 9). */
export const ANIVERSARIO_MAX_AUSENCIA_DAYS = 30;
/** Largo de la ventana del registro del día, en días (DP-3). */
export const CHECKIN_WINDOW_DAYS = 7;

const SEP = " · ";

// ─── Helpers de fechas y números ─────────────────────────────────────────────

/** `to - from` en días, parseando las dos fechas como UTC. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / MS_PER_DAY);
}

/** 3 -> "3.ª" */
export function ordinalFem(n: number): string {
  return `${n}.ª`;
}

/** Edad cumplida a `date` (sin zona); null si la fecha de nacimiento no sirve. */
export function ageOn(dateOfBirth: string | null, date: string): number | null {
  if (dateOfBirth === null) return null;
  const dob = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateOfBirth);
  const target = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (dob === null || target === null) return null;
  const [, dy, dm, dd] = dob.map(Number);
  const [, ty, tm, td] = target.map(Number);
  let age = ty - dy;
  if (tm < dm || (tm === dm && td < dd)) age -= 1;
  return age < 0 ? null : age;
}

/**
 * DP-5 / D-06 (opción A de Franco): la fecha desde la que se cuenta "Nuevo" es la
 * MENOR entre la primera membresía paga y la primera asistencia por Wellhub, o la que
 * haya. Así quien viene de Wellhub hace un año y hoy compra su primera membresía no es
 * nuevo.
 */
export function firstStartDateOf(
  firstPaidDate: string | null,
  firstWellhubDate: string | null,
): string | null {
  if (firstPaidDate === null) return firstWellhubDate;
  if (firstWellhubDate === null) return firstPaidDate;
  return firstPaidDate <= firstWellhubDate ? firstPaidDate : firstWellhubDate;
}

// ─── Sesión de prueba (D-05, DP-6, DP-7) ─────────────────────────────────────

const AGE_RANGE_TEXT: Record<string, string> = {
  "18_24": "18 a 24 años",
  "25_34": "25 a 34 años",
  "35_50": "35 a 50 años",
  "50_plus": "más de 50 años",
};

const BACKGROUND_TEXT: Record<string, string> = {
  el_templo: "ya entrenó acá",
  nunca: "nunca entrenó en serio",
  gym: "viene del gimnasio con pesas",
  cardio: "hace running, natación o ciclismo",
  yoga_pilates: "hace yoga o pilates",
  calistenia: "hace calistenia",
  deje: "entrenaba pero dejó",
};

/** `nada` no se muestra (no hay dolor para contar). */
const PAIN_POINT_TEXT: Record<string, string> = {
  tiempo: "le falta tiempo",
  constancia: "empieza y no sigue",
  no_se_por_donde: "no sabe por dónde empezar",
  ambiente: "el gimnasio no le gustaba",
  resultados: "entrenó y no vio resultados",
};

const FREQUENCY_TEXT: Record<string, string> = {
  "2": "puede 2 días por semana",
  "3": "puede 3 días por semana",
  "4": "puede 4 días por semana",
  "5_plus": "puede 5 o más días por semana",
};

/** Texto de un valor del cuestionario; un valor desconocido o ausente no se muestra. */
function lookup(
  map: Record<string, string>,
  value: string | null | undefined,
): string | null {
  if (value === null || value === undefined) return null;
  // Object.hasOwn evita que "constructor" o "toString" salgan del prototipo.
  return Object.hasOwn(map, value) ? map[value] : null;
}

function questionnaireText(
  q: AccionableQuestionnaire | null,
  field: keyof AccionableQuestionnaire,
  map: Record<string, string>,
): string | null {
  return q === null ? null : lookup(map, q[field]);
}

/**
 * ¿Es una persona de prueba? Reserva de prueba, invitación vigente (invitado que todavía no compró) o,
 * auditoría 2026-12-08 (fila 3), un alumno (`users.role = 'member'`) que nunca empezó (ni membresía ni
 * Wellhub) aunque su reserva sea común. Una cuenta de coach, recepción o gestión sin inicio NO lo es.
 * Una sola regla para "prueba" y para las exclusiones de "nuevo", "vuelve" y el aniversario.
 */
export function isTrialLike(f: AccionableMemberFacts): boolean {
  return (
    f.isTrial ||
    f.invitation !== null ||
    (f.firstStartDate === null && f.isMemberRole)
  );
}

/** Mismo texto que la marca del roster (`InvitationTag.vue`): "Invitación · 1/3" o "Invitación". */
export function invitationLabel(invitation: AccionableInvitation): string {
  const { used, budget } = invitation;
  return used === null || budget === null
    ? "Invitación"
    : `Invitación${SEP}${used}/${budget}`;
}

/**
 * Dato de "Sesión de prueba": solo si es de prueba (`isTrialLike`); null si no hay nada que mostrar.
 * El invitado lleva primero su "Invitación · 1/3"; después, para todo el que es de prueba, la edad,
 * "2.ª prueba" y el cuestionario.
 */
export function pruebaDetail(
  f: AccionableMemberFacts,
  c: AccionablesContext,
): string | null {
  if (!isTrialLike(f)) return null;
  const parts: string[] = [];
  if (f.invitation !== null) parts.push(invitationLabel(f.invitation));
  appendTrialParts(parts, f, c);
  return parts.length > 0 ? parts.join(SEP) : null;
}

/** Edad, "2.ª prueba" y cuestionario de la persona de prueba. */
function appendTrialParts(
  parts: string[],
  f: AccionableMemberFacts,
  c: AccionablesContext,
): void {
  const age = ageOn(f.dateOfBirth, c.classDate);
  if (age !== null) {
    parts.push(age === 1 ? "1 año" : `${age} años`);
  } else {
    const range = questionnaireText(
      f.questionnaire,
      "ageRange",
      AGE_RANGE_TEXT,
    );
    if (range !== null) parts.push(range);
  }

  if (f.priorTrialCount >= 1) {
    parts.push(`${ordinalFem(f.priorTrialCount + 1)} prueba`);
  }

  const background = questionnaireText(
    f.questionnaire,
    "trainingBackground",
    BACKGROUND_TEXT,
  );
  if (background !== null) parts.push(background);
  const pain = questionnaireText(f.questionnaire, "painPoint", PAIN_POINT_TEXT);
  if (pain !== null) parts.push(pain);
  const frequency = questionnaireText(
    f.questionnaire,
    "trainingFrequency",
    FREQUENCY_TEXT,
  );
  if (frequency !== null) parts.push(frequency);
}

// ─── Para celebrar (D-10) ────────────────────────────────────────────────────

/**
 * ¿Ya es alumno y pasó su primer mes? (hotfix 2026-12-08). El aniversario se cuenta desde el alta
 * de la cuenta (D-10), pero solo tiene sentido para quien ya empezó: una cuenta creada hace tres
 * meses que hoy viene a su prueba, o que compró hace dos semanas, no cumple "3 meses en El Templo".
 */
export function pastFirstMonth(
  f: AccionableMemberFacts,
  c: AccionablesContext,
): boolean {
  if (f.firstStartDate === null) return false;
  return daysBetween(f.firstStartDate, c.classDate) + 1 > NUEVO_DAYS;
}

/**
 * Auditoría 2026-12-08 (fila 9): el aniversario es para quien viene viniendo: tiene una clase anterior y
 * pasaron menos de `ANIVERSARIO_MAX_AUSENCIA_DAYS` días desde ella. Quien nunca vino o vuelve tras 30 días
 * o más sin venir no lo ve (el aniversario no se arrastra a una vuelta tardía).
 */
function vieneViniendo(
  f: AccionableMemberFacts,
  c: AccionablesContext,
): boolean {
  if (f.previousAttendanceDate === null) return false;
  return (
    daysBetween(f.previousAttendanceDate, c.classDate) <
    ANIVERSARIO_MAX_AUSENCIA_DAYS
  );
}

/** Cumpleaños y/o aniversario; null = no entra. */
export function celebrarDetail(
  f: AccionableMemberFacts,
  c: AccionablesContext,
): string | null {
  const parts: string[] = [];

  const age = ageOnBirthday(f.dateOfBirth, c.classDate);
  if (age !== null) {
    parts.push(c.isClassToday ? `🎂 cumple ${age} hoy` : `🎂 cumple ${age}`);
  }

  if (
    f.createdAt !== null &&
    !isTrialLike(f) &&
    pastFirstMonth(f, c) &&
    vieneViniendo(f, c)
  ) {
    const milestone = milestoneInWindow(
      f.createdAt,
      f.previousAttendanceDate ?? f.createdAt,
      c.classDate,
    );
    if (milestone !== null) {
      parts.push(`🎉 ${milestone.label} en ${c.gymName}`);
    }
  }

  return parts.length > 0 ? parts.join(SEP) : null;
}

// ─── Nuevo (D-06, DP-5) ──────────────────────────────────────────────────────

/** "día 9 · 3.ª clase" (+ " · Tu camino 3/7 · último: Tu semana", D-13); null = no entra. */
export function nuevoDetail(
  f: AccionableMemberFacts,
  c: AccionablesContext,
): string | null {
  // La persona de prueba ya está en "prueba": no se repite como nueva el día que compra.
  if (isTrialLike(f)) return null;
  if (f.firstStartDate === null) return null;
  // Auditoría 2026-12-08 (fila 4): ya compró y su membresía empieza después de esta clase → día 1.
  const day =
    f.firstStartDate > c.classDate
      ? 1
      : daysBetween(f.firstStartDate, c.classDate) + 1;
  if (day > NUEVO_DAYS) return null;
  const base = `día ${day}${SEP}${ordinalFem(f.classesSinceStart + 1)} clase`;
  if (f.comienzoReadCount === null) return base;
  return `${base}${SEP}${comienzoProfeLabel(f.comienzoReadCount)}`;
}

// ─── Vuelve tras ausencia (D-09) ─────────────────────────────────────────────

/** "volvió después de 18 días" ("vuelve ..." en la vista futura); null = no entra. */
export function vuelveDetail(
  f: AccionableMemberFacts,
  c: AccionablesContext,
): string | null {
  // La persona de prueba ya está en "prueba" (con su "2.ª prueba" si vino antes).
  if (isTrialLike(f)) return null;
  if (f.previousAttendanceDate === null) return null;
  // Una asistencia anterior al inicio (su clase de prueba) no es una ausencia: está empezando.
  if (
    f.firstStartDate !== null &&
    f.previousAttendanceDate < f.firstStartDate
  ) {
    return null;
  }
  const days = daysBetween(f.previousAttendanceDate, c.classDate);
  if (days < VUELVE_MIN_DAYS) return null;
  return `${c.isFutureClass ? "vuelve" : "volvió"} después de ${days} días`;
}

// ─── Molestia o mal día (D-04, D-07, DP-3, DP-4) ─────────────────────────────

/** Zona de la molestia: " en hombros", " general" o "" (sin zona). */
function areaText(area: string | null): string {
  if (area === null || area.trim() === "") return "";
  return area === "general" ? " general" : ` en ${area}`;
}

/** "hoy", "ayer" o "hace N días", contado hasta la fecha de referencia. */
function whenText(date: string, referenceDate: string): string {
  const days = daysBetween(date, referenceDate);
  if (days <= 0) return "hoy";
  if (days === 1) return "ayer";
  return `hace ${days} días`;
}

/**
 * Lo negativo del registro del día y la molestia moderada reciente; null = no entra.
 * `checkInRows === null` (rol sin permiso, D-04) nunca entra.
 */
export function molestiaDetail(
  f: AccionableMemberFacts,
  c: AccionablesContext,
): string | null {
  if (f.checkInRows === null) return null;

  const windowStart = addDays(c.referenceDate, -(CHECKIN_WINDOW_DAYS - 1));
  const rows = f.checkInRows.filter(
    (r) => r.date >= windowStart && r.date <= c.referenceDate,
  );

  const parts: string[] = [];
  let moderateToday = false;

  // (a) Lo negativo del día de la clase: solo si se mira ese día (no en la vista futura).
  if (c.classDate === c.referenceDate) {
    const today = rows.filter((r) => r.date === c.classDate);
    if (today.some((r) => r.questionType === "energy" && r.value === "bajo")) {
      parts.push("poca energía (hoy)");
    }
    if (today.some((r) => r.questionType === "sleep" && r.value === "mal")) {
      parts.push("durmió mal (hoy)");
    }
    const sore = today.find(
      (r) => r.questionType === "soreness" && r.value === "moderada",
    );
    if (sore !== undefined) {
      moderateToday = true;
      parts.push(`molestia moderada${areaText(sore.bodyArea)} (hoy)`);
    }
  }

  // (b) La última molestia moderada de la ventana, si después no marcó "ninguna".
  if (!moderateToday) {
    const soreness = rows.filter((r) => r.questionType === "soreness");
    let lastModerate: (typeof soreness)[number] | null = null;
    for (const r of soreness) {
      if (
        r.value === "moderada" &&
        (lastModerate === null || r.date >= lastModerate.date)
      ) {
        lastModerate = r;
      }
    }
    if (lastModerate !== null) {
      const moderateDate = lastModerate.date;
      const cleared = soreness.some(
        (r) => r.value === "ninguna" && r.date > moderateDate,
      );
      if (!cleared) {
        parts.push(
          `molestia moderada${areaText(lastModerate.bodyArea)} (${whenText(moderateDate, c.referenceDate)})`,
        );
      }
    }
  }

  return parts.length > 0 ? parts.join(SEP) : null;
}

// ─── Armado de los grupos (D-01, D-02, D-19) ─────────────────────────────────

const DETAIL_FNS: Record<
  AccionableGroupKey,
  (f: AccionableMemberFacts, c: AccionablesContext) => string | null
> = {
  prueba: pruebaDetail,
  celebrar: celebrarDetail,
  nuevo: nuevoDetail,
  vuelve: vuelveDetail,
  molestia: molestiaDetail,
};

/**
 * Arma los grupos en el orden de `ACCIONABLE_GROUP_KEYS`, con los alumnos en el orden
 * de `facts` y sin los grupos vacíos. "prueba" se define por `isTrialLike` (el dato puede
 * ser null); en los demás grupos, un dato no null significa que entra.
 */
export function classifyAccionables(
  facts: AccionableMemberFacts[],
  c: AccionablesContext,
  texts: Record<AccionableGroupKey, AccionableText>,
): Pick<AccionablesView, "groups"> {
  const groups: AccionableGroupView[] = [];
  for (const key of ACCIONABLE_GROUP_KEYS) {
    const members: AccionableGroupMember[] = [];
    for (const f of facts) {
      const detail = DETAIL_FNS[key](f, c);
      const isMember = key === "prueba" ? isTrialLike(f) : detail !== null;
      if (isMember) members.push({ memberId: f.memberId, detail });
    }
    if (members.length === 0) continue;
    const text = texts[key];
    groups.push({
      key,
      title: ACCIONABLE_GROUP_TITLES[key],
      context: text.context,
      bullets: text.bullets.map((b) => ({ lead: b.lead, body: b.body })),
      members,
    });
  }
  return { groups };
}
