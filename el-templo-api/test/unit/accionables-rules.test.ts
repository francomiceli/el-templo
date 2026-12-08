/**
 * Unit tests de las reglas puras de los accionables del profe (fase 222, plan 01).
 *
 * Sin base de datos: las funciones reciben los hechos de cada alumno y la fecha de
 * referencia. Fechas fijas a propósito (las reglas no leen el reloj).
 * Cubre D-01, D-02, D-04, D-05 a D-10 y DP-3 a DP-7.
 */

import { describe, it, expect } from "vitest";
import type {
  AccionableCheckInRow,
  AccionableMemberFacts,
  AccionablesContext,
} from "../../src/modules/accionables/types";
import {
  ACCIONABLE_GROUP_TITLES,
  DEFAULT_ACCIONABLE_TEXTS,
  resolveGymName,
} from "../../src/modules/accionables/texts";
import {
  ANIVERSARIO_MAX_AUSENCIA_DAYS,
  ageOn,
  celebrarDetail,
  classifyAccionables,
  daysBetween,
  firstStartDateOf,
  invitationLabel,
  isTrialLike,
  molestiaDetail,
  nuevoDetail,
  ordinalFem,
  pastFirstMonth,
  pruebaDetail,
  vuelveDetail,
} from "../../src/modules/accionables/rules";

const CTX: AccionablesContext = {
  classDate: "2026-06-15",
  referenceDate: "2026-06-15",
  isClassToday: true,
  isFutureClass: false,
  gymName: "El Templo",
};

/** Clase de pasado mañana vista el 2026-06-15. */
const FUTURE_CTX: AccionablesContext = {
  classDate: "2026-06-17",
  referenceDate: "2026-06-15",
  isClassToday: false,
  isFutureClass: true,
  gymName: "El Templo",
};

/** Clase ya pasada (se mira el día 06-10 desde el 06-15). */
const PAST_CTX: AccionablesContext = {
  classDate: "2026-06-10",
  referenceDate: "2026-06-10",
  isClassToday: false,
  isFutureClass: false,
  gymName: "El Templo",
};

function facts(
  overrides: Partial<AccionableMemberFacts> = {},
): AccionableMemberFacts {
  return {
    memberId: 1,
    isTrial: false,
    invitation: null,
    isMemberRole: false,
    dateOfBirth: null,
    createdAt: null,
    questionnaire: null,
    priorTrialCount: 0,
    firstStartDate: null,
    classesSinceStart: 0,
    comienzoReadCount: null,
    previousAttendanceDate: null,
    checkInRows: [],
    ...overrides,
  };
}

function row(
  date: string,
  questionType: AccionableCheckInRow["questionType"],
  value: string,
  bodyArea: string | null = null,
): AccionableCheckInRow {
  return { date, questionType, value, bodyArea };
}

describe("helpers de fechas y números", () => {
  it("ordinalFem", () => {
    expect(ordinalFem(1)).toBe("1.ª");
    expect(ordinalFem(3)).toBe("3.ª");
    expect(ordinalFem(12)).toBe("12.ª");
  });

  it("daysBetween cuenta días, cruza fin de mes y de año", () => {
    expect(daysBetween("2026-06-01", "2026-06-15")).toBe(14);
    expect(daysBetween("2026-06-15", "2026-06-15")).toBe(0);
    expect(daysBetween("2026-01-30", "2026-03-01")).toBe(30);
    expect(daysBetween("2025-12-30", "2026-01-02")).toBe(3);
    expect(daysBetween("2026-06-15", "2026-06-10")).toBe(-5);
  });

  it("ageOn da la edad cumplida a esa fecha", () => {
    expect(ageOn("1992-06-16", "2026-06-15")).toBe(33);
    expect(ageOn("1992-06-15", "2026-06-15")).toBe(34);
    expect(ageOn("1992-03-01", "2026-06-15")).toBe(34);
    expect(ageOn(null, "2026-06-15")).toBeNull();
    expect(ageOn("basura", "2026-06-15")).toBeNull();
  });
});

describe("firstStartDateOf (DP-5, opción A de Franco)", () => {
  it("sin ninguna fecha es null", () => {
    expect(firstStartDateOf(null, null)).toBeNull();
  });

  it("con una sola fecha, esa", () => {
    expect(firstStartDateOf("2026-06-10", null)).toBe("2026-06-10");
    expect(firstStartDateOf(null, "2026-06-01")).toBe("2026-06-01");
  });

  it("caso mixto: Wellhub hace un año y primera paga hoy → la de Wellhub, y NO es nuevo", () => {
    const start = firstStartDateOf("2026-06-15", "2025-06-15");
    expect(start).toBe("2025-06-15");
    expect(nuevoDetail(facts({ firstStartDate: start }), CTX)).toBeNull();
  });

  it("al revés: paga el 06-07 y Wellhub el 06-10 → la paga, y es nuevo (día 9)", () => {
    const start = firstStartDateOf("2026-06-07", "2026-06-10");
    expect(start).toBe("2026-06-07");
    expect(
      nuevoDetail(facts({ firstStartDate: start, classesSinceStart: 2 }), CTX),
    ).toBe("día 9 · 3.ª clase");
  });
});

