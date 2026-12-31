import type { Ejercicio3d } from '../tipos';
import { ROW_HORIZONTAL } from './row-horizontal';
import { ROW_INCLINED } from './row-inclined';

/** Ejercicios con cuerpo 3D, por nombre normalizado del catálogo. */
export const EJERCICIOS_3D: Record<string, Ejercicio3d> = {
  [ROW_INCLINED.clave]: ROW_INCLINED,
  [ROW_HORIZONTAL.clave]: ROW_HORIZONTAL,
};

export const LISTA_EJERCICIOS_3D: Ejercicio3d[] = Object.values(EJERCICIOS_3D);
