import { describe, expect, it } from 'vitest';
import {
  buildRegenerateConfirm,
  isTypedConfirmationValid,
  REGENERATE_CONFIRM_WORD,
  type RegenerateImpact,
} from '../regenerateConfirm';

const DAY_LABELS: Record<string, string> = {
  lunes: 'Lunes',
  martes: 'Martes',
  miercoles: 'Miércoles',
  jueves: 'Jueves',
  viernes: 'Viernes',
  sabado: 'Sábado',
};

function impact(overrides: Partial<RegenerateImpact> = {}): RegenerateImpact {
  return {
    sessions: 6,
    approved: 0,
    editedSessions: 0,
    manualEdits: 0,
    days: ['martes'],
    dayIds: [],
    ...overrides,
  };
}

describe('buildRegenerateConfirm', () => {
  it('semana entera con trabajo hecho: dice el alcance, los días, lo aprobado y lo que se pierde, y pide escribir la palabra', () => {
    // El caso del incidente del 2026-12-21: semana completa, casi todo aprobado
    // y 611 ediciones (429 sin contar el lunes).
    const result = buildRegenerateConfirm({
      scopeLabel: 'la semana completa del 21 - 27 Dic 2026',
      impact: impact({
        sessions: 32,
        approved: 26,
        editedSessions: 30,
        manualEdits: 380,
        days: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'],
      }),
      dayLabels: DAY_LABELS,
    });

    expect(result.title).toBe('Confirmar regeneración');
    expect(result.message).toContain(
      'Vas a borrar la semana completa del 21 - 27 Dic 2026: 32 sesiones de 6 días (Lunes, Martes, Miércoles, Jueves, Viernes y Sábado).'
    );
    expect(result.message).toContain('26 ya están aprobadas (las ven la TV y la app).');
    expect(result.message).toContain('Se pierden 380 cambios hechos a mano en 30 sesiones.');
    expect(result.message).toContain('Esto no se puede deshacer.');
    expect(result.requiresTypedConfirmation).toBe(true);
  });

  it('un día recién generado, sin aprobar ni editar: un solo clic, sin frases de pérdida', () => {
    const result = buildRegenerateConfirm({
      scopeLabel: 'el Martes de la semana del 21 - 27 Dic 2026',
      impact: impact(),
      dayLabels: DAY_LABELS,
    });

    expect(result.message).toContain(
      'Vas a borrar el Martes de la semana del 21 - 27 Dic 2026: 6 sesiones del Martes.'
    );
    expect(result.message).not.toContain('aprobada');
    expect(result.message).not.toContain('Se pierden');
    expect(result.requiresTypedConfirmation).toBe(false);
  });

  it('alcanza con una sesión aprobada para pedir el freno extra (singular bien escrito)', () => {
    const result = buildRegenerateConfirm({
      scopeLabel: 'el Martes · Sigma de la semana del 21 - 27 Dic 2026',
      impact: impact({ sessions: 1, approved: 1 }),
      dayLabels: DAY_LABELS,
    });

    expect(result.message).toContain(': 1 sesión del Martes.');
    expect(result.message).toContain('1 ya está aprobada (la ven la TV y la app).');
    expect(result.requiresTypedConfirmation).toBe(true);
  });

  it('alcanza con un cambio a mano, aunque nada esté aprobado (singular bien escrito)', () => {
    const result = buildRegenerateConfirm({
      scopeLabel: 'el Martes de la semana del 21 - 27 Dic 2026',
      impact: impact({ manualEdits: 1, editedSessions: 1 }),
      dayLabels: DAY_LABELS,
    });

    expect(result.message).toContain('Se pierden 1 cambio hecho a mano en 1 sesión.');
    expect(result.requiresTypedConfirmation).toBe(true);
  });

  it('dos días se unen con "y", sin coma colgando', () => {
    const result = buildRegenerateConfirm({
      scopeLabel: 'la semana completa del 21 - 27 Dic 2026',
      impact: impact({ sessions: 12, days: ['lunes', 'martes'] }),
      dayLabels: DAY_LABELS,
    });

    expect(result.message).toContain('12 sesiones de 2 días (Lunes y Martes).');
  });

  it('si no se pudo consultar el impacto, lo dice y pide SIEMPRE el freno extra', () => {
    const result = buildRegenerateConfirm({
      scopeLabel: 'la semana completa del 21 - 27 Dic 2026',
      impact: null,
      dayLabels: DAY_LABELS,
    });

    expect(result.message).toContain('Vas a borrar la semana completa del 21 - 27 Dic 2026.');
    expect(result.message).toContain('No se pudo calcular');
    expect(result.requiresTypedConfirmation).toBe(true);
  });

  it('el aviso adicional (ROM) entra en el texto, con y sin impacto', () => {
    const extraWarning = 'ATENCIÓN: vas a generar ROM sobre Sábado.';
    for (const value of [impact(), null]) {
      const result = buildRegenerateConfirm({
        scopeLabel: 'el Sábado de la semana del 21 - 27 Dic 2026',
        impact: value,
        dayLabels: DAY_LABELS,
        extraWarning,
      });
      expect(result.message).toContain(extraWarning);
    }
  });

  it('un día sin etiqueta conocida no rompe el texto: usa la clave tal cual', () => {
    const result = buildRegenerateConfirm({
      scopeLabel: 'x',
      impact: impact({ days: ['domingo'] }),
      dayLabels: DAY_LABELS,
    });

    expect(result.message).toContain('6 sesiones del domingo.');
  });
});

describe('isTypedConfirmationValid', () => {
  it('acepta la palabra exacta, sin importar mayúsculas ni espacios alrededor', () => {
    expect(isTypedConfirmationValid(REGENERATE_CONFIRM_WORD)).toBe(true);
    expect(isTypedConfirmationValid('  regenerar ')).toBe(true);
  });

  it('rechaza vacío, null, y cualquier otra cosa', () => {
    expect(isTypedConfirmationValid('')).toBe(false);
    expect(isTypedConfirmationValid(null)).toBe(false);
    expect(isTypedConfirmationValid(undefined)).toBe(false);
    expect(isTypedConfirmationValid('REGENERA')).toBe(false);
    expect(isTypedConfirmationValid('si')).toBe(false);
  });
});
