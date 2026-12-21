/**
 * Unit tests de las reglas puras de encuentros (fase 219, plan 02).
 *
 * Todo es puro, sin base: fechas (D-05, D-28, D-29), horas, cupo (D-06, D-13,
 * DP-13, DP-14), Aura (D-16), cambios (DP-31), portadas, ventanas de avisos
 * (DP-26, DP-27) y formato de fechas en español.
 */

import { describe, it, expect } from "vitest";
import {
  AURA_DEFAULT,
  AURA_MAX,
  AURA_MIN,
  ENCUENTRO_AURA_REFERENCE,
  MAX_DATES_PER_GROUP,
  canJoin,
  decideAttend,
  diffChangedFields,
  displayTime,
  hasStarted,
  isOwnCoverUrl,
  isoWeekday,
  lastCallSendAt,
  longDateEs,
  mergeChangedFields,
  orderShownGoers,
  placeLabel,
  reminderSendAt,
  resolveEncuentroCountry,
  sameCountry,
  shortDateEs,
  shouldSendLastCall,
  slotsToPromote,
  validateEncuentroDates,
  validateTimes,
  weekdayDayEs,
} from "../../src/modules/encuentros/rules";

const TZ = "America/Argentina/Buenos_Aires";
const TODAY = "2026-12-10";

describe("constantes", () => {
  it("el Aura va de 0 a 5 y arranca en 1 (D-16, D-27)", () => {
    expect(AURA_MIN).toBe(0);
    expect(AURA_MAX).toBe(5);
    expect(AURA_DEFAULT).toBe(1);
  });

  it("el tope de fechas es 6 y las referencias de Aura son las del contrato", () => {
    expect(MAX_DATES_PER_GROUP).toBe(6);
    expect(ENCUENTRO_AURA_REFERENCE).toEqual({
      asisto: "encuentro_asisto",
      baja: "encuentro_baja",
    });
  });
});

describe("isoWeekday", () => {
  it("domingo es 7 y sábado es 6", () => {
    expect(isoWeekday("2026-12-20")).toBe(7);
    expect(isoWeekday("2026-12-19")).toBe(6);
    expect(isoWeekday("2026-12-14")).toBe(1);
  });
});

describe("validateEncuentroDates", () => {
  const base = {
    today: TODAY,
    mode: "asisto" as const,
    scheduleDayOfWeek: null,
  };

  it("sin fechas pide al menos una", () => {
    expect(validateEncuentroDates({ ...base, dates: [] })).toBe(
      "Elegí al menos una fecha.",
    );
  });

  it("acepta de 1 a 6 fechas y rechaza 7 (D-29)", () => {
    const dates = [
      "2026-12-11",
      "2026-12-12",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
    ];
    expect(
      validateEncuentroDates({ ...base, dates: dates.slice(0, 1) }),
    ).toBeNull();
    expect(
      validateEncuentroDates({ ...base, dates: dates.slice(0, 6) }),
    ).toBeNull();
    expect(validateEncuentroDates({ ...base, dates })).toBe(
      "Llegaste al tope de 6 fechas.",
    );
  });

  it("rechaza fechas repetidas", () => {
    expect(
      validateEncuentroDates({ ...base, dates: ["2026-12-12", "2026-12-12"] }),
    ).toBe("Hay fechas repetidas.");
  });

  it("rechaza una fecha anterior a hoy y acepta hoy", () => {
    expect(validateEncuentroDates({ ...base, dates: ["2026-12-09"] })).toBe(
      "No se puede elegir una fecha pasada.",
    );
    expect(validateEncuentroDates({ ...base, dates: [TODAY] })).toBeNull();
  });

  it("en modo asisto un domingo es válido (D-05)", () => {
    expect(
      validateEncuentroDates({ ...base, dates: ["2026-12-20"] }),
    ).toBeNull();
  });

  it("en reservable todas las fechas caen el día del horario (D-28)", () => {
    const rsv = {
      today: TODAY,
      mode: "reservable" as const,
      scheduleDayOfWeek: 5,
    };
    expect(
      validateEncuentroDates({ ...rsv, dates: ["2026-12-18"] }),
    ).toBeNull();
    expect(
      validateEncuentroDates({ ...rsv, dates: ["2026-12-18", "2026-12-19"] }),
    ).toBe("Todas las fechas tienen que caer el día del horario.");
  });

  it("en reservable un domingo se rechaza", () => {
    expect(
      validateEncuentroDates({
        today: TODAY,
        mode: "reservable",
        scheduleDayOfWeek: 5,
        dates: ["2026-12-20"],
      }),
    ).toBe("Reservas no abre los domingos.");
  });
});