describe("prueba (D-05, DP-6, DP-7)", () => {
  it("no es del grupo si la reserva no es de prueba", () => {
    expect(pruebaDetail(facts({ isTrial: false }), CTX)).toBeNull();
  });

  it("con fecha de nacimiento da la edad", () => {
    expect(
      pruebaDetail(facts({ isTrial: true, dateOfBirth: "1992-03-01" }), CTX),
    ).toBe("34 años");
  });

  it("'N.ª prueba' solo desde la segunda", () => {
    const second = pruebaDetail(
      facts({ isTrial: true, dateOfBirth: "1992-03-01", priorTrialCount: 1 }),
      CTX,
    );
    expect(second).toContain("2.ª prueba");
    expect(second).toBe("34 años · 2.ª prueba");
    const first = pruebaDetail(
      facts({ isTrial: true, dateOfBirth: "1992-03-01", priorTrialCount: 0 }),
      CTX,
    );
    expect(first).not.toContain("prueba");
    expect(
      pruebaDetail(facts({ isTrial: true, priorTrialCount: 2 }), CTX),
    ).toBe("3.ª prueba");
  });

  it("sin fecha de nacimiento usa el rango del cuestionario", () => {
    expect(
      pruebaDetail(
        facts({
          isTrial: true,
          questionnaire: {
            ageRange: "25_34",
            trainingBackground: null,
            painPoint: null,
            trainingFrequency: null,
          },
        }),
        CTX,
      ),
    ).toBe("25 a 34 años");
  });

  it("con fecha de nacimiento el rango del cuestionario no se usa", () => {
    expect(
      pruebaDetail(
        facts({
          isTrial: true,
          dateOfBirth: "1992-03-01",
          questionnaire: {
            ageRange: "25_34",
            trainingBackground: null,
            painPoint: null,
            trainingFrequency: null,
          },
        }),
        CTX,
      ),
    ).toBe("34 años");
  });

  it("textos del cuestionario, sin el 'nada' del dolor", () => {
    expect(
      pruebaDetail(
        facts({
          isTrial: true,
          questionnaire: {
            ageRange: null,
            trainingBackground: "nunca",
            painPoint: "nada",
            trainingFrequency: "3",
          },
        }),
        CTX,
      ),
    ).toBe("nunca entrenó en serio · puede 3 días por semana");
  });

  it("todo junto, en el orden de DP-6", () => {
    expect(
      pruebaDetail(
        facts({
          isTrial: true,
          dateOfBirth: "1992-03-01",
          priorTrialCount: 1,
          questionnaire: {
            ageRange: "25_34",
            trainingBackground: "nunca",
            painPoint: "constancia",
            trainingFrequency: "3",
          },
        }),
        CTX,
      ),
    ).toBe(
      "34 años · 2.ª prueba · nunca entrenó en serio · empieza y no sigue · puede 3 días por semana",
    );
  });

  it("cada valor del cuestionario tiene su texto (DP-6) y uno desconocido no se muestra", () => {
    const q = (
      over: Partial<{
        ageRange: string | null;
        trainingBackground: string | null;
        painPoint: string | null;
        trainingFrequency: string | null;
      }>,
    ) =>
      pruebaDetail(
        facts({
          isTrial: true,
          questionnaire: {
            ageRange: null,
            trainingBackground: null,
            painPoint: null,
            trainingFrequency: null,
            ...over,
          },
        }),
        CTX,
      );
    expect(q({ ageRange: "18_24" })).toBe("18 a 24 años");
    expect(q({ ageRange: "35_50" })).toBe("35 a 50 años");
    expect(q({ ageRange: "50_plus" })).toBe("más de 50 años");
    expect(q({ trainingBackground: "el_templo" })).toBe("ya entrenó acá");
    expect(q({ trainingBackground: "gym" })).toBe(
      "viene del gimnasio con pesas",
    );
    expect(q({ trainingBackground: "cardio" })).toBe(
      "hace running, natación o ciclismo",
    );
    expect(q({ trainingBackground: "yoga_pilates" })).toBe(
      "hace yoga o pilates",
    );
    expect(q({ trainingBackground: "calistenia" })).toBe("hace calistenia");
    expect(q({ trainingBackground: "deje" })).toBe("entrenaba pero dejó");
    expect(q({ painPoint: "tiempo" })).toBe("le falta tiempo");
    expect(q({ painPoint: "no_se_por_donde" })).toBe(
      "no sabe por dónde empezar",
    );
    expect(q({ painPoint: "ambiente" })).toBe("el gimnasio no le gustaba");
    expect(q({ painPoint: "resultados" })).toBe("entrenó y no vio resultados");
    expect(q({ trainingFrequency: "2" })).toBe("puede 2 días por semana");
    expect(q({ trainingFrequency: "4" })).toBe("puede 4 días por semana");
    expect(q({ trainingFrequency: "5_plus" })).toBe(
      "puede 5 o más días por semana",
    );
    expect(q({ trainingBackground: "inventado", ageRange: "zzz" })).toBeNull();
  });

  it("sin ningún dato el detalle es null, pero el alumno SÍ está en el grupo", () => {
    const f = facts({ memberId: 7, isTrial: true });
    expect(pruebaDetail(f, CTX)).toBeNull();
    const view = classifyAccionables([f], CTX, textsFor());
    expect(view.groups.map((g) => g.key)).toEqual(["prueba"]);
    expect(view.groups[0].members).toEqual([{ memberId: 7, detail: null }]);
  });
});

