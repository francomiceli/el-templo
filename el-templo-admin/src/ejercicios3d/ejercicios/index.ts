import type { Ejercicio3d } from '../tipos';
import { ABS_CRUNCH } from './abs-crunch';
import { CLOSE_SQUAT } from './close-squat';
import { DEADLIFT } from './deadlift';
import { DEEP_PU_KNEE } from './deep-pu-knee';
import { HANG_PASIVO_VERTICAL } from './hang-pasivo-vertical';
import { HT } from './ht';
import { PIKE_STANDING } from './pike-standing';
import { PLANK_FLOOR } from './plank-floor';
import { PU_HOR } from './pu-hor';
import { ROW_HORIZONTAL } from './row-horizontal';
import { ROW_A_LA_CINTURA_INCLINED } from './row-a-la-cintura-inclined';
import { ROW_INCLINED } from './row-inclined';
import { TABLE } from './table';
import { TTB_90_TUCK } from './ttb-90-tuck';

/** Todos los ejercicios con cuerpo 3D, de más a menos usado en las planificaciones de alfa. */
export const LISTA_EJERCICIOS_3D: Ejercicio3d[] = [
  CLOSE_SQUAT,
  TABLE,
  PIKE_STANDING,
  DEEP_PU_KNEE,
  HT,
  ROW_INCLINED,
  ROW_A_LA_CINTURA_INCLINED,
  PLANK_FLOOR,
  DEADLIFT,
  HANG_PASIVO_VERTICAL,
  TTB_90_TUCK,
  PU_HOR,
  ABS_CRUNCH,
  ROW_HORIZONTAL,
];

/** Los mismos, por nombre normalizado del catálogo. */
export const EJERCICIOS_3D: Record<string, Ejercicio3d> = Object.fromEntries(
  LISTA_EJERCICIOS_3D.map((e) => [e.clave, e])
);