describe("validateTimes", () => {
  it("acepta llegada anterior al inicio y llegada vacía", () => {
    expect(validateTimes("21:00", "20:45")).toBeNull();
    expect(validateTimes("21:00", null)).toBeNull();
  });

  it("rechaza llegada posterior al inicio", () => {
    expect(validateTimes("21:00", "21:30")).toBe(
      "La hora de llegada tiene que ser antes de la de inicio.",
    );
  });

  it("rechaza horas inválidas", () => {
    expect(validateTimes("25:00", null)).toBe("Hora inválida.");
    expect(validateTimes("21:00", "9:60")).toBe("Hora inválida.");
  });
});

describe("decideAttend", () => {
  it("sin cupo siempre asiste (D-06)", () => {
    expect(
      decideAttend({ capacity: null, going: 500, wantsWaitlist: false }),
    ).toBe("asiste");
  });

  it("cupo lleno: Asisto da 'lleno' y la lista de espera da 'espera' (DP-13)", () => {
    expect(decideAttend({ capacity: 2, going: 2, wantsWaitlist: false })).toBe(
      "lleno",
    );
    expect(decideAttend({ capacity: 2, going: 2, wantsWaitlist: true })).toBe(
      "espera",
    );
  });

  it("con lugar asiste aunque pida la lista (DP-14)", () => {
    expect(decideAttend({ capacity: 2, going: 1, wantsWaitlist: true })).toBe(
      "asiste",
    );
  });
});

describe("slotsToPromote", () => {
  it("promueve hasta llenar el cupo", () => {
    expect(slotsToPromote({ capacity: 3, going: 1, waiting: 5 })).toBe(2);
    expect(slotsToPromote({ capacity: 3, going: 3, waiting: 5 })).toBe(0);
    expect(slotsToPromote({ capacity: 3, going: 1, waiting: 1 })).toBe(1);
  });

  it("sin cupo promueve a todos los que esperan", () => {
    expect(slotsToPromote({ capacity: null, going: 10, waiting: 4 })).toBe(4);
  });
});

describe("canJoin", () => {
  it("'activos' exige estado activo y 'todos' no (D-10)", () => {
    expect(canJoin({ whoCanJoin: "activos", userStatus: "inactivo" })).toBe(
      false,
    );
    expect(canJoin({ whoCanJoin: "todos", userStatus: "inactivo" })).toBe(true);
    expect(canJoin({ whoCanJoin: "activos", userStatus: "activo" })).toBe(true);
  });
});

describe("placeLabel", () => {
  it("usa la sede o el nombre de lugar libre", () => {
    expect(
      placeLabel({ branchName: "Sede Mario Bravo", placeName: null }),
    ).toBe("Sede Mario Bravo");
    expect(
      placeLabel({ branchName: "Sede Mario Bravo", placeName: "Playa Varese" }),
    ).toBe("Playa Varese");
  });
});

describe("formato de fechas en español", () => {
  it("longDateEs, shortDateEs y weekdayDayEs", () => {
    expect(longDateEs("2026-12-19")).toBe("sábado 19 de diciembre");
    expect(shortDateEs("2026-12-19")).toBe("sáb 19 dic");
    expect(weekdayDayEs("2026-12-19")).toBe("sábado 19");
  });

  it("displayTime saca el cero inicial", () => {
    expect(displayTime("09:00")).toBe("9:00");
    expect(displayTime("21:00")).toBe("21:00");
  });
});

describe("hasStarted", () => {
  it("empieza a la hora de pared de la zona (UTC-3)", () => {
    expect(
      hasStarted(new Date("2026-12-20T00:00:00Z"), "2026-12-19", "21:00", TZ),
    ).toBe(true);
    expect(
      hasStarted(new Date("2026-12-19T23:59:00Z"), "2026-12-19", "21:00", TZ),
    ).toBe(false);
  });
});

describe("ventanas de avisos (DP-27)", () => {
  it("el recordatorio sale el día anterior a las 10:00 de la zona", () => {
    expect(reminderSendAt("2026-12-19", TZ).toISOString()).toBe(
      "2026-12-18T13:00:00.000Z",
    );
  });

  it("el último llamado sale 3 días antes a las 10:00", () => {
    expect(lastCallSendAt("2026-12-19", TZ).toISOString()).toBe(
      "2026-12-16T13:00:00.000Z",
    );
  });
});

