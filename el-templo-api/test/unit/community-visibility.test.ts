/**
 * Unit tests de las reglas de visibilidad de la comunidad (fase 214,
 * D-05, D-07, D-09, D-11 y D-47) y de la fase 219.1 (consentimiento, corte
 * y menores). Todo es puro, sin DB.
 */

import { describe, it, expect } from "vitest";
import {
  isMinor,
  defaultVisible,
  listAccess,
  resolveCommunityVisibility,
  appearsInAttendees,
  olimpoAccess,
  parseCommunityChange,
  planCommunityUpdate,
  parseConsentCutoff,
  hiddenByCutoff,
  consentRequired,
  planConsentAnswer,
  showFichaPhoto,
  type CommunityChange,
  type CommunityConsentInput,
  type CommunityPreferences,
  type DefaultVisibilityInput,
} from "../../src/modules/scheduling/community-visibility";

/** Sin respuesta, sin foto previa y sin corte: igual que antes de la 219.1. */
const SIN_CORTE: CommunityConsentInput = {
  consent: null,
  priorShown: false,
  consentCutoff: null,
};

/** Suma `n` dias a una fecha ISO sin depender de la zona del proceso. */
function addDaysIso(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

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

describe("preferencia de quienes van contra la regla por defecto (D-05)", () => {
  const todayLocal = "2026-11-17";
  const attendeesOf = (
    attendees: boolean | null,
    dateOfBirth: string,
  ): boolean =>
    resolveCommunityVisibility({
      general: null,
      attendees,
      olimpo: null,
      dateOfBirth,
      branchCountry: "AR",
      todayLocal,
      ...SIN_CORTE,
    }).attendees;

  it("un menor no se activa aunque haya guardado la preferencia (D-13)", () => {
    expect(attendeesOf(true, "2010-05-01")).toBe(false);
  });

  it("la preferencia falsa le gana a la regla (adulto se oculta)", () => {
    expect(attendeesOf(false, "1990-01-01")).toBe(false);
  });

  it("sin preferencia vale la regla por defecto", () => {
    expect(attendeesOf(null, "2010-05-01")).toBe(false);
    expect(attendeesOf(null, "1990-01-01")).toBe(true);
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
    expect(
      resolveCommunityVisibility({ ...NO_PREFS, ...ADULT_AR, ...SIN_CORTE }),
    ).toEqual({
      general: true,
      attendees: true,
      olimpo: true,
      olimpoAllowed: true,
      allowed: true,
      inAttendees: true,
      inOlimpo: true,
    });
  });

  it("adulto de España sin preferencias queda fuera de todo y puede prender el Olimpo (D-09)", () => {
    expect(
      resolveCommunityVisibility({ ...NO_PREFS, ...ADULT_ES, ...SIN_CORTE }),
    ).toEqual({
      general: false,
      attendees: false,
      olimpo: false,
      olimpoAllowed: true,
      allowed: true,
      inAttendees: false,
      inOlimpo: false,
    });
  });

  it("menor de Argentina sin preferencias queda fuera de todo y no está permitido (D-09, D-13)", () => {
    expect(
      resolveCommunityVisibility({ ...NO_PREFS, ...MINOR_AR, ...SIN_CORTE }),
    ).toEqual({
      general: false,
      attendees: false,
      olimpo: false,
      olimpoAllowed: false,
      allowed: false,
      inAttendees: false,
      inOlimpo: false,
    });
  });

  it("un menor con todo prendido queda oculto de todo, en Argentina y en España (D-13, D-14)", () => {
    for (const country of ["AR", "ES"]) {
      const r = resolveCommunityVisibility({
        general: true,
        attendees: true,
        olimpo: true,
        ...ctx(MINOR_DOB, country),
        ...SIN_CORTE,
      });
      expect(r).toEqual({
        general: false,
        attendees: false,
        olimpo: false,
        olimpoAllowed: false,
        allowed: false,
        inAttendees: false,
        inOlimpo: false,
      });
    }
  });

  it("con el general apagado no aparece en nada y las partes se conservan (D-02)", () => {
    const r = resolveCommunityVisibility({
      general: false,
      attendees: true,
      olimpo: true,
      ...ADULT_AR,
      ...SIN_CORTE,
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
      ...SIN_CORTE,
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
      ...SIN_CORTE,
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
      ...SIN_CORTE,
    });
    expect(r.general).toBe(false);
    expect(r.inAttendees).toBe(false);
    expect(r.inOlimpo).toBe(false);
  });

  it("quien cumple 18 hoy puede entrar al Olimpo", () => {
    const r = resolveCommunityVisibility({
      ...NO_PREFS,
      ...ctx(TURNS_18_TODAY, "AR"),
      ...SIN_CORTE,
    });
    expect(r.olimpoAllowed).toBe(true);
    expect(r.inOlimpo).toBe(true);
  });

  it("la víspera de los 18 todavía no está permitido (D-13)", () => {
    const r = resolveCommunityVisibility({
      general: null,
      attendees: null,
      olimpo: true,
      ...ctx("2008-11-18", "AR"),
      ...SIN_CORTE,
    });
    expect(r.olimpoAllowed).toBe(false);
    expect(r.allowed).toBe(false);
    expect(r.inOlimpo).toBe(false);
  });
});

describe("appearsInAttendees (D-01, D-02)", () => {
  it("adulto de Argentina sin preferencias aparece", () => {
    expect(
      appearsInAttendees({
        general: null,
        attendees: null,
        ...ADULT_AR,
        ...SIN_CORTE,
      }),
    ).toBe(true);
  });

  it("con el general apagado no aparece aunque quiénes van esté prendido", () => {
    expect(
      appearsInAttendees({
        general: false,
        attendees: true,
        ...ADULT_AR,
        ...SIN_CORTE,
      }),
    ).toBe(false);
  });

  it("adulto de España con quiénes van prendido aparece (D-10)", () => {
    expect(
      appearsInAttendees({
        general: null,
        attendees: true,
        ...ADULT_ES,
        ...SIN_CORTE,
      }),
    ).toBe(true);
  });

  it("adulto de España sin elegir no aparece", () => {
    expect(
      appearsInAttendees({
        general: null,
        attendees: null,
        ...ADULT_ES,
        ...SIN_CORTE,
      }),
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
    return planCommunityUpdate({ ...prefs, ...input, ...SIN_CORTE }, change);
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

  it("legacy visible false también oculta a un menor de todo (apagar sí se puede, DP-14)", () => {
    expect(
      plan(NO_PREFS, MINOR_AR, { kind: "legacy", visible: false }),
    ).toEqual({
      ok: true,
      set: { general: false, attendees: false, olimpo: false },
    });
  });

  it("un menor no puede prender nada (reason menor, D-13)", () => {
    const intentos: CommunityChange[] = [
      { kind: "parts", general: true },
      { kind: "parts", attendees: true },
      { kind: "parts", olimpo: true },
      { kind: "parts", general: true, olimpo: true },
      { kind: "legacy", visible: true },
    ];
    for (const change of intentos) {
      expect(plan(NO_PREFS, MINOR_AR, change)).toEqual({
        ok: false,
        reason: "menor",
      });
    }
  });

  it("un menor sí puede apagar partes", () => {
    expect(
      plan(NO_PREFS, MINOR_AR, { kind: "parts", attendees: false }),
    ).toEqual({ ok: true, set: { attendees: false } });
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
});

// ---------------------------------------------------------------------------
// Fase 219.1: consentimiento, corte y menores (D-03, D-10 a D-17, D-20, D-23)
// ---------------------------------------------------------------------------

describe("parseConsentCutoff (DP-6)", () => {
  it("acepta una fecha real YYYY-MM-DD", () => {
    expect(parseConsentCutoff("2027-02-09")).toBe("2027-02-09");
    expect(parseConsentCutoff("2028-02-29")).toBe("2028-02-29");
  });

  it("todo lo demás es sin corte", () => {
    for (const bad of [
      "2027-02-31",
      "2027-02-29",
      "9/2/2027",
      "2027-2-9",
      "2027-02-09T00:00:00Z",
      "",
      null,
      undefined,
    ]) {
      expect(parseConsentCutoff(bad)).toBeNull();
    }
  });
});

describe("hiddenByCutoff (D-03, D-11, D-23)", () => {
  const base = { ...SIN_CORTE, todayLocal: TODAY };

  it("sin corte nunca oculta", () => {
    expect(hiddenByCutoff(base)).toBe(false);
    expect(hiddenByCutoff({ ...base, consentCutoff: null })).toBe(false);
  });

  it("antes del corte no oculta; el día del corte ya cuenta", () => {
    expect(
      hiddenByCutoff({ ...base, consentCutoff: addDaysIso(TODAY, 1) }),
    ).toBe(false);
    expect(hiddenByCutoff({ ...base, consentCutoff: TODAY })).toBe(true);
    expect(
      hiddenByCutoff({ ...base, consentCutoff: addDaysIso(TODAY, -1) }),
    ).toBe(true);
  });

  it("quien respondió o ya se mostraba antes no queda oculto por el corte", () => {
    const vencido = addDaysIso(TODAY, -1);
    expect(
      hiddenByCutoff({ ...base, consentCutoff: vencido, consent: "acepto" }),
    ).toBe(false);
    expect(
      hiddenByCutoff({ ...base, consentCutoff: vencido, consent: "no_acepto" }),
    ).toBe(false);
    expect(
      hiddenByCutoff({ ...base, consentCutoff: vencido, priorShown: true }),
    ).toBe(false);
  });
});

describe("resolveCommunityVisibility con corte y consentimiento (D-03, D-11, D-23)", () => {
  const vencido = addDaysIso(TODAY, -1);
  const resolve = (
    prefs: CommunityPreferences,
    input: DefaultVisibilityInput,
    consent: Partial<CommunityConsentInput>,
  ) =>
    resolveCommunityVisibility({
      ...prefs,
      ...input,
      ...SIN_CORTE,
      ...consent,
    });

  it("adulto AR sin respuesta antes del corte aparece como hoy (D-03)", () => {
    const r = resolve(NO_PREFS, ADULT_AR, {
      consentCutoff: addDaysIso(TODAY, 1),
    });
    expect(r.inAttendees).toBe(true);
    expect(r.inOlimpo).toBe(true);
  });

  it("el día del corte y después queda oculto de todo (D-11)", () => {
    for (const cutoff of [TODAY, vencido]) {
      const r = resolve(NO_PREFS, ADULT_AR, { consentCutoff: cutoff });
      expect(r.inAttendees).toBe(false);
      expect(r.inOlimpo).toBe(false);
      expect(r.general).toBe(false);
      expect(r.allowed).toBe(true);
    }
  });

  it("con foto previa sigue como eligió aunque pase el corte (D-23)", () => {
    const r = resolve(NO_PREFS, ADULT_AR, {
      consentCutoff: vencido,
      priorShown: true,
    });
    expect(r.inAttendees).toBe(true);
  });

  it("adulto de España con foto previa y quiénes van prendido: en quiénes van y fuera del Olimpo", () => {
    const r = resolve(
      { general: null, attendees: true, olimpo: null },
      ADULT_ES,
      { consentCutoff: vencido, priorShown: true },
    );
    expect(r.inAttendees).toBe(true);
    expect(r.inOlimpo).toBe(false);
  });

  it("'No acepto' con el general guardado en false queda oculto sin corte", () => {
    const r = resolve(
      { general: false, attendees: true, olimpo: true },
      ADULT_AR,
      {
        consent: "no_acepto",
      },
    );
    expect(r.inAttendees).toBe(false);
    expect(r.inOlimpo).toBe(false);
  });

  it("'Acepto' con las tres prendidas y corte vencido aparece", () => {
    const r = resolve(
      { general: true, attendees: true, olimpo: true },
      ADULT_AR,
      {
        consent: "acepto",
        consentCutoff: vencido,
      },
    );
    expect(r.inAttendees).toBe(true);
    expect(r.inOlimpo).toBe(true);
  });

  it("un menor queda oculto con respuesta y corte, en AR y ES (D-13)", () => {
    for (const country of ["AR", "ES"]) {
      const r = resolve(
        { general: true, attendees: true, olimpo: true },
        ctx(MINOR_DOB, country),
        { consent: "acepto", priorShown: true },
      );
      expect(r.allowed).toBe(false);
      expect(r.olimpoAllowed).toBe(false);
      expect(r.inAttendees).toBe(false);
      expect(r.inOlimpo).toBe(false);
    }
  });

  it("appearsInAttendees respeta el corte", () => {
    expect(
      appearsInAttendees({
        general: null,
        attendees: null,
        ...ADULT_AR,
        ...SIN_CORTE,
        consentCutoff: TODAY,
      }),
    ).toBe(false);
  });
});

describe("consentRequired (D-12, D-15, D-20)", () => {
  const base = {
    isMember: true,
    dateOfBirth: ADULT_DOB as string | null,
    todayLocal: TODAY,
    answeredVersion: null as string | null,
    currentVersion: "v1",
  };

  it("alumno adulto sin respuesta debe responder", () => {
    expect(consentRequired(base)).toBe(true);
  });

  it("con la versión vigente respondida no se vuelve a preguntar (incluso 'No acepto')", () => {
    expect(consentRequired({ ...base, answeredVersion: "v1" })).toBe(false);
  });

  it("si cambia el texto se vuelve a preguntar (D-04)", () => {
    expect(
      consentRequired({ ...base, answeredVersion: "v1", currentVersion: "v2" }),
    ).toBe(true);
  });

  it("una versión anterior equivalente sigue valiendo: no se vuelve a preguntar (2026-12-16)", () => {
    const v2 = { ...base, currentVersion: "v2", equivalentVersions: ["v1"] };
    expect(consentRequired({ ...v2, answeredVersion: "v1" })).toBe(false);
    expect(consentRequired({ ...v2, answeredVersion: "v2" })).toBe(false);
    expect(consentRequired({ ...v2, answeredVersion: null })).toBe(true);
    expect(consentRequired({ ...v2, answeredVersion: "v0" })).toBe(true);
  });

  it("el staff no responde", () => {
    expect(consentRequired({ ...base, isMember: false })).toBe(false);
  });

  it("un menor no responde y quien cumple 18 hoy sí (D-15)", () => {
    expect(consentRequired({ ...base, dateOfBirth: MINOR_DOB })).toBe(false);
    expect(consentRequired({ ...base, dateOfBirth: TURNS_18_TODAY })).toBe(
      true,
    );
    expect(
      consentRequired({ ...base, dateOfBirth: addDaysIso(TURNS_18_TODAY, 1) }),
    ).toBe(false);
  });
});

describe("planConsentAnswer (D-10)", () => {
  it("'Acepto' prende las tres partes", () => {
    expect(planConsentAnswer("acepto")).toEqual({
      general: true,
      attendees: true,
      olimpo: true,
    });
  });

  it("'No acepto' apaga solo el general", () => {
    expect(planConsentAnswer("no_acepto")).toEqual({ general: false });
  });
});

describe("showFichaPhoto (D-16, D-17, DP-22, DP-23)", () => {
  it("solo con 'Acepto' y sin haber quitado la foto", () => {
    expect(showFichaPhoto({ consent: "acepto", fichaHidden: false })).toBe(
      true,
    );
    expect(showFichaPhoto({ consent: "acepto", fichaHidden: true })).toBe(
      false,
    );
    expect(showFichaPhoto({ consent: "no_acepto", fichaHidden: false })).toBe(
      false,
    );
    expect(showFichaPhoto({ consent: null, fichaHidden: false })).toBe(false);
  });
});