describe("celebrar (D-10)", () => {
  it("cumpleaños hoy", () => {
    expect(celebrarDetail(facts({ dateOfBirth: "1992-06-15" }), CTX)).toBe(
      "🎂 cumple 34 hoy",
    );
  });

  it("cumpleaños en otra vista (sin 'hoy')", () => {
    const ctx: AccionablesContext = { ...CTX, isClassToday: false };
    expect(celebrarDetail(facts({ dateOfBirth: "1992-06-15" }), ctx)).toBe(
      "🎂 cumple 34",
    );
  });

  it("no cumple años otro día", () => {
    expect(
      celebrarDetail(facts({ dateOfBirth: "1992-06-16" }), CTX),
    ).toBeNull();
  });

  it("aniversario de 1 año, con el nombre del gimnasio", () => {
    const f = facts({
      createdAt: "2025-06-15",
      firstStartDate: "2025-06-15",
      previousAttendanceDate: "2026-06-10",
    });
    expect(celebrarDetail(f, CTX)).toBe("🎉 1 año en El Templo");
    expect(celebrarDetail(f, { ...CTX, gymName: "Kaia" })).toBe(
      "🎉 1 año en Kaia",
    );
  });

  it("aniversario que cayó antes de la clase: entra si la asistencia anterior es anterior", () => {
    const f = facts({
      createdAt: "2025-06-12",
      firstStartDate: "2025-06-12",
      previousAttendanceDate: "2026-06-10",
    });
    expect(celebrarDetail(f, CTX)).toBe("🎉 1 año en El Templo");
  });

  it("aniversario que cayó antes de la asistencia anterior: no entra", () => {
    const f = facts({
      createdAt: "2025-06-12",
      firstStartDate: "2025-06-12",
      previousAttendanceDate: "2026-06-13",
    });
    expect(celebrarDetail(f, CTX)).toBeNull();
  });

  it("auditoría 2026-12-08 (fila 9): sin asistencia anterior (nunca vino) no hay aniversario", () => {
    expect(
      celebrarDetail(
        facts({ createdAt: "2026-03-15", firstStartDate: "2026-03-15" }),
        CTX,
      ),
    ).toBeNull();
  });

  it("auditoría 2026-12-08 (fila 9): con una clase anterior de hace menos de 30 días el aniversario sale; con 30 o más, no", () => {
    const base = { createdAt: "2026-03-15", firstStartDate: "2026-03-15" };
    // CTX es 2026-06-15: 29 días antes = 2026-05-17; 30 días antes = 2026-05-16.
    expect(
      celebrarDetail(
        facts({ ...base, previousAttendanceDate: "2026-05-17" }),
        CTX,
      ),
    ).toBe("🎉 3 meses en El Templo");
    expect(
      celebrarDetail(
        facts({ ...base, previousAttendanceDate: "2026-05-16" }),
        CTX,
      ),
    ).toBeNull();
    expect(ANIVERSARIO_MAX_AUSENCIA_DAYS).toBe(30);
  });

  it("auditoría 2026-12-08 (fila 9): el cumpleaños no depende de la ausencia", () => {
    expect(
      celebrarDetail(
        facts({ dateOfBirth: "1992-06-15", previousAttendanceDate: null }),
        CTX,
      ),
    ).toBe("🎂 cumple 34 hoy");
    expect(
      celebrarDetail(
        facts({
          dateOfBirth: "1992-06-15",
          previousAttendanceDate: "2025-01-01",
        }),
        CTX,
      ),
    ).toBe("🎂 cumple 34 hoy");
  });

  it("sin alta no hay aniversario", () => {
    expect(celebrarDetail(facts({ createdAt: null }), CTX)).toBeNull();
  });

  it("cumpleaños y aniversario juntos van unidos por ' · '", () => {
    const f = facts({
      dateOfBirth: "1992-06-15",
      createdAt: "2025-06-15",
      firstStartDate: "2025-06-15",
      previousAttendanceDate: "2026-06-10",
    });
    expect(celebrarDetail(f, CTX)).toBe(
      "🎂 cumple 34 hoy · 🎉 1 año en El Templo",
    );
  });

  // Hotfix 2026-12-08: casos de prod con datos que se contradecían.
  it("prueba con la cuenta creada hace 3 meses: sin aniversario (caso de prod: 'primera vez' y '3 meses')", () => {
    const f = facts({ isTrial: true, createdAt: "2026-03-15" });
    expect(celebrarDetail(f, CTX)).toBeNull();
  });

  it("prueba en su cumpleaños: el cumpleaños sí sale, el aniversario no", () => {
    const f = facts({
      isTrial: true,
      dateOfBirth: "1992-06-15",
      createdAt: "2025-06-15",
      firstStartDate: "2025-06-15",
    });
    expect(celebrarDetail(f, CTX)).toBe("🎂 cumple 34 hoy");
  });

  it("cuenta vieja que nunca empezó (sin paga ni Wellhub): sin aniversario", () => {
    const f = facts({ createdAt: "2025-06-15", firstStartDate: null });
    expect(celebrarDetail(f, CTX)).toBeNull();
  });

  it("cuenta de hace 3 meses que compró hace 13 días: sin aniversario (sigue en 'nuevo')", () => {
    const f = facts({
      createdAt: "2026-03-15",
      firstStartDate: "2026-06-03",
      previousAttendanceDate: "2026-06-12",
    });
    expect(celebrarDetail(f, CTX)).toBeNull();
    expect(nuevoDetail(f, CTX)).not.toBeNull();
  });

  it("el día 30 desde el inicio todavía no hay aniversario; el día 31 sí", () => {
    const base = {
      createdAt: "2026-03-15",
      previousAttendanceDate: "2026-06-10",
    };
    expect(
      celebrarDetail(facts({ ...base, firstStartDate: "2026-05-17" }), CTX),
    ).toBeNull();
    expect(
      celebrarDetail(facts({ ...base, firstStartDate: "2026-05-16" }), CTX),
    ).toBe("🎉 3 meses en El Templo");
  });
});