describe("shouldSendLastCall (DP-26)", () => {
  it("una sola fecha: se manda siempre que haya lugar", () => {
    expect(
      shouldSendLastCall({ groupSize: 1, capacity: null, going: 80 }),
    ).toBe(true);
  });

  it("grupo sin cupo: solo con menos de 10 anotados", () => {
    expect(
      shouldSendLastCall({ groupSize: 3, capacity: null, going: 10 }),
    ).toBe(false);
    expect(shouldSendLastCall({ groupSize: 3, capacity: null, going: 9 })).toBe(
      true,
    );
  });

  it("grupo con cupo: solo con menos de la mitad", () => {
    expect(shouldSendLastCall({ groupSize: 2, capacity: 20, going: 10 })).toBe(
      false,
    );
    expect(shouldSendLastCall({ groupSize: 2, capacity: 20, going: 9 })).toBe(
      true,
    );
  });

  it("con el cupo lleno nunca se manda", () => {
    expect(shouldSendLastCall({ groupSize: 1, capacity: 5, going: 5 })).toBe(
      false,
    );
    expect(shouldSendLastCall({ groupSize: 4, capacity: 5, going: 6 })).toBe(
      false,
    );
  });
});

describe("cambios (DP-31)", () => {
  const before = {
    date: "2026-12-19",
    startTime: "21:00",
    branchId: 1,
    placeName: null,
    placeAddress: null,
  };

  it("sin cambios no detecta nada", () => {
    expect(diffChangedFields(before, { ...before })).toEqual([]);
  });

  it("detecta fecha, hora y lugar", () => {
    expect(
      diffChangedFields(before, { ...before, date: "2026-12-26" }),
    ).toEqual(["fecha"]);
    expect(
      diffChangedFields(before, { ...before, startTime: "21:30" }),
    ).toEqual(["hora"]);
    expect(diffChangedFields(before, { ...before, branchId: 2 })).toEqual([
      "lugar",
    ]);
    expect(
      diffChangedFields(before, { ...before, placeName: "Playa Varese" }),
    ).toEqual(["lugar"]);
    expect(
      diffChangedFields(before, { ...before, placeAddress: "Av. Colón 100" }),
    ).toEqual(["lugar"]);
  });

  it("devuelve los campos en orden fecha, hora, lugar", () => {
    expect(
      diffChangedFields(before, {
        date: "2026-12-26",
        startTime: "22:00",
        branchId: 3,
        placeName: null,
        placeAddress: null,
      }),
    ).toEqual(["fecha", "hora", "lugar"]);
  });

  it("mergeChangedFields junta sin repetir y ordena", () => {
    expect(mergeChangedFields(["lugar"], ["hora", "lugar"])).toEqual([
      "hora",
      "lugar",
    ]);
    expect(mergeChangedFields(null, ["fecha"])).toEqual(["fecha"]);
    expect(mergeChangedFields(["lugar", "fecha"], [])).toEqual([
      "fecha",
      "lugar",
    ]);
  });
});

describe("isOwnCoverUrl", () => {
  const base = "https://cdn.x";

  it("acepta solo el prefijo de portadas del R2 propio", () => {
    expect(
      isOwnCoverUrl("https://cdn.x/encuentros/portadas/1-a.jpg", base),
    ).toBe(true);
    expect(isOwnCoverUrl("https://cdn.x/otra/cosa/1-a.jpg", base)).toBe(false);
    expect(
      isOwnCoverUrl("https://evil.example/encuentros/portadas/a.jpg", base),
    ).toBe(false);
  });

  it("sin base configurada nada es propio", () => {
    expect(isOwnCoverUrl("https://cdn.x/encuentros/portadas/1-a.jpg", "")).toBe(
      false,
    );
  });
});

describe("sameCountry (fase 221, D-22)", () => {
  it("el mismo país es true y otro país es false", () => {
    expect(sameCountry("AR", "AR")).toBe(true);
    expect(sameCountry("ES", "ES")).toBe(true);
    expect(sameCountry("AR", "ES")).toBe(false);
    expect(sameCountry("ES", "AR")).toBe(false);
  });

  it("quien mira sin país (sin sede) no ve ningún encuentro", () => {
    expect(sameCountry("AR", null)).toBe(false);
    expect(sameCountry("ES", null)).toBe(false);
  });
});

