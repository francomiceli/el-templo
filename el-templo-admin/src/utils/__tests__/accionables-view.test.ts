// El admin no declara vitest (los tests siguen la convención pero no los corre CI):
// el import no resuelve en vue-tsc. Se silencia para no sumar a la línea base.
// @ts-expect-error TS2307 vitest no está instalado en el admin
import { describe, expect, it } from 'vitest';
import type { AccionableGroupView, AccionablesView } from '../../types/accionables';
import {
  ACCIONABLE_GROUP_STYLE,
  DEFAULT_REST_TITLE,
  buildRosterBlocks,
  bulletsToggleIcon,
  bulletsToggleLabel,
  hasActionableGroups,
  isInGroup,
  rosterRowKey,
} from '../accionables-view';

interface Row {
  memberId: number;
  name: string;
}

const BULLETS = [
  { lead: 'Al llegar', body: 'saludalo' },
  { lead: 'Durante la clase', body: 'acompañalo' },
  { lead: 'Al terminar', body: 'preguntale' },
];

function group(
  key: AccionableGroupView['key'],
  title: string,
  members: AccionableGroupView['members']
): AccionableGroupView {
  return { key, title, context: `contexto ${key}`, bullets: BULLETS, members };
}

const VIEW: AccionablesView = {
  groups: [
    group('prueba', 'Sesión de prueba', [{ memberId: 1, detail: '34 años' }]),
    group('nuevo', 'Nuevo', [
      { memberId: 2, detail: 'día 3 · 1.ª clase' },
      { memberId: 3, detail: 'día 9 · 3.ª clase' },
    ]),
    group('molestia', 'Molestia o mal día', [{ memberId: 3, detail: 'poca energía (hoy)' }]),
  ],
};

const ROWS: Row[] = [1, 2, 3, 4, 5].map((memberId) => ({ memberId, name: `Alumno ${memberId}` }));

describe('buildRosterBlocks', () => {
  it('sin vista arma un solo bloque "resto" con todas las filas en su orden', () => {
    for (const view of [null, undefined]) {
      const blocks = buildRosterBlocks(view, ROWS);
      expect(blocks.map((b) => b.key)).toEqual(['resto']);
      expect(blocks[0].rows.map((r) => r.row.memberId)).toEqual([1, 2, 3, 4, 5]);
    }
  });

  it('sin filas no devuelve bloques', () => {
    expect(buildRosterBlocks(VIEW, [])).toEqual([]);
    expect(buildRosterBlocks(null, [])).toEqual([]);
  });

  it('devuelve los grupos de la API en su orden y "resto" al final', () => {
    const blocks = buildRosterBlocks(VIEW, ROWS);
    expect(blocks.map((b) => b.key)).toEqual(['prueba', 'nuevo', 'molestia', 'resto']);
    const resto = blocks[blocks.length - 1];
    expect(resto.rows.map((r) => r.row.memberId)).toEqual([4, 5]);
  });

  it('un alumno en dos grupos sale en los dos, cada uno con su dato (D-01, D-19)', () => {
    const blocks = buildRosterBlocks(VIEW, ROWS);
    const nuevo = blocks.find((b) => b.key === 'nuevo');
    const molestia = blocks.find((b) => b.key === 'molestia');
    expect(nuevo?.rows.find((r) => r.row.memberId === 3)?.detail).toBe('día 9 · 3.ª clase');
    expect(molestia?.rows.find((r) => r.row.memberId === 3)?.detail).toBe('poca energía (hoy)');
    // y no cae en "El resto" por estar en dos grupos
    const resto = blocks.find((b) => b.key === 'resto');
    expect(resto?.rows.map((r) => r.row.memberId)).not.toContain(3);
  });

  it('conserva título, contexto y viñetas del grupo', () => {
    const blocks = buildRosterBlocks(VIEW, ROWS);
    expect(blocks[0]).toMatchObject({
      key: 'prueba',
      title: 'Sesión de prueba',
      context: 'contexto prueba',
      bullets: BULLETS,
    });
  });

  it('un integrante del grupo que no está en las filas (lista de espera) no aparece', () => {
    const view: AccionablesView = {
      groups: [
        group('nuevo', 'Nuevo', [
          { memberId: 2, detail: 'a' },
          { memberId: 99, detail: 'b' },
        ]),
      ],
    };
    const blocks = buildRosterBlocks(view, ROWS);
    expect(blocks[0].rows.map((r) => r.row.memberId)).toEqual([2]);
  });

  it('un grupo que queda sin filas no se devuelve', () => {
    const view: AccionablesView = {
      groups: [group('vuelve', 'Vuelve', [{ memberId: 99, detail: 'x' }])],
    };
    const blocks = buildRosterBlocks(view, ROWS);
    expect(blocks.map((b) => b.key)).toEqual(['resto']);
    expect(blocks[0].rows).toHaveLength(5);
  });

  it('si todos están en algún grupo no hay bloque "resto"', () => {
    const view: AccionablesView = {
      groups: [
        group(
          'nuevo',
          'Nuevo',
          ROWS.map((r) => ({ memberId: r.memberId, detail: null }))
        ),
      ],
    };
    expect(buildRosterBlocks(view, ROWS).map((b) => b.key)).toEqual(['nuevo']);
  });

  it('el bloque "resto" tiene su título, sin contexto ni viñetas y sin dato', () => {
    const resto = buildRosterBlocks(VIEW, ROWS).find((b) => b.key === 'resto');
    expect(resto?.title).toBe(DEFAULT_REST_TITLE);
    expect(DEFAULT_REST_TITLE).toBe('Sin novedades');
    expect(resto?.context).toBe('');
    expect(resto?.bullets).toEqual([]);
    expect(resto?.rows.every((r) => r.detail === null)).toBe(true);
  });
});