describe("pastFirstMonth (hotfix 2026-12-08)", () => {
  it("sin inicio es false", () => {
    expect(pastFirstMonth(facts({ firstStartDate: null }), CTX)).toBe(false);
  });

  it("es el complemento exacto de los 30 días de 'nuevo'", () => {
    for (const start of ["2026-05-16", "2026-05-17", "2026-06-15"]) {
      const f = facts({ firstStartDate: start });
      expect(pastFirstMonth(f, CTX), start).toBe(nuevoDetail(f, CTX) === null);
    }
  });

  it("un inicio posterior a la clase es false", () => {
    expect(pastFirstMonth(facts({ firstStartDate: "2026-06-20" }), CTX)).toBe(
      false,
    );
  });
});

describe("nuevo (D-06, D-21)", () => {
  it("día 1: firstStartDate = classDate", () => {
    expect(
      nuevoDetail(
        facts({ firstStartDate: "2026-06-15", classesSinceStart: 0 }),
        CTX,
      ),
    ).toBe("día 1 · 1.ª clase");
  });

  it("día 9 y 3.ª clase", () => {
    expect(
      nuevoDetail(
        facts({ firstStartDate: "2026-06-07", classesSinceStart: 2 }),
        CTX,
      ),
    ).toBe("día 9 · 3.ª clase");
  });

  it("el día 30 entra", () => {
    expect(nuevoDetail(facts({ firstStartDate: "2026-05-17" }), CTX)).toBe(
      "día 30 · 1.ª clase",
    );
  });

  it("el día 31 sale", () => {
    expect(
      nuevoDetail(facts({ firstStartDate: "2026-05-16" }), CTX),
    ).toBeNull();
  });

  it("auditoría 2026-12-08 (fila 4): una membresía que empieza después de la clase es 'día 1 · 1.ª clase'", () => {
    expect(nuevoDetail(facts({ firstStartDate: "2026-06-16" }), CTX)).toBe(
      "día 1 · 1.ª clase",
    );
    expect(nuevoDetail(facts({ firstStartDate: "2027-01-01" }), CTX)).toBe(
      "día 1 · 1.ª clase",
    );
  });

  it("auditoría 2026-12-08 (fila 4): con inicio futuro no hay aniversario ni 'vuelve'", () => {
    const f = facts({
      firstStartDate: "2026-06-20",
      createdAt: "2026-03-15",
      previousAttendanceDate: "2026-03-01",
    });
    expect(pastFirstMonth(f, CTX)).toBe(false);
    expect(celebrarDetail(f, CTX)).toBeNull();
    expect(vuelveDetail(f, CTX)).toBeNull();
  });

  it("auditoría 2026-12-08 (fila 4): la persona de prueba con inicio futuro sigue sin entrar en 'nuevo'", () => {
    expect(
      nuevoDetail(facts({ isTrial: true, firstStartDate: "2026-06-16" }), CTX),
    ).toBeNull();
  });

  it("sin fecha de inicio no entra", () => {
    expect(nuevoDetail(facts({ firstStartDate: null }), CTX)).toBeNull();
  });

  it("vista futura: cuenta desde el día de la clase", () => {
    expect(
      nuevoDetail(
        facts({ firstStartDate: "2026-06-10", classesSinceStart: 1 }),
        FUTURE_CTX,
      ),
    ).toBe("día 8 · 2.ª clase");
  });

  it("222.1 D-13: sin dato de El comienzo (null) el texto es el de siempre", () => {
    expect(
      nuevoDetail(
        facts({
          firstStartDate: "2026-06-07",
          classesSinceStart: 2,
          comienzoReadCount: null,
        }),
        CTX,
      ),
    ).toBe("día 9 · 3.ª clase");
  });

  it("222.1 DP-10: con 0 leídas se ve 'Tu camino 0/7'", () => {
    expect(
      nuevoDetail(
        facts({
          firstStartDate: "2026-06-07",
          classesSinceStart: 2,
          comienzoReadCount: 0,
        }),
        CTX,
      ),
    ).toBe("día 9 · 3.ª clase · Tu camino 0/7");
  });

  it("222.1 D-13: con 3 leídas se ve el avance y el último capítulo leído", () => {
    expect(
      nuevoDetail(
        facts({
          firstStartDate: "2026-06-07",
          classesSinceStart: 2,
          comienzoReadCount: 3,
        }),
        CTX,
      ),
    ).toBe("día 9 · 3.ª clase · Tu camino 3/7 · último: Tu semana");
  });

  it("222.1-13: con las 7 leídas se ve 'Tu camino completo ✓'", () => {
    expect(
      nuevoDetail(
        facts({
          firstStartDate: "2026-06-07",
          classesSinceStart: 2,
          comienzoReadCount: 7,
        }),
        CTX,
      ),
    ).toBe("día 9 · 3.ª clase · Tu camino completo ✓");
  });

  it("222.1 D-13: el sufijo no hace entrar a nadie (día 31 con 2 leídas → null)", () => {
    expect(
      nuevoDetail(
        facts({ firstStartDate: "2026-05-16", comienzoReadCount: 2 }),
        CTX,
      ),
    ).toBeNull();
  });
});

