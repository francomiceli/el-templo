/**
 * Reglas puras del camino nuevo "Tu primer mes" (fase 228, plan 04). Sin base de datos, sin reloj
 * y sin imports de Fastify: las fechas llegan como strings `YYYY-MM-DD`.
 *
 * - F-01: entra al camino nuevo todo member sin cuestionario viejo, sea cual sea su fecha de alta.
 * - F-02: saltear no frena el camino; cada clase habilita el siguiente ping pong.
 * - T-04: entrar es permanente (`caminoEnteredAt`), con el encendido prendido o apagado.
 * - T-05: apagado = no entra nadie nuevo, no sale el splash, los ping pongs no saltan solos.
 * - T-06: dos claves por gimnasio (`primer_mes.desde`, `primer_mes.activo`); inválida = apagado.
 * - T-07 / R-03: la tarjeta con ping pongs la ve quien entró por el camino nuevo o empieza desde la fecha de corte.
 * - T-10: el splash se ofrece una sola vez.
 * - T-23: el ping pong N (2..7) se habilita con N-1 clases; el I siempre.
 * - P-05: orden de los objetivos.
 * - P-12: salta solo un ping pong por día, el de número más bajo, nunca el I.
 */

import type { PainPoint } from "../onboarding/types";
import { parseComienzoDesde } from "../comienzo/rules";

export const CAMINO_STEP_COUNT = 7;
export const PRIMER_MES_DESDE_KEY = "primer_mes.desde";
export const PRIMER_MES_ACTIVO_KEY = "primer_mes.activo";

/** P-05: orden de los objetivos. */
export const CAMINO_GOALS = [
  "calistenia",
  "fuerza",
  "resistencia",
  "bajar_peso",
] as const;
export type CaminoGoal = (typeof CAMINO_GOALS)[number];

/** Los seis del cuestionario de onboarding, mismo orden que el enum del schema HTTP. */
export const CAMINO_PAIN_POINTS: readonly PainPoint[] = [
  "tiempo",
  "constancia",
  "no_se_por_donde",
  "ambiente",
  "resultados",
  "nada",
];

/** Único rol que hoy va al cuestionario (`router/guards.ts`). */
const CAMINO_ROLE = "member";

export interface PrimerMesConfig {
  desde: string | null;
  activo: boolean;
}

/** T-06: fecha real `YYYY-MM-DD`; cualquier otra cosa -> null. */
export function parsePrimerMesDesde(
  raw: string | null | undefined,
): string | null {
  return parseComienzoDesde(raw);
}

/** T-06: solo `"1"` (recortado) enciende. */
export function parsePrimerMesActivo(raw: string | null | undefined): boolean {
  return raw?.trim() === "1";
}

/** T-05, T-06: encendido = las dos claves válidas y activo. */
export function isPrimerMesOn(cfg: PrimerMesConfig): boolean {
  return cfg.activo && cfg.desde !== null;
}

export type CaminoMode = "nuevo" | "viejo";

/** F-01, T-04, T-05: modo de entrada y si hay que estampar `camino2_entered_at`. */
export function decideCaminoMode(i: {
  role: string | null;
  onboardingCompletedAt: Date | null;
  caminoEnteredAt: Date | null;
  on: boolean;
}): { mode: CaminoMode; stamp: boolean } {
  if (i.caminoEnteredAt !== null) return { mode: "nuevo", stamp: false };
  if (i.onboardingCompletedAt !== null) return { mode: "viejo", stamp: false };
  if (i.role === CAMINO_ROLE && i.on) return { mode: "nuevo", stamp: true };
  return { mode: "viejo", stamp: false };
}

export type CaminoCardKind = "pingpong" | "viejo" | "none";

/** T-05, T-07, R-03: qué tarjeta ve el alumno. */
export function resolveCaminoCard(i: {
  mode: CaminoMode;
  role: string | null;
  firstStartDate: string | null;
  cfg: PrimerMesConfig;
  completedCount: number;
}): CaminoCardKind {
  if (i.role !== CAMINO_ROLE) return "none";
  if (i.completedCount >= CAMINO_STEP_COUNT) return "none";
  if (i.mode === "nuevo") return "pingpong";
  if (
    isPrimerMesOn(i.cfg) &&
    i.cfg.desde !== null &&
    i.firstStartDate !== null &&
    i.firstStartDate >= i.cfg.desde
  ) {
    return "pingpong";
  }
  return "viejo";
}

