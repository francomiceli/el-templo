/**
 * Del rol de cada músculo en el ejercicio al color con que se pinta sobre la piel.
 *
 * El alumno no ve los cinco roles del profe sino tres grupos, igual que en anatomía
 * (`GRUPO_DE_ROL` en `el-templo-api/src/modules/anatomy/types.ts`): hace la fuerza, sostiene,
 * se estira. El antagonista no se muestra.
 */

import type { MusculoDelEjercicio, RolMuscular } from '../tipos';
import type { Cuerpo } from './cuerpo';
import { type Color, MAX_MUSCULOS } from './render';

export type GrupoMuscular = 'fuerte' | 'sostiene' | 'estira';

export const GRUPO_DE_ROL: Readonly<Record<RolMuscular, GrupoMuscular | null>> = {
  motor: 'fuerte',
  sinergista: 'fuerte',
  estabilizador: 'sostiene',
  antagonista: null,
  estira: 'estira',
};

export const GRUPOS: readonly GrupoMuscular[] = ['fuerte', 'sostiene', 'estira'];

export const TITULO_DE_GRUPO: Readonly<Record<GrupoMuscular, string>> = {
  fuerte: 'Hace la fuerza',
  sostiene: 'Sostiene',
  estira: 'Se estira',
};

/** Paleta cálida de la marca, sin azul. */
export const COLOR_DE_GRUPO: Readonly<Record<GrupoMuscular, Color>> = {
  fuerte: [0.86, 0.3, 0.14],
  sostiene: [0.83, 0.64, 0.25],
  estira: [0.5, 0.6, 0.36],
};

/** Qué tan fuerte se pinta cada rol: el motor principal se ve más que el que ayuda. */
const INTENSIDAD_DE_ROL: Readonly<Record<RolMuscular, number>> = {
  motor: 0.95,
  sinergista: 0.62,
  estabilizador: 0.6,
  antagonista: 0,
  estira: 0.6,
};

/** Nombres para mostrar. Espejo de `el-templo-api/src/modules/anatomy/content/musculos.ts`. */
export const NOMBRE_DE_MUSCULO: Readonly<Record<string, string>> = {
  dorsal: 'Dorsal ancho',
  redondo: 'Redondo mayor',
  romboides: 'Romboides y trapecio medio',
  'trap-inf': 'Trapecio inferior',
  'trap-sup': 'Trapecio superior',
  pectoral: 'Pectoral mayor',
  'delt-ant': 'Deltoides anterior',
  'delt-post': 'Deltoides posterior',
  triceps: 'Tríceps braquial',
  biceps: 'Bíceps braquial',
  braquial: 'Braquial y braquiorradial',
  antebrazo: 'Flexores de muñeca y dedos',
  serrato: 'Serrato anterior',
  manguito: 'Manguito rotador',
  'recto-abd': 'Recto abdominal',
  oblicuos: 'Oblicuos',
  erectores: 'Erectores espinales',
  cuadrado: 'Cuadrado lumbar',
  'gluteo-mayor': 'Glúteo mayor',
  'gluteo-medio': 'Glúteo medio y menor',
  vastos: 'Cuádriceps (vastos)',
  'recto-fem': 'Recto femoral',
  psoas: 'Iliopsoas (flexores de cadera)',
  isquios: 'Isquiotibiales',
  aductores: 'Aductores',
  gemelo: 'Gemelo',
  soleo: 'Sóleo',
  tibial: 'Tibial anterior',
};

const SUFIJO = { izq: 'L', der: 'R' } as const;

/** Índices de un músculo en la lista del cuerpo (uno por lado), o vacío si no tiene zona en la piel. */
export function indicesDeMusculo(cuerpo: Cuerpo, m: string, lado?: 'izq' | 'der'): number[] {
  const lista = cuerpo.json.musculos ?? [];
  const lados = lado ? [SUFIJO[lado]] : [SUFIJO.izq, SUFIJO.der];
  return lados.map((s) => lista.indexOf(`${m}.${s}`)).filter((i) => i >= 0 && i < MAX_MUSCULOS);
}

/** Colores e intensidades para el sombreador: 4 números por músculo del cuerpo. */
export function tintesDe(
  cuerpo: Cuerpo,
  musculos: readonly MusculoDelEjercicio[],
  destino: Float32Array = new Float32Array(MAX_MUSCULOS * 4)
): Float32Array {
  destino.fill(0);
  for (const x of musculos) {
    const grupo = GRUPO_DE_ROL[x.rol];
    if (!grupo) continue;
    const color = COLOR_DE_GRUPO[grupo];
    const intensidad = INTENSIDAD_DE_ROL[x.rol];
    for (const i of indicesDeMusculo(cuerpo, x.m, x.lado)) {
      // Si un músculo aparece dos veces, gana el rol más fuerte.
      if (destino[i * 4 + 3] >= intensidad) continue;
      destino.set([color[0], color[1], color[2], intensidad], i * 4);
    }
  }
  return destino;
}

export interface MusculoListado {
  m: string;
  nombre: string;
  rol: RolMuscular;
  /** `false` = músculo profundo, sin zona en la piel: solo aparece en la lista. */
  pintado: boolean;
}

/** Los músculos del ejercicio agrupados como los ve el alumno. */
export function listaPorGrupo(
  cuerpo: Cuerpo,
  musculos: readonly MusculoDelEjercicio[]
): Record<GrupoMuscular, MusculoListado[]> {
  const out: Record<GrupoMuscular, MusculoListado[]> = { fuerte: [], sostiene: [], estira: [] };
  for (const x of musculos) {
    const grupo = GRUPO_DE_ROL[x.rol];
    if (!grupo) continue;
    out[grupo].push({
      m: x.m,
      nombre: NOMBRE_DE_MUSCULO[x.m] ?? x.m,
      rol: x.rol,
      pintado: indicesDeMusculo(cuerpo, x.m, x.lado).length > 0,
    });
  }
  return out;
}
