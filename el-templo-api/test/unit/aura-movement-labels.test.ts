/**
 * Unit tests de los textos por motivo del detalle de Aura (fase 214, D-13).
 *
 * Puros, sin DB. Los textos salen del UI-SPEC ("Borradores para aprobar", punto 6).
 */

import { describe, it, expect } from "vitest";
import { auraMovementLabel } from "../../src/modules/aura/movement-labels";
import type { GiftLabelInput } from "../../src/modules/aura/gift-rules";

describe("auraMovementLabel (fase 214, D-13)", () => {
  it("asistencia y su reversa", () => {
    expect(auraMovementLabel("attendance", "attendance", 123)).toBe(
      "Asistencia a clase",
    );
    expect(
      auraMovementLabel("manual_adjustment", "attendance_reversal", null),
    ).toBe("Asistencia anulada");
  });

  it("Aura por compartir: con descripcion y sin ella", () => {
    expect(
      auraMovementLabel(
        "manual_adjustment",
        "share_piece",
        1,
        null,
        null,
        "Compartiste tu semana",
      ),
    ).toBe("Compartiste tu semana");
    expect(auraMovementLabel("manual_adjustment", "share_piece", 1)).toBe(
      "Por compartir",
    );
  });

  it("el primer paso del camino nuevo", () => {
    expect(
      auraMovementLabel("onboarding_completion", "primer_paso", null),
    ).toBe("Completaste tu primer paso");
  });

  it("los ping pongs II a VII del camino nuevo se leen con su número romano [BORRADOR]", () => {
    const romanos = ["I", "II", "III", "IV", "V", "VI", "VII"];
    for (let paso = 2; paso <= 7; paso++) {
      expect(auraMovementLabel("comienzo", "camino_paso", paso)).toBe(
        `Completaste el paso ${romanos[paso - 1]} de Tu camino`,
      );
    }
  });

  it("un paso del camino con número fuera de 1 a 7 o sin número cae en el texto genérico del paso", () => {
    expect(auraMovementLabel("comienzo", "camino_paso", 0)).toBe(
      "Completaste un paso de Tu camino",
    );
    expect(auraMovementLabel("comienzo", "camino_paso", 8)).toBe(
      "Completaste un paso de Tu camino",
    );
    expect(auraMovementLabel("comienzo", "camino_paso", null)).toBe(
      "Completaste un paso de Tu camino",
    );
  });

  it("el +5 de los siete se distingue del +20 de El comienzo viejo por su descripción [BORRADOR]", () => {
    expect(
      auraMovementLabel(
        "comienzo",
        "comienzo",
        7,
        null,
        null,
        "Completaste Tu camino",
      ),
    ).toBe("Completaste Tu camino");
    // El comienzo viejo (y una fila sin descripción) sigue leyéndose igual.
    expect(
      auraMovementLabel(
        "comienzo",
        "comienzo",
        7,
        null,
        null,
        "Terminaste Tu camino empieza acá",
      ),
    ).toBe("Terminaste Tu camino empieza acá");
    expect(auraMovementLabel("comienzo", "comienzo", 7)).toBe(
      "Terminaste Tu camino empieza acá",
    );
  });

  it("completar el perfil", () => {
    expect(auraMovementLabel("onboarding_completion", null, null)).toBe(
      "Completaste tu perfil",
    );
  });

  it("antiguedad: meses, anios y sin referencia", () => {
    expect(auraMovementLabel("tenure_milestone", "tenure_milestone", 12)).toBe(
      "1 año en El Templo",
    );
    expect(auraMovementLabel("tenure_milestone", "tenure_milestone", 6)).toBe(
      "6 meses en El Templo",
    );
    expect(auraMovementLabel("tenure_milestone", "tenure_milestone", 24)).toBe(
      "2 años en El Templo",
    );
    expect(
      auraMovementLabel("tenure_milestone", "tenure_milestone", null),
    ).toBe("Antigüedad en El Templo");
    expect(auraMovementLabel("tenure_milestone", null, null)).toBe(
      "Antigüedad en El Templo",
    );
  });

  it("racha: con y sin referencia", () => {
    expect(auraMovementLabel("streak_bonus", "streak_milestone", 30)).toBe(
      "30 días seguidos entrenando en la app",
    );
    expect(auraMovementLabel("streak_bonus", "streak_milestone", null)).toBe(
      "Días seguidos entrenando en la app",
    );
    expect(auraMovementLabel("streak_bonus", "streak_milestone", 0)).toBe(
      "Días seguidos entrenando en la app",
    );
  });

  it("fuentes de entrenamiento en la app", () => {
    expect(auraMovementLabel("training_completion", null, null)).toBe(
      "Entrenamiento en la app",
    );
    expect(auraMovementLabel("goal_plan_completion", null, null)).toBe(
      "Sesión de tu plan online",
    );
    expect(auraMovementLabel("extra_block", null, null)).toBe("Bloque libre");
    expect(auraMovementLabel("stretch", null, null)).toBe("Estiramiento");
  });

  it("programas y foto de perfil", () => {
    expect(auraMovementLabel("program_week_completion", null, null)).toBe(
      "Semana de programa",
    );
    expect(auraMovementLabel("program_completion", null, null)).toBe(
      "Programa completo",
    );
    expect(auraMovementLabel("profile_photo", null, null)).toBe(
      "Foto de perfil",
    );
    expect(auraMovementLabel("comienzo", null, null)).toBe(
      "Terminaste Tu camino empieza acá",
    );
  });

  it("ajuste manual con otro motivo y fuente desconocida", () => {
    expect(auraMovementLabel("manual_adjustment", null, null)).toBe(
      "Ajuste de Aura",
    );
    expect(auraMovementLabel("manual_adjustment", "otro", 1)).toBe(
      "Ajuste de Aura",
    );
    expect(auraMovementLabel("referral", null, null)).toBe(
      "Movimiento de Aura",
    );
    expect(auraMovementLabel("algo_nuevo", "x", 9)).toBe("Movimiento de Aura");
  });
});