describe("nuevo: la persona de prueba (hotfix 2026-12-08)", () => {
  it("prueba el mismo día que arranca su primera paga: no se repite en 'nuevo'", () => {
    const f = facts({ isTrial: true, firstStartDate: "2026-06-15" });
    expect(nuevoDetail(f, CTX)).toBeNull();
  });
});

describe("vuelve (D-09)", () => {
  it("14 días entra", () => {
    expect(
      vuelveDetail(facts({ previousAttendanceDate: "2026-06-01" }), CTX),
    ).toBe("volvió después de 14 días");
  });

  it("13 días no entra", () => {
    expect(
      vuelveDetail(facts({ previousAttendanceDate: "2026-06-02" }), CTX),
    ).toBeNull();
  });

  it("sin asistencia anterior no entra", () => {
    expect(
      vuelveDetail(facts({ previousAttendanceDate: null }), CTX),
    ).toBeNull();
  });

  it("vista futura: 'vuelve después de'", () => {
    expect(
      vuelveDetail(facts({ previousAttendanceDate: "2026-06-03" }), FUTURE_CTX),
    ).toBe("vuelve después de 14 días");
  });

  // Hotfix 2026-12-08: casos de prod.
  it("2.ª prueba con la primera hace 75 días: no entra (ya dice '2.ª prueba')", () => {
    const f = facts({
      isTrial: true,
      priorTrialCount: 1,
      previousAttendanceDate: "2026-04-01",
    });
    expect(vuelveDetail(f, CTX)).toBeNull();
    expect(pruebaDetail(f, CTX)).toBe("2.ª prueba");
  });

  it("su asistencia anterior es la clase de prueba, antes de comprar: no entra (está empezando)", () => {
    const f = facts({
      previousAttendanceDate: "2026-05-01",
      firstStartDate: "2026-06-14",
    });
    expect(vuelveDetail(f, CTX)).toBeNull();
  });

  it("nuevo que faltó 14 días después de empezar: sí entra (dato útil para el profe)", () => {
    const f = facts({
      previousAttendanceDate: "2026-06-01",
      firstStartDate: "2026-05-25",
    });
    expect(vuelveDetail(f, CTX)).toBe("volvió después de 14 días");
    expect(nuevoDetail(f, CTX)).not.toBeNull();
  });

  it("alumno sin paga (solo bonificada) que faltó: entra como siempre", () => {
    const f = facts({
      previousAttendanceDate: "2026-05-01",
      firstStartDate: null,
    });
    expect(vuelveDetail(f, CTX)).toBe("volvió después de 45 días");
  });
});