export type CaminoStepStatus =
  | "completado"
  | "salteado"
  | "disponible"
  | "bloqueado";

/** T-05, T-10: el splash se ofrece una vez, solo en modo nuevo y encendido. */
export function isSplashPending(i: {
  mode: CaminoMode;
  on: boolean;
  splashOfferedAt: Date | null;
  step1: CaminoStepStatus;
}): boolean {
  return (
    i.mode === "nuevo" &&
    i.on &&
    i.splashOfferedAt === null &&
    i.step1 !== "completado" &&
    i.step1 !== "salteado"
  );
}

export interface CaminoStepRow {
  step: number;
  offeredAt: Date | null;
  skippedAt: Date | null;
  completedAt: Date | null;
}
export interface CaminoStepView {
  step: number;
  status: CaminoStepStatus;
}

function isValidStep(step: number): boolean {
  return Number.isInteger(step) && step >= 1 && step <= CAMINO_STEP_COUNT;
}

/** T-23: el I siempre; el N (2..7) con N-1 clases desde el inicio. */
export function isCaminoStepEnabled(
  step: number,
  classesSinceStart: number,
): boolean {
  if (!isValidStep(step)) return false;
  const classes = Number.isFinite(classesSinceStart)
    ? Math.max(0, Math.floor(classesSinceStart))
    : 0;
  if (step === 1) return true;
  return classes >= step - 1;
}

/** F-02, T-23: siempre 7 vistas en orden; completado > salteado > disponible > bloqueado. */
export function resolveCaminoSteps(i: {
  classesSinceStart: number;
  rows: readonly CaminoStepRow[];
}): CaminoStepView[] {
  const completed = new Set<number>();
  const skipped = new Set<number>();
  for (const r of i.rows) {
    if (!isValidStep(r.step)) continue;
    if (r.completedAt !== null) completed.add(r.step);
    if (r.skippedAt !== null) skipped.add(r.step);
  }
  const views: CaminoStepView[] = [];
  for (let step = 1; step <= CAMINO_STEP_COUNT; step++) {
    let status: CaminoStepStatus;
    if (completed.has(step)) status = "completado";
    else if (skipped.has(step)) status = "salteado";
    else if (isCaminoStepEnabled(step, i.classesSinceStart))
      status = "disponible";
    else status = "bloqueado";
    views.push({ step, status });
  }
  return views;
}

export type CaminoStepWrite =
  | { kind: "already" }
  | { kind: "locked" }
  | { kind: "invalid" }
  | { kind: "apply"; completesAll: boolean };

/** F-02, T-23: qué se puede escribir sobre un paso (el cliente manda `step` y `action`). */
export function decideCaminoStepWrite(
  steps: readonly CaminoStepView[],
  step: number,
  action: "complete" | "skip",
): CaminoStepWrite {
  if (!isValidStep(step)) return { kind: "invalid" };
  const view = steps.find((v) => v.step === step);
  if (view === undefined) return { kind: "invalid" };
  if (view.status === "bloqueado") return { kind: "locked" };
  if (view.status === "completado") return { kind: "already" };
  if (action === "skip" && view.status === "salteado")
    return { kind: "already" };
  const completesAll =
    action === "complete" &&
    steps.length === CAMINO_STEP_COUNT &&
    steps
      .filter((v) => v.step !== step)
      .every((v) => v.status === "completado");
  return { kind: "apply", completesAll };
}

/** P-12, T-11: el menor paso 2..7 disponible y nunca ofrecido; uno por día; el I nunca. */
export function pickCaminoAutoStep(i: {
  on: boolean;
  card: CaminoCardKind;
  steps: readonly CaminoStepView[];
  offered: ReadonlySet<number>;
  lastOfferDay: string | null;
  today: string;
}): number | null {
  if (!i.on || i.card !== "pingpong" || i.lastOfferDay === i.today) return null;
  const candidates = i.steps
    .filter(
      (v) => v.step >= 2 && v.status === "disponible" && !i.offered.has(v.step),
    )
    .map((v) => v.step);
  return candidates.length === 0 ? null : Math.min(...candidates);
}
