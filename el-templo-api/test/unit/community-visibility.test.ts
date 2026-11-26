/**
 * Unit tests de las reglas de visibilidad de la comunidad (fase 214,
 * D-05, D-07, D-09, D-11 y D-47). Todo es puro, sin DB.
 */

import { describe, it, expect } from "vitest";
import {
  isMinor,
  defaultVisible,
  effectiveVisible,
  listAccess,
  resolveCommunityVisibility,
  appearsInAttendees,
  olimpoAccess,
  parseCommunityChange,
  planCommunityUpdate,
  type CommunityChange,
  type CommunityPreferences,
  type DefaultVisibilityInput,
} from "../../src/modules/scheduling/community-visibility";

describe("isMinor (D-47)", () => {
  it("es menor con 16 años cumplidos", () => {
    expect(isMinor("2010-05-01", "2026-11-17")).toBe(true);
  });

  it("deja de ser menor el día que cumple 18", () => {
    expect(isMinor("2008-11-17", "2026-11-17")).toBe(false);
  });

  it("sigue siendo menor la víspera de los 18", () => {
    expect(isMinor("2008-11-18", "2026-11-17")).toBe(true);
  });

  it("sin fecha de nacimiento cuenta como adulto", () => {
    expect(isMinor(null, "2026-11-17")).toBe(false);
  });

  it("nacido un 29 de febrero cumple los 18 el 1 de marzo si el año no es bisiesto", () => {
    expect(isMinor("2008-02-29", "2026-02-28")).toBe(true);
    expect(isMinor("2008-02-29", "2026-03-01")).toBe(false);
  });
});

describe("defaultVisible (D-11)", () => {
  const todayLocal = "2026-11-17";

  it("adulto de sede argentina es visible", () => {
    expect(
      defaultVisible({
        dateOfBirth: "1990-01-01",
        branchCountry: "AR",
        todayLocal,
      }),
    ).toBe(true);
  });

  it("sin fecha de nacimiento en sede argentina es visible", () => {
    expect(
      defaultVisible({ dateOfBirth: null, branchCountry: "AR", todayLocal }),
    ).toBe(true);
  });

  it("sede fuera de Argentina no es visible", () => {
    expect(
      defaultVisible({ dateOfBirth: null, branchCountry: "ES", todayLocal }),
    ).toBe(false);
  });

  it("menor en sede argentina no es visible", () => {
    expect(
      defaultVisible({
        dateOfBirth: "2010-05-01",
        branchCountry: "AR",
        todayLocal,
      }),
    ).toBe(false);
  });

  it("al cumplir 18 pasa a visible sin guardar nada", () => {
    expect(
      defaultVisible({
        dateOfBirth: "2008-11-17",
        branchCountry: "AR",
        todayLocal,
      }),
    ).toBe(true);
  });
});

describe("effectiveVisible (D-05)", () => {
  const todayLocal = "2026-11-17";

  it("la preferencia verdadera le gana a la regla (menor se activa)", () => {
    expect(
      effectiveVisible({
        preference: true,
        dateOfBirth: "2010-05-01",
        branchCountry: "AR",
        todayLocal,
      }),
    ).toBe(true);
  });

  it("la preferencia falsa le gana a la regla (adulto se oculta)", () => {
    expect(
      effectiveVisible({
        preference: false,
        dateOfBirth: "1990-01-01",
        branchCountry: "AR",
        todayLocal,
      }),
    ).toBe(false);
  });

  it("sin preferencia vale la regla por defecto", () => {
    expect(
      effectiveVisible({
        preference: null,
        dateOfBirth: "2010-05-01",
        branchCountry: "AR",
        todayLocal,
      }),
    ).toBe(false);
    expect(
      effectiveVisible({
        preference: null,
        dateOfBirth: "1990-01-01",
        branchCountry: "AR",
        todayLocal,
      }),
    ).toBe(true);
  });
});

describe("listAccess (D-07, D-09)", () => {
  it("el staff siempre ve la lista", () => {
    expect(
      listAccess({
        isStaff: true,
        hasPlanInEffect: false,
        viewerVisible: false,
      }),
    ).toEqual({ canSeeList: true, reason: "ok" });
  });

  it("un alumno sin plan en vigor ve solo el número (sin_plan)", () => {
    expect(
      listAccess({
        isStaff: false,
        hasPlanInEffect: false,
        viewerVisible: true,
      }),
    ).toEqual({ canSeeList: false, reason: "sin_plan" });
  });

  it("un alumno oculto no ve la lista (reciprocidad, oculto)", () => {
    expect(
      listAccess({
        isStaff: false,
        hasPlanInEffect: true,
        viewerVisible: false,
      }),
    ).toEqual({ canSeeList: false, reason: "oculto" });
  });

  it("un alumno con plan y visible ve la lista", () => {
    expect(
      listAccess({
        isStaff: false,
        hasPlanInEffect: true,
        viewerVisible: true,
      }),
    ).toEqual({ canSeeList: true, reason: "ok" });
  });

  it("sin plan y oculto, el motivo es sin_plan", () => {
    expect(
      listAccess({
        isStaff: false,
        hasPlanInEffect: false,
        viewerVisible: false,
      }),
    ).toEqual({ canSeeList: false, reason: "sin_plan" });
  });
});