describe("molestia (D-04, D-07, DP-3, DP-4)", () => {
  it("D-04: sin filas de registro (rol sin permiso) nunca entra, aunque haya datos", () => {
    expect(molestiaDetail(facts({ checkInRows: null }), CTX)).toBeNull();
    // El mismo alumno, con el permiso, sí entra: el null es lo único que lo frena.
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-15", "energy", "bajo")] }),
        CTX,
      ),
    ).toBe("poca energía (hoy)");
  });

  it("día de la clase: energía baja", () => {
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-15", "energy", "bajo")] }),
        CTX,
      ),
    ).toBe("poca energía (hoy)");
  });

  it("día de la clase: sueño malo", () => {
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-15", "sleep", "mal")] }),
        CTX,
      ),
    ).toBe("durmió mal (hoy)");
  });

  it("día de la clase: molestia moderada con zona", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [row("2026-06-15", "soreness", "moderada", "hombros")],
        }),
        CTX,
      ),
    ).toBe("molestia moderada en hombros (hoy)");
  });

  it("día de la clase: energía y sueño juntos, en ese orden", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [
            row("2026-06-15", "sleep", "mal"),
            row("2026-06-15", "energy", "bajo"),
          ],
        }),
        CTX,
      ),
    ).toBe("poca energía (hoy) · durmió mal (hoy)");
  });

  it("día de la clase: energía normal y sueño ok no entran", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [
            row("2026-06-15", "energy", "normal"),
            row("2026-06-15", "sleep", "ok"),
          ],
        }),
        CTX,
      ),
    ).toBeNull();
  });

  it("lo negativo de un día anterior (energía, sueño) no cuenta", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [
            row("2026-06-14", "energy", "bajo"),
            row("2026-06-14", "sleep", "mal"),
          ],
        }),
        CTX,
      ),
    ).toBeNull();
  });

  it("ventana: moderada hace 2 días", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [row("2026-06-13", "soreness", "moderada", "hombros")],
        }),
        CTX,
      ),
    ).toBe("molestia moderada en hombros (hace 2 días)");
  });

  it("ventana: moderada de ayer", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [row("2026-06-14", "soreness", "moderada", "espalda")],
        }),
        CTX,
      ),
    ).toBe("molestia moderada en espalda (ayer)");
  });

  it("zona 'general' y sin zona", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [row("2026-06-13", "soreness", "moderada", "general")],
        }),
        CTX,
      ),
    ).toBe("molestia moderada general (hace 2 días)");
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-13", "soreness", "moderada")] }),
        CTX,
      ),
    ).toBe("molestia moderada (hace 2 días)");
  });

  it("ventana de 7 días: el sexto día anterior entra y el séptimo no", () => {
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-09", "soreness", "moderada")] }),
        CTX,
      ),
    ).toBe("molestia moderada (hace 6 días)");
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-08", "soreness", "moderada")] }),
        CTX,
      ),
    ).toBeNull();
  });

  it("DP-4: moderada y después 'ninguna' → sale", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [
            row("2026-06-12", "soreness", "moderada", "hombros"),
            row("2026-06-14", "soreness", "ninguna"),
          ],
        }),
        CTX,
      ),
    ).toBeNull();
  });

  it("DP-4: moderada y después 'leve' → sigue", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [
            row("2026-06-12", "soreness", "moderada", "hombros"),
            row("2026-06-14", "soreness", "leve"),
          ],
        }),
        CTX,
      ),
    ).toBe("molestia moderada en hombros (hace 3 días)");
  });

  it("DP-4: 'ninguna' ANTERIOR a la moderada no la saca", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [
            row("2026-06-11", "soreness", "ninguna"),
            row("2026-06-13", "soreness", "moderada", "piernas"),
          ],
        }),
        CTX,
      ),
    ).toBe("molestia moderada en piernas (hace 2 días)");
  });

  it("leve sola no entra", () => {
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-14", "soreness", "leve")] }),
        CTX,
      ),
    ).toBeNull();
  });

  it("si hay moderada hoy y otra vieja, se muestra la de hoy una sola vez", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [
            row("2026-06-12", "soreness", "moderada", "espalda"),
            row("2026-06-15", "soreness", "moderada", "hombros"),
          ],
        }),
        CTX,
      ),
    ).toBe("molestia moderada en hombros (hoy)");
  });

  it("energía baja de hoy + moderada vieja: las dos partes", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [
            row("2026-06-13", "soreness", "moderada", "hombros"),
            row("2026-06-15", "energy", "bajo"),
          ],
        }),
        CTX,
      ),
    ).toBe("poca energía (hoy) · molestia moderada en hombros (hace 2 días)");
  });

  it("vista futura: la energía baja de hoy no cuenta (DP-3)", () => {
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-15", "energy", "bajo")] }),
        FUTURE_CTX,
      ),
    ).toBeNull();
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-15", "sleep", "mal")] }),
        FUTURE_CTX,
      ),
    ).toBeNull();
  });

  it("vista futura: la moderada de hoy sí cuenta, contada desde hoy", () => {
    expect(
      molestiaDetail(
        facts({
          checkInRows: [row("2026-06-15", "soreness", "moderada", "hombros")],
        }),
        FUTURE_CTX,
      ),
    ).toBe("molestia moderada en hombros (hoy)");
    expect(
      molestiaDetail(
        facts({
          checkInRows: [row("2026-06-14", "soreness", "moderada", "hombros")],
        }),
        FUTURE_CTX,
      ),
    ).toBe("molestia moderada en hombros (ayer)");
  });

  it("clase pasada: se mira desde el día de la clase, no desde hoy", () => {
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-10", "energy", "bajo")] }),
        PAST_CTX,
      ),
    ).toBe("poca energía (hoy)");
    // Un registro posterior al día de la clase no se mira.
    expect(
      molestiaDetail(
        facts({ checkInRows: [row("2026-06-12", "soreness", "moderada")] }),
        PAST_CTX,
      ),
    ).toBeNull();
  });
});

function textsFor() {
  return {
    prueba: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.prueba, "El Templo"),
    celebrar: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.celebrar, "El Templo"),
    nuevo: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.nuevo, "El Templo"),
    vuelve: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.vuelve, "El Templo"),
    molestia: resolveGymName(DEFAULT_ACCIONABLE_TEXTS.molestia, "El Templo"),
  };
}