describe('isInGroup', () => {
  it('el bloque "resto" usa el título que manda la API (editable por gimnasio)', () => {
    const blocks = buildRosterBlocks({ ...VIEW, restTitle: 'Como siempre' }, ROWS);
    expect(blocks.find((b) => b.key === 'resto')?.title).toBe('Como siempre');
  });

  it('un título vacío de la API cae al de fábrica', () => {
    const blocks = buildRosterBlocks({ ...VIEW, restTitle: '' }, ROWS);
    expect(blocks.find((b) => b.key === 'resto')?.title).toBe(DEFAULT_REST_TITLE);
  });

  it('sin vista, el bloque único lleva el título de fábrica', () => {
    expect(buildRosterBlocks(null, ROWS)[0].title).toBe(DEFAULT_REST_TITLE);
  });

  it('dice si el alumno está en el grupo', () => {
    expect(isInGroup(VIEW, 'nuevo', 2)).toBe(true);
    expect(isInGroup(VIEW, 'nuevo', 4)).toBe(false);
    expect(isInGroup(VIEW, 'vuelve', 2)).toBe(false);
  });

  it('sin vista es siempre false', () => {
    expect(isInGroup(null, 'nuevo', 2)).toBe(false);
    expect(isInGroup(undefined, 'nuevo', 2)).toBe(false);
  });
});

describe('rosterRowKey', () => {
  it('el mismo alumno en dos bloques tiene claves distintas', () => {
    expect(rosterRowKey('nuevo', 3, 'walk')).not.toBe(rosterRowKey('molestia', 3, 'walk'));
  });
});

describe('botón de viñetas (D-18)', () => {
  it('el texto dice la acción que hace', () => {
    expect(bulletsToggleLabel(false)).toBe('Ocultar viñetas');
    expect(bulletsToggleLabel(true)).toBe('Mostrar viñetas');
  });

  it('el ícono acompaña al texto', () => {
    expect(bulletsToggleIcon(false)).toBe('visibility_off');
    expect(bulletsToggleIcon(true)).toBe('visibility');
  });
});

describe('hasActionableGroups', () => {
  it('false si solo hay "resto", true si hay otro bloque', () => {
    expect(hasActionableGroups(buildRosterBlocks(null, ROWS))).toBe(false);
    expect(hasActionableGroups(buildRosterBlocks(null, []))).toBe(false);
    expect(hasActionableGroups(buildRosterBlocks(VIEW, ROWS))).toBe(true);
  });
});

describe('ACCIONABLE_GROUP_STYLE (D-17)', () => {
  const EXPECTED = {
    prueba: ['waving_hand', '#c98a1b', '#fbf1dd'],
    celebrar: ['celebration', '#b8901f', '#faf4df'],
    nuevo: ['person_add', '#96593a', '#f6ece4'],
    vuelve: ['replay', '#6b7f5a', '#eef2ea'],
    molestia: ['healing', '#b34a4a', '#fbeceb'],
    resto: ['group', '#9e9e9e', '#f5f5f5'],
  } as const;

  it('tiene las 6 claves con el ícono y los colores de D-17', () => {
    expect(Object.keys(ACCIONABLE_GROUP_STYLE).sort()).toEqual(Object.keys(EXPECTED).sort());
    for (const [key, [icon, color, tint]] of Object.entries(EXPECTED)) {
      expect(ACCIONABLE_GROUP_STYLE[key as keyof typeof EXPECTED]).toEqual({ icon, color, tint });
    }
  });

  it('ningún color es azul (el canal azul no supera al rojo)', () => {
    for (const style of Object.values(ACCIONABLE_GROUP_STYLE)) {
      for (const hex of [style.color, style.tint]) {
        expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
        const r = parseInt(hex.slice(1, 3), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        expect(b).toBeLessThanOrEqual(r);
      }
    }
  });
});