// ---------------------------------------------------------------------------
// Fase 218 (D-01, D-02, D-03, D-09, D-10, COM-05): interruptor general y partes
// ---------------------------------------------------------------------------

const TODAY = "2026-11-17";
const ADULT_DOB = "1990-01-01";
const MINOR_DOB = "2010-05-01";
const TURNS_18_TODAY = "2008-11-17";

const NO_PREFS: CommunityPreferences = {
  general: null,
  attendees: null,
  olimpo: null,
};

function ctx(
  dateOfBirth: string | null,
  branchCountry: string,
): DefaultVisibilityInput {
  return { dateOfBirth, branchCountry, todayLocal: TODAY };
}

const ADULT_AR = ctx(ADULT_DOB, "AR");
const ADULT_ES = ctx(ADULT_DOB, "ES");
const MINOR_AR = ctx(MINOR_DOB, "AR");

describe("resolveCommunityVisibility (D-01, D-02, D-09, D-10, COM-05)", () => {
  it("adulto de Argentina sin preferencias aparece en todo (D-09)", () => {
    expect(resolveCommunityVisibility({ ...NO_PREFS, ...ADULT_AR })).toEqual({
      general: true,
      attendees: true,
      olimpo: true,
      olimpoAllowed: true,
      inAttendees: true,
      inOlimpo: true,
    });
  });

  it("adulto de España sin preferencias queda fuera de todo y puede prender el Olimpo (D-09)", () => {
    expect(resolveCommunityVisibility({ ...NO_PREFS, ...ADULT_ES })).toEqual({
      general: false,
      attendees: false,
      olimpo: false,
      olimpoAllowed: true,
      inAttendees: false,
      inOlimpo: false,
    });
  });

  it("menor de Argentina sin preferencias queda fuera de todo y no puede entrar al Olimpo (D-09)", () => {
    expect(resolveCommunityVisibility({ ...NO_PREFS, ...MINOR_AR })).toEqual({
      general: false,
      attendees: false,
      olimpo: false,
      olimpoAllowed: false,
      inAttendees: false,
      inOlimpo: false,
    });
  });

  it("un menor con quiénes van y Olimpo prendidos aparece en quiénes van y nunca en el Olimpo (COM-05)", () => {
    const r = resolveCommunityVisibility({
      general: null,
      attendees: true,
      olimpo: true,
      ...MINOR_AR,
    });
    expect(r.inAttendees).toBe(true);
    expect(r.olimpo).toBe(false);
    expect(r.inOlimpo).toBe(false);
    expect(r.olimpoAllowed).toBe(false);
    expect(r.general).toBe(true);
  });

  it("con el general apagado no aparece en nada y las partes se conservan (D-02)", () => {
    const r = resolveCommunityVisibility({
      general: false,
      attendees: true,
      olimpo: true,
      ...ADULT_AR,
    });
    expect(r.general).toBe(false);
    expect(r.inAttendees).toBe(false);
    expect(r.inOlimpo).toBe(false);
    expect(r.attendees).toBe(true);
    expect(r.olimpo).toBe(true);
  });

  it("general prendido y Olimpo apagado: aparece en quiénes van y no en el Olimpo (D-02)", () => {
    const r = resolveCommunityVisibility({
      general: true,
      attendees: null,
      olimpo: false,
      ...ADULT_AR,
    });
    expect(r.general).toBe(true);
    expect(r.inAttendees).toBe(true);
    expect(r.inOlimpo).toBe(false);
  });

  it("adulto de España con quiénes van prendido y Olimpo sin elegir: en quiénes van y fuera del Olimpo (D-10)", () => {
    const r = resolveCommunityVisibility({
      general: null,
      attendees: true,
      olimpo: null,
      ...ADULT_ES,
    });
    expect(r.inAttendees).toBe(true);
    expect(r.inOlimpo).toBe(false);
    expect(r.general).toBe(true);
  });

  it("el general se ve prendido solo si aparece en algo", () => {
    const r = resolveCommunityVisibility({
      general: true,
      attendees: false,
      olimpo: false,
      ...ADULT_AR,
    });
    expect(r.general).toBe(false);
    expect(r.inAttendees).toBe(false);
    expect(r.inOlimpo).toBe(false);
  });

  it("quien cumple 18 hoy puede entrar al Olimpo", () => {
    const r = resolveCommunityVisibility({
      ...NO_PREFS,
      ...ctx(TURNS_18_TODAY, "AR"),
    });
    expect(r.olimpoAllowed).toBe(true);
    expect(r.inOlimpo).toBe(true);
  });

  it("la víspera de los 18 todavía no puede entrar al Olimpo", () => {
    const r = resolveCommunityVisibility({
      general: null,
      attendees: null,
      olimpo: true,
      ...ctx("2008-11-18", "AR"),
    });
    expect(r.olimpoAllowed).toBe(false);
    expect(r.inOlimpo).toBe(false);
  });
});