describe("classifyAccionables (D-01, D-02, D-19)", () => {
  const trial = facts({
    memberId: 10,
    isTrial: true,
    dateOfBirth: "1992-03-01",
  });
  const nuevoConMolestia = facts({
    memberId: 20,
    firstStartDate: "2026-06-07",
    classesSinceStart: 2,
    checkInRows: [row("2026-06-15", "sleep", "mal")],
  });
  const nada = facts({ memberId: 30 });

  it("arma los grupos en el orden de D-02, sin los vacíos", () => {
    // Orden de entrada invertido a propósito: el orden de grupos no depende de él.
    const view = classifyAccionables(
      [nada, nuevoConMolestia, trial],
      CTX,
      textsFor(),
    );
    expect(view.groups.map((g) => g.key)).toEqual([
      "prueba",
      "nuevo",
      "molestia",
    ]);
  });

  it("D-01 y D-19: el alumno sale en dos grupos, con el dato propio de cada uno", () => {
    const view = classifyAccionables(
      [trial, nuevoConMolestia, nada],
      CTX,
      textsFor(),
    );
    const nuevo = view.groups.find((g) => g.key === "nuevo");
    const molestia = view.groups.find((g) => g.key === "molestia");
    expect(nuevo?.members).toEqual([
      { memberId: 20, detail: "día 9 · 3.ª clase" },
    ]);
    expect(molestia?.members).toEqual([
      { memberId: 20, detail: "durmió mal (hoy)" },
    ]);
  });

  it("D-05: la persona de prueba trae su dato y el texto de no exigirle el bloque completo", () => {
    const view = classifyAccionables([trial], CTX, textsFor());
    const g = view.groups[0];
    expect(g.members).toEqual([{ memberId: 10, detail: "34 años" }]);
    expect(g.bullets[1].body).toContain("no le exijas el bloque completo");
  });

  it("222.1 D-13: el grupo nuevo lleva el sufijo de El comienzo y los otros grupos del alumno no", () => {
    const conComienzo = { ...nuevoConMolestia, comienzoReadCount: 3 };
    const view = classifyAccionables([conComienzo], CTX, textsFor());
    const nuevo = view.groups.find((g) => g.key === "nuevo");
    const molestia = view.groups.find((g) => g.key === "molestia");
    expect(nuevo?.members).toEqual([
      {
        memberId: 20,
        detail: "día 9 · 3.ª clase · Tu camino 3/7 · último: Tu semana",
      },
    ]);
    expect(molestia?.members).toEqual([
      { memberId: 20, detail: "durmió mal (hoy)" },
    ]);
  });

  it("el alumno sin nada no aparece en ningún grupo", () => {
    const view = classifyAccionables(
      [trial, nuevoConMolestia, nada],
      CTX,
      textsFor(),
    );
    const ids = view.groups.flatMap((g) => g.members.map((m) => m.memberId));
    expect(ids).not.toContain(30);
  });

  it("los alumnos respetan el orden de entrada dentro del grupo", () => {
    const a = facts({ memberId: 3, previousAttendanceDate: "2026-05-01" });
    const b = facts({ memberId: 1, previousAttendanceDate: "2026-05-02" });
    const c = facts({ memberId: 2, previousAttendanceDate: "2026-05-03" });
    const view = classifyAccionables([a, b, c], CTX, textsFor());
    expect(view.groups).toHaveLength(1);
    expect(view.groups[0].members.map((m) => m.memberId)).toEqual([3, 1, 2]);
  });

  it("cada grupo trae su título y el texto recibido", () => {
    const texts = textsFor();
    const view = classifyAccionables([trial, nuevoConMolestia], CTX, texts);
    for (const g of view.groups) {
      expect(g.title).toBe(ACCIONABLE_GROUP_TITLES[g.key]);
      expect(g.context).toBe(texts[g.key].context);
      expect(g.bullets).toEqual(texts[g.key].bullets);
      expect(g.members.length).toBeGreaterThan(0);
    }
    expect(view.groups.find((g) => g.key === "nuevo")?.context).toBe(
      "Está en su primer mes en El Templo.",
    );
  });

  it("D-04: con checkInRows null el grupo 'molestia' no existe", () => {
    const sinPermiso = { ...nuevoConMolestia, checkInRows: null };
    const view = classifyAccionables([sinPermiso], CTX, textsFor());
    expect(view.groups.map((g) => g.key)).toEqual(["nuevo"]);
  });

  it("hotfix 2026-12-08: la persona de prueba sale SOLO en 'prueba' (y en el cumpleaños si toca)", () => {
    // Caso de prod: cuenta creada hace 3 meses, sin paga, con una prueba anterior hace 2 meses.
    const martina = facts({
      memberId: 7,
      isTrial: true,
      createdAt: "2026-03-06",
      priorTrialCount: 1,
      previousAttendanceDate: "2026-04-10",
      firstStartDate: "2026-06-15",
    });
    const view = classifyAccionables([martina], CTX, textsFor());
    expect(view.groups.map((g) => g.key)).toEqual(["prueba"]);
  });

  it("sin alumnos no hay grupos", () => {
    expect(classifyAccionables([], CTX, textsFor())).toEqual({ groups: [] });
  });

  it("los cinco grupos juntos salen en el orden de D-02", () => {
    const deCumple = facts({
      memberId: 5,
      isTrial: true,
      dateOfBirth: "1992-06-15",
    });
    // Nuevo que faltó 21 días después de empezar: nuevo y vuelve a la vez es válido.
    const nuevoQueFalto = facts({
      memberId: 6,
      firstStartDate: "2026-05-20",
      previousAttendanceDate: "2026-05-25",
      checkInRows: [row("2026-06-15", "energy", "bajo")],
    });
    const view = classifyAccionables(
      [deCumple, nuevoQueFalto],
      CTX,
      textsFor(),
    );
    expect(view.groups.map((g) => g.key)).toEqual([
      "prueba",
      "celebrar",
      "nuevo",
      "vuelve",
      "molestia",
    ]);
  });
});