describe("resolveEncuentroCountry (fase 221, DP-11)", () => {
  it("con el lugar en España, el dueño crea para España aunque el pedido y su país digan AR", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: "ES",
        bodyCountry: "AR",
        actorCountry: "AR",
        actorIsOwner: true,
      }),
    ).toEqual({ ok: true, country: "ES" });
  });

  it("un administrador que no es dueño no crea con el lugar en otro país", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: "ES",
        bodyCountry: null,
        actorCountry: "AR",
        actorIsOwner: false,
      }),
    ).toEqual({ ok: false, reason: "ajeno" });
  });

  it("un administrador que no es dueño crea con el lugar en su propio país", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: "AR",
        bodyCountry: null,
        actorCountry: "AR",
        actorIsOwner: false,
      }),
    ).toEqual({ ok: true, country: "AR" });
  });

  it("sin país propio, quien no es dueño no crea en ninguno", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: "AR",
        bodyCountry: null,
        actorCountry: null,
        actorIsOwner: false,
      }),
    ).toEqual({ ok: false, reason: "ajeno" });
  });

  it("sin lugar, el país del pedido gana para el dueño", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: null,
        bodyCountry: "ES",
        actorCountry: "AR",
        actorIsOwner: true,
      }),
    ).toEqual({ ok: true, country: "ES" });
  });

  it("sin lugar ni pedido, toma el país de quien crea", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: null,
        bodyCountry: null,
        actorCountry: "ES",
        actorIsOwner: false,
      }),
    ).toEqual({ ok: true, country: "ES" });
  });

  it("sin nada de dónde sacarlo, falta", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: null,
        bodyCountry: null,
        actorCountry: null,
        actorIsOwner: true,
      }),
    ).toEqual({ ok: false, reason: "falta" });
  });

  it("sin lugar, quien no es dueño no crea con un país del pedido que no es el suyo", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: null,
        bodyCountry: "ES",
        actorCountry: "AR",
        actorIsOwner: false,
      }),
    ).toEqual({ ok: false, reason: "ajeno" });
  });

  it("quien no es dueño puede mandar su propio país en el pedido", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: null,
        bodyCountry: "AR",
        actorCountry: "AR",
        actorIsOwner: false,
      }),
    ).toEqual({ ok: true, country: "AR" });
  });

  it("un país del lugar que no es AR ni ES es falta", () => {
    expect(
      resolveEncuentroCountry({
        placeCountry: "BR",
        bodyCountry: null,
        actorCountry: "AR",
        actorIsOwner: true,
      }),
    ).toEqual({ ok: false, reason: "falta" });
  });
});

// Pedido de Franco (2026-12-21): las caras de un encuentro mostraban siempre a
// los primeros que se anotaron. Ahora muestran a los últimos.
describe("orderShownGoers", () => {
  // En orden de inscripción: 1 se anotó primero, 9 último.
  const goers = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((userId) => ({ userId }));
  const ids = (rows: Array<{ userId: number }>) => rows.map((r) => r.userId);

  it("con tope, muestra a los últimos anotados, el más reciente primero", () => {
    expect(ids(orderShownGoers(goers, 99, 6))).toEqual([9, 8, 7, 6, 5, 4]);
  });

  it("con tope, quien mira va primero aunque se haya anotado al principio", () => {
    expect(ids(orderShownGoers(goers, 2, 6))).toEqual([2, 9, 8, 7, 6, 5]);
  });

  it("con tope, quien mira no se repite si además es de los últimos", () => {
    expect(ids(orderShownGoers(goers, 9, 6))).toEqual([9, 8, 7, 6, 5, 4]);
  });

  it("al anotarse alguien nuevo, entra a las caras y sale el más viejo de ellas", () => {
    const before = ids(orderShownGoers(goers, 99, 6));
    const after = ids(orderShownGoers([...goers, { userId: 10 }], 99, 6));
    expect(after).toEqual([10, 9, 8, 7, 6, 5]);
    expect(after).not.toContain(before[before.length - 1]);
  });

  it("con menos anotados que el tope, salen todos, el más reciente primero", () => {
    expect(ids(orderShownGoers(goers.slice(0, 3), 99, 6))).toEqual([3, 2, 1]);
  });

  it("sin tope (la lista completa), conserva el orden de inscripción con quien mira primero", () => {
    expect(ids(orderShownGoers(goers, 99))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(ids(orderShownGoers(goers, 5))).toEqual([5, 1, 2, 3, 4, 6, 7, 8, 9]);
  });

  it("no modifica la lista que recibe y aguanta lista vacía o tope 0", () => {
    const copy = [...goers];
    orderShownGoers(goers, 99, 6);
    expect(goers).toEqual(copy);
    expect(orderShownGoers([], 99, 6)).toEqual([]);
    expect(orderShownGoers(goers, 99, 0)).toEqual([]);
  });
});