describe("appearsInAttendees (D-01, D-02)", () => {
  it("adulto de Argentina sin preferencias aparece", () => {
    expect(
      appearsInAttendees({ general: null, attendees: null, ...ADULT_AR }),
    ).toBe(true);
  });

  it("con el general apagado no aparece aunque quiénes van esté prendido", () => {
    expect(
      appearsInAttendees({ general: false, attendees: true, ...ADULT_AR }),
    ).toBe(false);
  });

  it("adulto de España con quiénes van prendido aparece (D-10)", () => {
    expect(
      appearsInAttendees({ general: null, attendees: true, ...ADULT_ES }),
    ).toBe(true);
  });

  it("adulto de España sin elegir no aparece", () => {
    expect(
      appearsInAttendees({ general: null, attendees: null, ...ADULT_ES }),
    ).toBe(false);
  });
});

describe("olimpoAccess (D-03)", () => {
  const base = {
    isStaff: false,
    hasPlanInEffect: true,
    viewerIsMinor: false,
    viewerInOlimpo: true,
  };

  it("el staff siempre lo ve", () => {
    expect(
      olimpoAccess({
        isStaff: true,
        hasPlanInEffect: false,
        viewerIsMinor: true,
        viewerInOlimpo: false,
      }),
    ).toEqual({ canSeeOlimpo: true, reason: "ok" });
  });

  it("sin plan en vigor no lo ve (sin_plan)", () => {
    expect(olimpoAccess({ ...base, hasPlanInEffect: false })).toEqual({
      canSeeOlimpo: false,
      reason: "sin_plan",
    });
  });

  it("un menor con plan no lo ve y el motivo es propio (menor)", () => {
    expect(
      olimpoAccess({ ...base, viewerIsMinor: true, viewerInOlimpo: false }),
    ).toEqual({ canSeeOlimpo: false, reason: "menor" });
  });

  it("un mayor con plan fuera del Olimpo no lo ve (reciprocidad, oculto)", () => {
    expect(olimpoAccess({ ...base, viewerInOlimpo: false })).toEqual({
      canSeeOlimpo: false,
      reason: "oculto",
    });
  });

  it("un mayor con plan dentro del Olimpo lo ve", () => {
    expect(olimpoAccess(base)).toEqual({ canSeeOlimpo: true, reason: "ok" });
  });

  it("sin plan y menor, el motivo es sin_plan (orden de chequeo)", () => {
    expect(
      olimpoAccess({ ...base, hasPlanInEffect: false, viewerIsMinor: true }),
    ).toEqual({ canSeeOlimpo: false, reason: "sin_plan" });
  });
});

describe("parseCommunityChange (D-08)", () => {
  it("solo visible es el contrato viejo de la app 1.9", () => {
    expect(parseCommunityChange({ visible: true })).toEqual({
      ok: true,
      change: { kind: "legacy", visible: true },
    });
    expect(parseCommunityChange({ visible: false })).toEqual({
      ok: true,
      change: { kind: "legacy", visible: false },
    });
  });

  it("general, attendees u olimpo es el contrato nuevo y solo lleva las claves enviadas", () => {
    expect(parseCommunityChange({ general: false })).toEqual({
      ok: true,
      change: { kind: "parts", general: false },
    });
    expect(parseCommunityChange({ attendees: true, olimpo: false })).toEqual({
      ok: true,
      change: { kind: "parts", attendees: true, olimpo: false },
    });
  });

  it("un cuerpo vacío se rechaza (vacio)", () => {
    expect(parseCommunityChange({})).toEqual({ ok: false, reason: "vacio" });
  });

  it("mezclar el contrato viejo con el nuevo se rechaza (mezcla)", () => {
    expect(parseCommunityChange({ visible: true, olimpo: false })).toEqual({
      ok: false,
      reason: "mezcla",
    });
    expect(parseCommunityChange({ visible: false, general: true })).toEqual({
      ok: false,
      reason: "mezcla",
    });
  });
});