describe("auraMovementLabel con regalos (fase 215, D-13, D-19, D-22)", () => {
  const deAlumno: GiftLabelInput = {
    giverKind: "alumno",
    giverFirstName: "Sofía",
    giverLastInitial: "M",
    reason: "energia",
  };
  const deProfe: GiftLabelInput = {
    giverKind: "profe",
    giverFirstName: "Fran",
    giverLastInitial: null,
    reason: "tecnica",
  };

  it("regalo de un alumno: nombre, inicial y motivo", () => {
    expect(auraMovementLabel("social", "aura_gift", 7, deAlumno)).toBe(
      "Sofía M. te dio Aura · Buena energía",
    );
  });

  it("regalo del profe: solo el nombre, sin apellido", () => {
    expect(
      auraMovementLabel("social", "aura_gift", 7, {
        ...deProfe,
        giverLastInitial: "G",
      }),
    ).toBe("Tu profe Fran te dio Aura · Buena técnica");
  });

  it("ME-01: quien dio hoy está oculto: solo monto y motivo, sin nombre ni Alguien", () => {
    const label = auraMovementLabel("social", "aura_gift", 7, {
      ...deAlumno,
      giverHidden: true,
      amount: 1,
    });
    expect(label).toBe("Te dieron 1 de Aura por Buena energía");
    expect(label).not.toContain("Sofía");
    expect(label).not.toContain("Alguien");
  });

  it("#38: quien dio sin nombre cargado no se nombra y usa el monto del regalo", () => {
    expect(
      auraMovementLabel("social", "aura_gift", 7, {
        ...deAlumno,
        giverFirstName: null,
        giverLastInitial: null,
        reason: "constancia",
      }),
    ).toBe("Te dieron 2 de Aura por Constancia");
    expect(
      auraMovementLabel("social", "aura_gift", 7, {
        ...deAlumno,
        giverFirstName: "   ",
        amount: 3,
      }),
    ).toBe("Te dieron 3 de Aura por Buena energía");
  });

  it("el profe nunca es anónimo, ni oculto ni sin nombre", () => {
    expect(
      auraMovementLabel("social", "aura_gift", 7, {
        ...deProfe,
        giverHidden: true,
      }),
    ).toBe("Tu profe Fran te dio Aura · Buena técnica");
    expect(
      auraMovementLabel("social", "aura_gift", 7, {
        ...deProfe,
        giverFirstName: null,
      }),
    ).toBe("Tu profe te dio Aura · Buena técnica");
  });

  it("sin datos del regalo cae en el texto genérico de regalo", () => {
    expect(auraMovementLabel("social", "aura_gift", 7)).toBe("Regalo de Aura");
    expect(auraMovementLabel("social", "aura_gift", 7, null)).toBe(
      "Regalo de Aura",
    );
    expect(auraMovementLabel("social", null, null)).toBe("Regalo de Aura");
  });

  it("la anulación se lee igual con o sin datos del regalo", () => {
    expect(auraMovementLabel("social", "aura_gift_void", 7)).toBe(
      "Regalo anulado",
    );
    expect(auraMovementLabel("social", "aura_gift_void", 7, deAlumno)).toBe(
      "Regalo anulado",
    );
  });

  it("220.1 D-06: el punto de quien regala dice 'Por regalar Aura', con o sin datos de otro regalo", () => {
    expect(auraMovementLabel("social", "aura_gift_giver", 7)).toBe(
      "Por regalar Aura",
    );
    expect(auraMovementLabel("social", "aura_gift_giver", 7, deAlumno)).toBe(
      "Por regalar Aura",
    );
    expect(auraMovementLabel("social", "aura_gift_giver", 7, deProfe)).toBe(
      "Por regalar Aura",
    );
  });

  it("220.1 D-06: su retiro dice 'Regalo anulado' sin explicar la causa", () => {
    expect(auraMovementLabel("social", "aura_gift_giver_void", 7)).toBe(
      "Regalo anulado",
    );
    expect(
      auraMovementLabel("social", "aura_gift_giver_void", 7, {
        ...deAlumno,
        voidCause: "staff",
      }),
    ).toBe("Regalo anulado");
    expect(
      auraMovementLabel("social", "aura_gift_giver_void", 7, {
        ...deAlumno,
        voidCause: "asistencia",
      }),
    ).toBe("Regalo anulado");
  });

  it("la anulación suma la causa si se conoce (#28, #37)", () => {
    expect(
      auraMovementLabel("social", "aura_gift_void", 7, {
        ...deAlumno,
        voidCause: "asistencia",
      }),
    ).toBe("Regalo anulado: la asistencia se corrigió");
    expect(
      auraMovementLabel("social", "aura_gift_void", 7, {
        ...deAlumno,
        voidCause: "staff",
      }),
    ).toBe("Regalo anulado por el staff");
    expect(
      auraMovementLabel("social", "aura_gift_void", 7, {
        ...deAlumno,
        voidCause: null,
      }),
    ).toBe("Regalo anulado");
  });

  it("la causa de la anulación no cambia el texto del regalo recibido", () => {
    expect(
      auraMovementLabel("social", "aura_gift", 7, {
        ...deAlumno,
        voidCause: "staff",
      }),
    ).toBe(auraMovementLabel("social", "aura_gift", 7, deAlumno));
  });

  it("los datos del regalo no cambian el texto de otras fuentes", () => {
    expect(auraMovementLabel("attendance", "attendance", 1, deAlumno)).toBe(
      "Asistencia a clase",
    );
  });

  describe("encuentros (fase 219, D-17)", () => {
    it("anotarse lleva el titulo del encuentro", () => {
      expect(
        auraMovementLabel(
          "encuentro",
          "encuentro_asisto",
          7,
          null,
          "Fiesta de fin de año",
        ),
      ).toBe("En lista: Fiesta de fin de año");
    });

    it("la baja lleva el titulo del encuentro", () => {
      expect(
        auraMovementLabel(
          "encuentro",
          "encuentro_baja",
          7,
          null,
          "Fiesta de fin de año",
        ),
      ).toBe("Te diste de baja: Fiesta de fin de año");
    });

    it("sin titulo (null, undefined o vacio) cae en Encuentro", () => {
      expect(auraMovementLabel("encuentro", "encuentro_asisto", 7)).toBe(
        "En lista: Encuentro",
      );
      expect(
        auraMovementLabel("encuentro", "encuentro_asisto", 7, null, null),
      ).toBe("En lista: Encuentro");
      expect(
        auraMovementLabel("encuentro", "encuentro_baja", 7, null, null),
      ).toBe("Te diste de baja: Encuentro");
      expect(
        auraMovementLabel("encuentro", "encuentro_baja", 7, null, "  "),
      ).toBe("Te diste de baja: Encuentro");
    });

    it("el titulo no cambia el texto de otras fuentes", () => {
      expect(
        auraMovementLabel("attendance", "attendance", 1, null, "Fiesta"),
      ).toBe("Asistencia a clase");
    });
  });
});
