import { describe, expect, it } from 'vitest';
import {
  miRevision,
  pendientesDe,
  resumenDe,
  revisionDe,
  siguientePendiente,
  type Revision3d,
} from '../ejercicios3d-revision';

const YO = 7;
const OTRO = 9;

const LISTA = [{ clave: 'A' }, { clave: 'B', revision: 2 }, { clave: 'C' }];

let serie = 0;
function revision(parcial: Partial<Revision3d> & Pick<Revision3d, 'exerciseKey'>): Revision3d {
  serie += 1;
  return {
    id: serie,
    revision: 1,
    verdict: 'pass',
    comment: null,
    reviewerUserId: YO,
    reviewerName: 'Yo Misma',
    updatedAt: `2026-12-31T10:00:${String(serie).padStart(2, '0')}.000Z`,
    ...parcial,
  };
}

describe('revisionDe', () => {
  it('sin número de versión el ejercicio va por la 1', () => {
    expect(revisionDe({ clave: 'A' })).toBe(1);
    expect(revisionDe({ clave: 'B', revision: 3 })).toBe(3);
  });
});

describe('pendientesDe', () => {
  it('sin revisiones, falta todo y en el orden de la lista', () => {
    expect(pendientesDe(LISTA, [], YO).map((e) => e.clave)).toEqual(['A', 'B', 'C']);
  });

  it('lo que ya revisé sale de mi cola, pase o no pase', () => {
    const revisiones = [
      revision({ exerciseKey: 'A' }),
      revision({ exerciseKey: 'C', verdict: 'fail', comment: 'El codo va más cerrado' }),
    ];
    expect(pendientesDe(LISTA, revisiones, YO).map((e) => e.clave)).toEqual(['B']);
  });

  it('lo que revisó otra persona no me saca nada de la cola', () => {
    const revisiones = [revision({ exerciseKey: 'A', reviewerUserId: OTRO })];
    expect(pendientesDe(LISTA, revisiones, YO).map((e) => e.clave)).toEqual(['A', 'B', 'C']);
  });

  it('un ejercicio corregido (versión nueva) vuelve a mi cola aunque haya revisado la anterior', () => {
    const revisiones = [revision({ exerciseKey: 'B', revision: 1, verdict: 'fail' })];
    expect(pendientesDe(LISTA, revisiones, YO).map((e) => e.clave)).toEqual(['A', 'B', 'C']);
    expect(miRevision(LISTA[1], revisiones, YO)).toBeNull();

    const conLaNueva = [...revisiones, revision({ exerciseKey: 'B', revision: 2 })];
    expect(pendientesDe(LISTA, conLaNueva, YO).map((e) => e.clave)).toEqual(['A', 'C']);
    expect(miRevision(LISTA[1], conLaNueva, YO)?.revision).toBe(2);
  });
});

describe('siguientePendiente', () => {
  it('pasa al pendiente que sigue en la lista', () => {
    expect(siguientePendiente(LISTA, [], YO, 'A')?.clave).toBe('B');
    expect(siguientePendiente(LISTA, [], YO, null)?.clave).toBe('A');
  });

  it('desde el último da la vuelta al primer pendiente', () => {
    expect(siguientePendiente(LISTA, [], YO, 'C')?.clave).toBe('A');
  });

  it('saltea lo ya revisado', () => {
    const revisiones = [revision({ exerciseKey: 'B', revision: 2 })];
    expect(siguientePendiente(LISTA, revisiones, YO, 'A')?.clave).toBe('C');
  });

  it('cuando no queda otro pendiente devuelve null, aunque el actual siga sin revisar', () => {
    const revisiones = [
      revision({ exerciseKey: 'A' }),
      revision({ exerciseKey: 'B', revision: 2 }),
    ];
    expect(siguientePendiente(LISTA, revisiones, YO, 'C')).toBeNull();
  });
});

describe('resumenDe', () => {
  it('sin revisiones queda sin revisar', () => {
    expect(resumenDe(LISTA[0], [])).toEqual({
      estado: 'sin-revisar',
      pasan: 0,
      noPasan: 0,
      comentarios: [],
    });
  });

  it('cuenta a todos los revisores y marca cuando no coinciden', () => {
    const revisiones = [
      revision({ exerciseKey: 'A' }),
      revision({ exerciseKey: 'A', reviewerUserId: OTRO, verdict: 'fail', comment: 'Falta rango' }),
    ];
    const resumen = resumenDe(LISTA[0], revisiones);
    expect(resumen.estado).toBe('dividido');
    expect(resumen.pasan).toBe(1);
    expect(resumen.noPasan).toBe(1);
    expect(resumen.comentarios.map((r) => r.comment)).toEqual(['Falta rango']);
  });

  it('un solo «no pasa» alcanza para marcarlo', () => {
    const revisiones = [revision({ exerciseKey: 'C', verdict: 'fail' })];
    expect(resumenDe(LISTA[2], revisiones).estado).toBe('no-pasa');
  });

  it('no cuenta lo dicho sobre una versión vieja del ejercicio', () => {
    const revisiones = [
      revision({ exerciseKey: 'B', revision: 1, verdict: 'fail', comment: 'Pies en el piso' }),
    ];
    expect(resumenDe(LISTA[1], revisiones).estado).toBe('sin-revisar');
    expect(resumenDe(LISTA[1], revisiones).comentarios).toEqual([]);
  });

  it('los comentarios van del más nuevo al más viejo', () => {
    const revisiones = [
      revision({ exerciseKey: 'A', comment: 'primero' }),
      revision({ exerciseKey: 'A', reviewerUserId: OTRO, comment: 'segundo' }),
    ];
    expect(resumenDe(LISTA[0], revisiones).comentarios.map((r) => r.comment)).toEqual([
      'segundo',
      'primero',
    ]);
  });
});
