// El admin no declara vitest (los tests siguen la convención pero no los corre CI):
// el import no resuelve en vue-tsc. Se silencia para no sumar a la línea base.
// @ts-expect-error TS2307 vitest no está instalado en el admin
import { describe, expect, it } from 'vitest';
import { ROW_INCLINED } from '../../ejercicios/row-inclined';
import type { ManoEn } from '../../tipos';
import {
  ALTURA_DE_REFERENCIA,
  BRAZO_DE_REFERENCIA,
  ejercicioParaCuerpo,
  medidasDe,
} from '../adaptar';
import type { CuerpoJson } from '../cuerpo';
import type { V3 } from '../mate';

/** Un cuerpo con lo mínimo que mira `adaptar`: la altura y los tres huesos del brazo. */
function cuerpoDe(alturaM: number, brazo: number): CuerpoJson {
  const hueso = (nombre: string, cabeza: V3): CuerpoJson['huesos'][number] => ({
    nombre,
    padre: -1,
    cabeza,
    cola: cabeza,
  });
  return {
    version: 1,
    variante: 'prueba',
    origen: { fuente: 'prueba', licencia: 'CC0' },
    vertices: 0,
    triangulos: 0,
    alturaM,
    atributos: {},
    huesos: [
      hueso('upperarm01.L', [0.2, 1.4, 0]),
      hueso('lowerarm01.L', [0.2 + brazo / 2, 1.4, 0]),
      hueso('wrist.L', [0.2 + brazo, 1.4, 0]),
    ],
    puntos: {},
  };
}

const mano = (m: unknown): ManoEn => m as ManoEn;

describe('ejercicioParaCuerpo', () => {
  it('con el cuerpo de referencia devuelve el mismo ejercicio, sin tocar', () => {
    const cuerpo = cuerpoDe(ALTURA_DE_REFERENCIA, BRAZO_DE_REFERENCIA);
    expect(medidasDe(cuerpo)).toEqual({ altura: 1, brazo: 1 });
    expect(ejercicioParaCuerpo(ROW_INCLINED, cuerpo)).toBe(ROW_INCLINED);
  });

  it('con un cuerpo más bajo escala aparatos, apoyos y cámara con la altura', () => {
    const cuerpo = cuerpoDe(ALTURA_DE_REFERENCIA * 0.9, BRAZO_DE_REFERENCIA * 0.8);
    const ej = ejercicioParaCuerpo(ROW_INCLINED, cuerpo);
    expect(ej).not.toBe(ROW_INCLINED);

    const anillas = ROW_INCLINED.objetos.find((o) => o.tipo === 'anillas');
    const adaptadas = ej.objetos.find((o) => o.tipo === 'anillas');
    if (anillas?.tipo !== 'anillas' || adaptadas?.tipo !== 'anillas')
      throw new Error('sin anillas');
    expect(adaptadas.largo).toBeCloseTo(anillas.largo * 0.9, 6);
    expect(adaptadas.anclajes[0][1]).toBeCloseTo(anillas.anclajes[0][1] * 0.9, 6);
    // Los grosores no cambian: la mano agarra la misma anilla.
    expect(adaptadas.radioAnilla).toBe(anillas.radioAnilla);
    expect(adaptadas.grosor).toBe(anillas.grosor);

    expect(ej.camara.distancia).toBeCloseTo(ROW_INCLINED.camara.distancia * 0.9, 6);
    expect(ej.camara.azimut).toBe(ROW_INCLINED.camara.azimut);

    const pie = ROW_INCLINED.contactos.find((c) => c.parte === 'pies');
    const pieAdaptado = ej.contactos.find((c) => c.parte === 'pies');
    if (pie?.parte !== 'pies' || pieAdaptado?.parte !== 'pies') throw new Error('sin apoyo');
    expect(pieAdaptado.en[2]).toBeCloseTo(pie.en[2] * 0.9, 6);
  });

  it('lleva las manos con el largo del brazo, no con la altura, y no gira el codo', () => {
    const cuerpo = cuerpoDe(ALTURA_DE_REFERENCIA * 0.9, BRAZO_DE_REFERENCIA * 0.8);
    const ej = ejercicioParaCuerpo(ROW_INCLINED, cuerpo);
    const [nombre, original] =
      Object.entries(ROW_INCLINED.posturas).find(([, p]) => p.manosEn) ?? [];
    if (!nombre || !original?.manosEn) throw new Error('ninguna postura con manosEn');
    const antes = mano('izq' in original.manosEn ? original.manosEn.izq : original.manosEn);
    const en = ej.posturas[nombre].manosEn;
    if (!en) throw new Error('se perdió manosEn');
    const despues = mano('izq' in en ? en.izq : en);
    expect(despues.adelante).toBeCloseTo(antes.adelante * 0.8, 6);
    expect(despues.arriba).toBeCloseTo(antes.arriba * 0.8, 6);
    expect(despues.afuera).toBeCloseTo(antes.afuera * 0.8, 6);
    expect(despues.codo).toEqual(antes.codo);
    // El ejercicio del catálogo no se modifica.
    expect(ROW_INCLINED.posturas[nombre].manosEn).toBe(original.manosEn);
  });

  it('para el mismo cuerpo devuelve siempre el mismo objeto', () => {
    const cuerpo = cuerpoDe(1.6, 0.45);
    expect(ejercicioParaCuerpo(ROW_INCLINED, cuerpo)).toBe(
      ejercicioParaCuerpo(ROW_INCLINED, cuerpo)
    );
  });
});
