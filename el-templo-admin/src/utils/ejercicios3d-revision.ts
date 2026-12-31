/**
 * Revisión de los ejercicios con cuerpo 3D: la cuenta de qué le falta revisar a cada persona y
 * cómo viene cada ejercicio. Funciones puras, sin red: los datos llegan de
 * GET /api/admin/exercises-3d/reviews y la lista de ejercicios viaja en el propio admin.
 */

export type Veredicto3d = 'pass' | 'fail';

/** Una revisión tal como la devuelve el API. */
export interface Revision3d {
  id: number;
  exerciseKey: string;
  revision: number;
  verdict: Veredicto3d;
  comment: string | null;
  reviewerUserId: number;
  reviewerName: string;
  updatedAt: string;
}

/** Lo mínimo que hace falta saber de un ejercicio para armar la cola. */
export interface EjercicioRevisable {
  clave: string;
  revision?: number;
}

/** La versión vigente del dibujo: 1 si el ejercicio todavía no se corrigió nunca. */
export function revisionDe(ejercicio: EjercicioRevisable): number {
  return ejercicio.revision ?? 1;
}

/** Las revisiones de la versión vigente de un ejercicio (las de versiones viejas ya no cuentan). */
export function revisionesVigentes(
  ejercicio: EjercicioRevisable,
  revisiones: readonly Revision3d[]
): Revision3d[] {
  const vigente = revisionDe(ejercicio);
  return revisiones.filter((r) => r.exerciseKey === ejercicio.clave && r.revision === vigente);
}

/** Lo que esta persona dijo de la versión vigente del ejercicio, si ya la revisó. */
export function miRevision(
  ejercicio: EjercicioRevisable,
  revisiones: readonly Revision3d[],
  miId: number
): Revision3d | null {
  return revisionesVigentes(ejercicio, revisiones).find((r) => r.reviewerUserId === miId) ?? null;
}

/** Los ejercicios que a esta persona le falta revisar, en el orden de la lista. */
export function pendientesDe<E extends EjercicioRevisable>(
  ejercicios: readonly E[],
  revisiones: readonly Revision3d[],
  miId: number
): E[] {
  return ejercicios.filter((e) => miRevision(e, revisiones, miId) === null);
}

/**
 * El siguiente de la cola después de `claveActual`: el primer pendiente que viene más adelante
 * en la lista y, si no hay, el primero de los pendientes (da la vuelta). `null` = no queda nada.
 */
export function siguientePendiente<E extends EjercicioRevisable>(
  ejercicios: readonly E[],
  revisiones: readonly Revision3d[],
  miId: number,
  claveActual: string | null
): E | null {
  const pendientes = pendientesDe(ejercicios, revisiones, miId).filter(
    (e) => e.clave !== claveActual
  );
  if (!pendientes.length) return null;
  const desde = ejercicios.findIndex((e) => e.clave === claveActual);
  return pendientes.find((e) => ejercicios.indexOf(e) > desde) ?? pendientes[0];
}

export type EstadoDeEjercicio = 'sin-revisar' | 'pasa' | 'no-pasa' | 'dividido';

export interface ResumenDeEjercicio {
  estado: EstadoDeEjercicio;
  pasan: number;
  noPasan: number;
  /** Revisiones vigentes que traen comentario, la más nueva primero. */
  comentarios: Revision3d[];
}

/** Cómo viene un ejercicio entre todos los que revisaron su versión vigente. */
export function resumenDe(
  ejercicio: EjercicioRevisable,
  revisiones: readonly Revision3d[]
): ResumenDeEjercicio {
  const vigentes = revisionesVigentes(ejercicio, revisiones);
  const pasan = vigentes.filter((r) => r.verdict === 'pass').length;
  const noPasan = vigentes.length - pasan;
  let estado: EstadoDeEjercicio = 'sin-revisar';
  if (pasan && noPasan) estado = 'dividido';
  else if (pasan) estado = 'pasa';
  else if (noPasan) estado = 'no-pasa';
  const comentarios = vigentes
    .filter((r) => r.comment)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return { estado, pasan, noPasan, comentarios };
}
