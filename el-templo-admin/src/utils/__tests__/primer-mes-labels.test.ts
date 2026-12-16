import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CAMINO_GOAL_LABELS,
  PAIN_POINT_LABELS,
  caminoGoalLabel,
  painPointLabel,
} from '../primer-mes-labels';

function readRepoFile(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');
}

/** Textos de todas las opciones `class="opt">TEXTO<` de un HTML aprobado, en orden. */
function optTexts(html: string): string[] {
  const out: string[] = [];
  const re = /class="opt">([^<]*)</g;
  let m: RegExpExecArray | null = re.exec(html);
  while (m !== null) {
    out.push(m[1] ?? '');
    m = re.exec(html);
  }
  return out;
}

/** ¿`needle` aparece como tramo contiguo y en el mismo orden dentro de `haystack`? */
function containsContiguous(haystack: string[], needle: string[]): boolean {
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    if (needle.every((value, j) => haystack[i + j] === value)) return true;
  }
  return false;
}

/** Pares `{ key: 'x', label: 'y' }` de camino-content.ts, en orden. */
function contentPairs(source: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const re = /\{ key: '([a-z_]+)', label: '([^']*)' \}/g;
  let m: RegExpExecArray | null = re.exec(source);
  while (m !== null) {
    out.push([m[1] ?? '', m[2] ?? '']);
    m = re.exec(source);
  }
  return out;
}

describe('caminoGoalLabel', () => {
  it.each([
    ['calistenia', 'Aprender calistenia'],
    ['fuerza', 'Ganar fuerza'],
    ['resistencia', 'Ganar resistencia'],
    ['bajar_peso', 'Bajar de peso'],
  ])('%s -> %s', (key, label) => {
    expect(caminoGoalLabel(key)).toBe(label);
  });

  it('null, undefined y vacío no muestran nada', () => {
    expect(caminoGoalLabel(null)).toBeNull();
    expect(caminoGoalLabel(undefined)).toBeNull();
    expect(caminoGoalLabel('')).toBeNull();
  });

  it('una clave desconocida se muestra cruda', () => {
    expect(caminoGoalLabel('otra_cosa')).toBe('otra_cosa');
  });

  it('claves heredadas de Object no devuelven funciones', () => {
    expect(caminoGoalLabel('constructor')).toBe('constructor');
    expect(caminoGoalLabel('toString')).toBe('toString');
  });
});

describe('painPointLabel', () => {
  it.each([
    ['tiempo', 'No tengo tiempo'],
    ['constancia', 'Siempre empiezo y no sigo'],
    ['no_se_por_donde', 'No sé por dónde empezar'],
    ['ambiente', 'El gym no era para mí'],
    ['resultados', 'Entrené pero no vi resultados'],
    ['nada', 'Nada, estoy listo/a'],
  ])('%s -> %s', (key, label) => {
    expect(painPointLabel(key)).toBe(label);
  });

  it('null, undefined y vacío muestran un guion', () => {
    expect(painPointLabel(null)).toBe('—');
    expect(painPointLabel(undefined)).toBe('—');
    expect(painPointLabel('')).toBe('—');
  });

  it('una clave desconocida se muestra cruda', () => {
    expect(painPointLabel('xyz')).toBe('xyz');
  });

  it('claves heredadas de Object no devuelven funciones', () => {
    expect(painPointLabel('constructor')).toBe('constructor');
    expect(painPointLabel('hasOwnProperty')).toBe('hasOwnProperty');
  });
});

describe('orden de los mapas', () => {
  it('objetivo', () => {
    expect(Object.keys(CAMINO_GOAL_LABELS)).toEqual([
      'calistenia',
      'fuerza',
      'resistencia',
      'bajar_peso',
    ]);
  });

  it('dolor', () => {
    expect(Object.keys(PAIN_POINT_LABELS)).toEqual([
      'tiempo',
      'constancia',
      'no_se_por_donde',
      'ambiente',
      'resultados',
      'nada',
    ]);
  });
});

describe('igualdad con lo que vio el alumno', () => {
  it('objetivo: mismas palabras que las opciones del HTML aprobado 063', () => {
    const html = readRepoFile('../../../../.planning/sketches/063-splash-primer-login/index.html');
    expect(containsContiguous(optTexts(html), Object.values(CAMINO_GOAL_LABELS))).toBe(true);
  });

  it('dolor: mismas palabras que las opciones del HTML aprobado 065', () => {
    const html = readRepoFile('../../../../.planning/sketches/065-ping-pong-3-semana/index.html');
    expect(containsContiguous(optTexts(html), Object.values(PAIN_POINT_LABELS))).toBe(true);
  });

  it('clave y texto coinciden con camino-content.ts de la app (no se desincronizan)', () => {
    const pairs = contentPairs(
      readRepoFile('../../../../el-templo-app/src/modules/camino/camino-content.ts')
    );
    const asObject = (entries: Array<[string, string]>) => Object.fromEntries(entries);
    for (const [map, keys] of [
      [CAMINO_GOAL_LABELS, Object.keys(CAMINO_GOAL_LABELS)],
      [PAIN_POINT_LABELS, Object.keys(PAIN_POINT_LABELS)],
    ] as const) {
      const fromApp = asObject(pairs.filter(([key]) => keys.includes(key)));
      expect(fromApp).toEqual(map);
    }
  });
});