describe("invitado sin reserva de prueba (hotfix 2026-12-08)", () => {
  const INVITADO = { used: 1, budget: 3 };

  it("isTrialLike: reserva de prueba o invitación vigente; el resto no", () => {
    expect(isTrialLike(facts())).toBe(false);
    expect(isTrialLike(facts({ isTrial: true }))).toBe(true);
    expect(isTrialLike(facts({ invitation: INVITADO }))).toBe(true);
  });

  it("invitationLabel: igual que la marca del roster, y solo «Invitación» sin contadores", () => {
    expect(invitationLabel(INVITADO)).toBe("Invitación · 1/3");
    expect(invitationLabel({ used: 0, budget: 4 })).toBe("Invitación · 0/4");
    expect(invitationLabel({ used: null, budget: null })).toBe("Invitación");
    expect(invitationLabel({ used: 2, budget: null })).toBe("Invitación");
  });

  it("sale en «prueba» con su dato de invitación", () => {
    const f = facts({ invitation: INVITADO, dateOfBirth: "1992-03-01" });
    expect(pruebaDetail(f, CTX)).toBe("Invitación · 1/3 · 34 años");
    const { groups } = classifyAccionables([f], CTX, DEFAULT_ACCIONABLE_TEXTS);
    const prueba = groups.find((g) => g.key === "prueba");
    expect(prueba?.members).toEqual([
      { memberId: 1, detail: "Invitación · 1/3 · 34 años" },
    ]);
  });

  it("sin edad ni cuestionario, el invitado lleva solo «Invitación · 1/3»", () => {
    expect(pruebaDetail(facts({ invitation: INVITADO }), CTX)).toBe(
      "Invitación · 1/3",
    );
  });

  it("no sale en nuevo, vuelve ni aniversario, aunque cumpla las condiciones", () => {
    const f = facts({
      invitation: INVITADO,
      firstStartDate: "2026-06-10",
      previousAttendanceDate: "2026-06-10",
      createdAt: "2025-06-15",
    });
    expect(nuevoDetail(f, CTX)).toBeNull();
    expect(vuelveDetail({ ...f, firstStartDate: null }, CTX)).toBeNull();
    expect(
      celebrarDetail({ ...f, firstStartDate: "2025-06-15" }, CTX),
    ).toBeNull();
    const keys = classifyAccionables(
      [f],
      CTX,
      DEFAULT_ACCIONABLE_TEXTS,
    ).groups.map((g) => g.key);
    expect(keys).toEqual(["prueba"]);
  });

  it("con reserva de prueba Y invitación: una sola entrada, con los dos datos", () => {
    const f = facts({
      isTrial: true,
      invitation: INVITADO,
      dateOfBirth: "1992-03-01",
      priorTrialCount: 1,
    });
    const { groups } = classifyAccionables([f], CTX, DEFAULT_ACCIONABLE_TEXTS);
    const prueba = groups.find((g) => g.key === "prueba");
    expect(prueba?.members).toHaveLength(1);
    expect(prueba?.members[0].detail).toBe(
      "Invitación · 1/3 · 34 años · 2.ª prueba",
    );
  });

  it("sin invitación nada cambia: reserva de prueba y alumno común", () => {
    expect(
      pruebaDetail(facts({ isTrial: true, dateOfBirth: "1992-03-01" }), CTX),
    ).toBe("34 años");
    expect(pruebaDetail(facts(), CTX)).toBeNull();
    expect(
      classifyAccionables([facts()], CTX, DEFAULT_ACCIONABLE_TEXTS).groups,
    ).toEqual([]);
  });
});

describe("alumno que nunca empezó (auditoría 2026-12-08, fila 3)", () => {
  it("isTrialLike: alumno sin inicio sí; con inicio o con otro rol, no", () => {
    expect(isTrialLike(facts({ isMemberRole: true }))).toBe(true);
    expect(
      isTrialLike(facts({ isMemberRole: true, firstStartDate: "2026-06-10" })),
    ).toBe(false);
    expect(isTrialLike(facts({ isMemberRole: false }))).toBe(false);
  });

  it("sale en «prueba» con su edad y su cuestionario aunque la reserva sea común", () => {
    const f = facts({
      isMemberRole: true,
      dateOfBirth: "1992-03-01",
      priorTrialCount: 1,
      questionnaire: {
        ageRange: null,
        trainingBackground: "nunca",
        painPoint: null,
        trainingFrequency: "3",
      },
    });
    expect(pruebaDetail(f, CTX)).toBe(
      "34 años · 2.ª prueba · nunca entrenó en serio · puede 3 días por semana",
    );
  });

  it("sin ningún dato entra igual, con detalle null, y no sale en nuevo ni vuelve", () => {
    const f = facts({
      memberId: 5,
      isMemberRole: true,
      previousAttendanceDate: "2026-05-01",
    });
    const { groups } = classifyAccionables([f], CTX, DEFAULT_ACCIONABLE_TEXTS);
    expect(groups.map((g) => g.key)).toEqual(["prueba"]);
    expect(groups[0].members).toEqual([{ memberId: 5, detail: null }]);
  });

  it("una cuenta que no es de alumno y no empezó no sale en ningún grupo", () => {
    const f = facts({ isMemberRole: false });
    expect(
      classifyAccionables([f], CTX, DEFAULT_ACCIONABLE_TEXTS).groups,
    ).toEqual([]);
  });
});