describe("planCommunityUpdate (D-02, D-05, D-08)", () => {
  function plan(
    prefs: CommunityPreferences,
    input: DefaultVisibilityInput,
    change: CommunityChange,
  ) {
    return planCommunityUpdate({ ...prefs, ...input }, change);
  }

  it("legacy visible true prende general y quiénes van sin tocar el Olimpo", () => {
    const r = plan(NO_PREFS, ADULT_AR, { kind: "legacy", visible: true });
    expect(r).toEqual({ ok: true, set: { general: true, attendees: true } });
    expect(r.ok && "olimpo" in r.set).toBe(false);
  });

  it("legacy visible false deja las tres partes en false (oculto de todo)", () => {
    expect(
      plan(NO_PREFS, ADULT_AR, { kind: "legacy", visible: false }),
    ).toEqual({
      ok: true,
      set: { general: false, attendees: false, olimpo: false },
    });
  });

  it("legacy visible false también oculta a un menor de todo", () => {
    expect(
      plan(NO_PREFS, MINOR_AR, { kind: "legacy", visible: false }),
    ).toEqual({
      ok: true,
      set: { general: false, attendees: false, olimpo: false },
    });
  });

  it("un menor no puede prender el Olimpo (olimpo_menor)", () => {
    expect(plan(NO_PREFS, MINOR_AR, { kind: "parts", olimpo: true })).toEqual({
      ok: false,
      reason: "olimpo_menor",
    });
  });

  it("un menor sí puede apagar el Olimpo", () => {
    expect(plan(NO_PREFS, MINOR_AR, { kind: "parts", olimpo: false })).toEqual({
      ok: true,
      set: { olimpo: false },
    });
  });

  it("prender el general de un adulto AR con el general apagado no materializa defaults", () => {
    expect(
      plan({ general: false, attendees: null, olimpo: null }, ADULT_AR, {
        kind: "parts",
        general: true,
      }),
    ).toEqual({ ok: true, set: { general: true } });
  });

  it("prender el general de un adulto de España con todo sin elegir prende las dos partes", () => {
    expect(plan(NO_PREFS, ADULT_ES, { kind: "parts", general: true })).toEqual({
      ok: true,
      set: { general: true, attendees: true, olimpo: true },
    });
  });

  it("prender el general de un menor con todo sin elegir prende solo quiénes van", () => {
    const r = plan(NO_PREFS, MINOR_AR, { kind: "parts", general: true });
    expect(r).toEqual({ ok: true, set: { general: true, attendees: true } });
    expect(r.ok && "olimpo" in r.set).toBe(false);
  });

  it("prender el general devuelve las partes como estaban si alguna estaba prendida (D-02)", () => {
    expect(
      plan({ general: false, attendees: true, olimpo: false }, ADULT_AR, {
        kind: "parts",
        general: true,
      }),
    ).toEqual({ ok: true, set: { general: true } });
  });

  it("prender el general con las dos partes apagadas las prende (decisión 5)", () => {
    expect(
      plan({ general: false, attendees: false, olimpo: false }, ADULT_AR, {
        kind: "parts",
        general: true,
      }),
    ).toEqual({
      ok: true,
      set: { general: true, attendees: true, olimpo: true },
    });
  });

  it("lo enviado explícito no se pisa al prender el general", () => {
    expect(
      plan(NO_PREFS, ADULT_ES, {
        kind: "parts",
        general: true,
        attendees: false,
      }),
    ).toEqual({
      ok: true,
      set: { general: true, attendees: false, olimpo: true },
    });
  });

  it("tocar solo quiénes van guarda solo eso", () => {
    expect(
      plan(NO_PREFS, ADULT_AR, { kind: "parts", attendees: true }),
    ).toEqual({ ok: true, set: { attendees: true } });
  });

  it("apagar el general en el contrato nuevo no pisa las partes guardadas (D-02)", () => {
    expect(
      plan({ general: null, attendees: true, olimpo: true }, ADULT_AR, {
        kind: "parts",
        general: false,
      }),
    ).toEqual({ ok: true, set: { general: false } });
  });

  it("quien se ocultó de todo y prende el general aparece en todo con un toque", () => {
    expect(
      plan({ general: false, attendees: false, olimpo: false }, ADULT_AR, {
        kind: "parts",
        general: true,
      }),
    ).toEqual({
      ok: true,
      set: { general: true, attendees: true, olimpo: true },
    });
  });

  it("prender el general junto con el Olimpo enviado no pisa lo enviado", () => {
    expect(
      plan({ general: false, attendees: false, olimpo: false }, ADULT_AR, {
        kind: "parts",
        general: true,
        olimpo: true,
      }),
    ).toEqual({ ok: true, set: { general: true, olimpo: true } });
  });

  it("un menor no puede prender el Olimpo ni junto con el general", () => {
    expect(
      plan(NO_PREFS, MINOR_AR, { kind: "parts", general: true, olimpo: true }),
    ).toEqual({ ok: false, reason: "olimpo_menor" });
  });
});
