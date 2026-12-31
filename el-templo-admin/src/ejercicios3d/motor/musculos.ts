/**
 * Del rol de cada músculo en el ejercicio al color con que se pinta sobre la piel.
 *
 * El alumno no ve los cinco roles del profe sino tres grupos, igual que en anatomía
 * (`GRUPO_DE_ROL` en `el-templo-api/src/modules/anatomy/types.ts`): hace la fuerza, sostiene,
 * se estira. El antagonista no se muestra.
 */

import type { MusculoDelEjercicio, RolMuscular } from '../tipos';
import { AMBIENTE_POR_DEFECTO } from './ambiente';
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

/** Color de cada grupo en las leyendas: el mismo con que el ambiente los marca sobre el cuerpo. */
export const COLOR_DE_GRUPO: Readonly<Record<GrupoMuscular, Color>> = AMBIENTE_POR_DEFECTO.tintes;

/**
 * Número de rol que entiende el dibujado: 1 = hace la fuerza, 2 = ayuda, 3 = sostiene,
 * 4 = se estira. 0 = no se marca. Entre dos roles del mismo músculo gana el número más bajo.
 */
const NUMERO_DE_ROL: Readonly<Record<RolMuscular, number>> = {
  motor: 1,
  sinergista: 2,
  estabilizador: 3,
  estira: 4,
  antagonista: 0,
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

/** Lo que necesita el dibujado para marcar los músculos: 4 números por músculo del cuerpo (canal, rol, 0, 0). */
export function tintesDe(
  cuerpo: Cuerpo,
  musculos: readonly MusculoDelEjercicio[],
  destino: Float32Array = new Float32Array(MAX_MUSCULOS * 4)
): Float32Array {
  destino.fill(0);
  const canales = cuerpo.json.canales ?? [];
  for (const x of musculos) {
    const rol = NUMERO_DE_ROL[x.rol];
    if (rol === 0) continue;
    for (const i of indicesDeMusculo(cuerpo, x.m, x.lado)) {
      // Si un músculo aparece dos veces, gana el rol más fuerte.
      const anterior = destino[i * 4 + 1];
      if (anterior > 0 && anterior <= rol) continue;
      destino[i * 4] = canales[i] ?? 0;
      destino[i * 4 + 1] = rol;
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
