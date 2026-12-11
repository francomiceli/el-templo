// Module: share — tipos de pieza para compartir (fase 223, plan 03b)
//
// Hoja: sin imports de valor, la usan las reglas, el registro y las rutas.
import type { ExerciseLine } from "./year-exercise-lines";

/** Tipos de pieza que se pueden compartir. */
export const PIECE_KINDS = [
  "invite",
  "week",
  "month",
  "year",
  "achievement",
] as const;

export type PieceKind = (typeof PIECE_KINDS)[number];

/**
 * Qué es `ref` por tipo de pieza:
 * - invite: siempre 0 (una sola invitación por alumno).
 * - week: el lunes de esa semana como entero YYYYMMDD.
 * - month: el mes como entero YYYYMM.
 * - year: año * 10 + n (fase 225): n = 0 es la entrada, 1 a 6 son las tarjetas.
 * - achievement: el id del logro.
 */
export interface PieceKey {
  kind: PieceKind;
  ref: number;
}

/**
 * D-09: si dos piezas coinciden, gana la de período más largo. La invitación y
 * el logro no son de un período (0), después semana, mes y año.
 */
export const PIECE_PERIOD_RANK: Record<PieceKind, number> = {
  invite: 0,
  achievement: 0,
  week: 1,
  month: 2,
  year: 3,
};

/**
 * Contenido que la app dibuja de una pieza (fase 223, plan 07). `exercises` son las líneas
 * «+ de N» del resumen del año (225.1, D-14): las piezas `week` y `month` traen acá las suyas,
 * como máximo 4 (una por familia); `invite` y `year` mandan `[]`. El título y la unidad de la
 * pieza los arma la app según su tipo. `messageLead` es la frase que acompaña al link en el
 * texto compartido. Este contrato lo espeja la app en `el-templo-app/src/modules/share/types.ts`.
 */
export interface PieceContent {
  kicker: string;
  hero: { value: string; unit: string };
  exercises: ExerciseLine[];
  messageLead: string;
}

/** Una pieza lista para ofrecerle al alumno a pantalla completa al abrir la app. */
export interface SplashPiece {
  kind: PieceKind;
  ref: number;
  title: string;
  subtitle: string;
  content: PieceContent;
}
