import { describe, it, expect } from "vitest";
import {
  ALL_STAFF_ROLES,
  ANALYTICS_ADMIN_ROLES,
  ANATOMIA_STAFF_ROLES,
  ANALYTICS_OPERATIONAL_ROLES,
  ATTENDANCE_ROLES,
  CAJA_ROLES,
  CHURNED_MEMBERS_ROLES,
  COACH_DEBTS_ROLES,
  PLANES_WRITE_ROLES,
  PLANES_READ_ROLES,
  PROGRAMAS_ROLES,
  PROGRAMAS_LIST_ROLES,
  REFERRAL_PROGRAM_REPORT_ROLES,
  TEMPLO_RBAC_OVERRIDES,
  TV_CONTROL_ROLES,
  CHECKIN_ROSTER_ROLES,
  COACH_ROLES,
  FINANCE_ADJUSTMENT_ROLES,
  FINANCE_LOAD_ROLES,
  FINANCE_READ_ROLES,
  FINANCE_VOID_ROLES,
  FINANCE_WRITE_ROLES,
  INVITATION_FOLLOWUP_ROLES,
  ADMIN_SEDE_ROLE,
  COACH_ACTIVIDAD_ROLE,
  isCoachLikeRole,
  isFinanceBlindRole,
  MEMBER_LIFECYCLE_ROLES,
  MEMBER_ROLES,
  PAYMENT_ROLES,
  STAFF_ATTENDANCE_ROLES,
  STAFF_ATTENDANCE_REPORT_ROLES,
  SUBSCRIPTION_ROLES,
  TRAINING_ROLES,
} from "../src/modules/shared/permissions";

/**
 * Pure unit test (no app / no MySQL): imports the RBAC constants and asserts
 * their effective values. Guards the phase-149 refactor that re-expresses the
 * Templo sets as "white-label core + Templo override" (D-01/D-06):
 *
 *  - The EXISTING sets (CAJA_ROLES, COACH_DEBTS_ROLES) must stay byte-identical
 *    to their historical values so their consumers (reports, coach, leads) do
 *    NOT regress (T-149-02).
 *  - The NEW sets (PLANES_WRITE/READ, PROGRAMAS) must expose the intended
 *    Dueño-only / all-staff surfaces (D-11 / D-15).
 */
describe("RBAC sets — core white-label + Templo overrides", () => {
  it("CAJA_ROLES = reportes-override (gestion + admin_sede) + core", () => {
    // 2026-09-08: `admin_sede` entra por el override `reportes` — ve la Caja de
    // SU sede (el recorte lo hace `enforcedBranchIds`, no este set).
    expect([...CAJA_ROLES]).toEqual([
      "gestion",
      "admin_sede",
      "admin",
      "owner",
    ]);
  });

  it("COACH_DEBTS_ROLES stays byte-identical (composed deudas-override + core)", () => {
    expect([...COACH_DEBTS_ROLES]).toEqual([
      "coach",
      "gestion",
      "admin_sede",
      "admin",
      "owner",
    ]);
  });

  it("PLANES_WRITE_ROLES is Dueño-only (owner + admin) — closes D-11", () => {
    expect([...PLANES_WRITE_ROLES]).toEqual(["admin", "owner"]);
  });

  it("PLANES_READ_ROLES is all staff (Planes read-only for employees)", () => {
    expect([...PLANES_READ_ROLES]).toEqual([
      "coach",
      "admin",
      "owner",
      "gestion",
      "recepcion",
      "admin_sede",
    ]);
  });

  it("ANALYTICS_ADMIN_ROLES is Dueño core + admin_sede (2026-09-09, UAT) — gestion stays excluded", () => {
    // El admin_sede entra a Analíticas admin-only (KPIs/miembros/financiero) pero
    // SIEMPRE acotado a su sede vía `enforceBranchScope`, encadenado en todas
    // esas rutas. `gestion` sigue sin acceso: solo ve el set operacional
    // (ANALYTICS_OPERATIONAL_ROLES).
    expect([...ANALYTICS_ADMIN_ROLES]).toEqual([
      "admin",
      "owner",
      "admin_sede",
    ]);
    expect([...ANALYTICS_ADMIN_ROLES]).not.toContain("gestion");
  });

  it("CHURNED_MEMBERS_ROLES suma a gestión solo para Bajas del mes (2026-12-17) — recepción afuera", () => {
    // Gestión no entra a Analíticas (ANALYTICS_ADMIN_ROLES), pero ve la lista
    // de bajas y su Excel como pestaña de Reportes.
    expect([...CHURNED_MEMBERS_ROLES]).toEqual([
      "gestion",
      "admin_sede",
      "admin",
      "owner",
    ]);
    expect([...CHURNED_MEMBERS_ROLES]).not.toContain("recepcion");
  });

  it("REFERRAL_PROGRAM_REPORT_ROLES excluye a admin_sede (agregado sin dimensión de sede)", () => {
    // GET /admin/referrals/ab-results es un conteo de TODO el gimnasio, sin
    // `branchId` para acotar — se separa de ANALYTICS_OPERATIONAL_ROLES (que sí
    // incluye admin_sede) a propósito.
    expect([...REFERRAL_PROGRAM_REPORT_ROLES]).toEqual([
      "gestion",
      "admin",
      "owner",
    ]);
    expect([...REFERRAL_PROGRAM_REPORT_ROLES]).not.toContain("admin_sede");
  });

  it("INVITATION_FOLLOWUP_ROLES = gestion, admin_sede, admin, owner (seguimiento de invitados, como Caja); sin recepción ni coach", () => {
    // La bandeja de Invitaciones es una lista de trabajo POR FILA con sede propia (como
    // Renovaciones): `admin_sede` entra acotado a sus sedes. Los reportes agregados
    // (REFERRAL_PROGRAM_REPORT_ROLES) siguen sin él.
    expect([...INVITATION_FOLLOWUP_ROLES]).toEqual([
      "gestion",
      "admin_sede",
      "admin",
      "owner",
    ]);
    expect([...INVITATION_FOLLOWUP_ROLES].sort()).toEqual(
      [...CAJA_ROLES].sort(),
    );
    expect([...INVITATION_FOLLOWUP_ROLES]).not.toContain("recepcion");
    expect([...INVITATION_FOLLOWUP_ROLES]).not.toContain("coach");
  });

  it("PROGRAMAS_ROLES is Dueño-only (owner + admin) — closes D-15", () => {
    expect([...PROGRAMAS_ROLES]).toEqual(["admin", "owner"]);
  });

  it("PROGRAMAS_LIST_ROLES is admin staff without coach (list-only) — D-10/CR-01", () => {
    // GET /admin/programs (list) is readable by the administrative staff so the
    // Planes "Programa" column and the add-on assign dialog work; coach is
    // EXCLUDED per D-10 (Programas is not a coach surface). Mirrors
    // FINANCE_WRITE_ROLES in value.
    expect([...PROGRAMAS_LIST_ROLES]).toEqual([
      "owner",
      "admin",
      "gestion",
      "recepcion",
    ]);
    expect([...PROGRAMAS_LIST_ROLES]).not.toContain("coach");
  });

  it("TV_CONTROL_ROLES is Dueño core + coach + cuenta tv (branch TV) — D-01 fase 164, 2026-09-07", () => {
    // El profe vincula y maneja el TV de su sede; la cuenta dedicada `tv`
    // (2026-09-07) loguea los televisores; el resto del staff (gestion,
    // recepcion) NO. El acceso por sede lo impone requireBranchAccess aparte.
    expect([...TV_CONTROL_ROLES]).toEqual([
      "admin",
      "owner",
      "coach",
      "tv",
      "coach_actividad",
    ]);
    expect([...TV_CONTROL_ROLES]).not.toContain("gestion");
    expect([...TV_CONTROL_ROLES]).not.toContain("recepcion");
  });

  it("CHECKIN_ROSTER_ROLES is Dueño core + coach (registro del día) — 2026-08-13", () => {
    // Dato de salud autorreportado: coach + admin/dueño lo ven, gestion/recepcion
    // NO (la vista de Feedback sigue dueño-only). Mismo valor que TV_CONTROL_ROLES
    // pero declarado aparte a propósito.
    expect([...CHECKIN_ROSTER_ROLES]).toEqual([
      "admin",
      "owner",
      "coach",
      "coach_actividad",
    ]);
    expect([...CHECKIN_ROSTER_ROLES]).not.toContain("gestion");
    expect([...CHECKIN_ROSTER_ROLES]).not.toContain("recepcion");
  });

  it("ANATOMIA_STAFF_ROLES = staff de piso (fase 200 R1)", () => {
    // Admin > Anatomia la ven los profes (coach, coach_actividad) y el dueño.
    // Mismo valor que PLANIS_ROLES del admin. NO entran gestion, recepcion,
    // member, tv ni admin_sede.
    expect([...ANATOMIA_STAFF_ROLES]).toEqual([
      "admin",
      "owner",
      "coach",
      "coach_actividad",
    ]);
    for (const rol of ["gestion", "recepcion", "member", "tv", "admin_sede"]) {
      expect([...ANATOMIA_STAFF_ROLES]).not.toContain(rol);
    }
  });

  it("TEMPLO_RBAC_OVERRIDES holds only the extra roles layered over the core", () => {
    expect([...TEMPLO_RBAC_OVERRIDES.reportes]).toEqual([
      "gestion",
      "admin_sede",
    ]);
    expect([...TEMPLO_RBAC_OVERRIDES.deudas]).toEqual([
      "coach",
      "gestion",
      "admin_sede",
    ]);
  });
});

/**
 * 2026-09-08 — rol `admin_sede` (migración 0225).
 *
 * La regla del rol es "donde está `gestion`, está `admin_sede`", con las
 * excepciones que este bloque fija literalmente. Lo que hace al rol seguro NO es
 * este archivo sino `enforcedBranchIds` / `enforceBranchScope`
 * (shared/branch-access.ts), que le acotan los listados a sus `user_branches` —
 * acá sólo se congela QUÉ superficie le queda habilitada, para que ensanchar un
 * set en el futuro no le abra Programas o Entrenamiento sin que nadie lo note.
 */
describe("RBAC — rol admin_sede (sede-scoped)", () => {
  const ENTRA = {
    ALL_STAFF_ROLES,
    CAJA_ROLES,
    COACH_DEBTS_ROLES,
    ANALYTICS_OPERATIONAL_ROLES,
    ANALYTICS_ADMIN_ROLES,
    ATTENDANCE_ROLES,
    MEMBER_ROLES,
    MEMBER_LIFECYCLE_ROLES,
    PAYMENT_ROLES,
    SUBSCRIPTION_ROLES,
    PLANES_READ_ROLES,
    FINANCE_READ_ROLES,
    FINANCE_WRITE_ROLES,
    FINANCE_LOAD_ROLES,
    FINANCE_VOID_ROLES,
    FINANCE_ADJUSTMENT_ROLES,
    INVITATION_FOLLOWUP_ROLES,
    CHURNED_MEMBERS_ROLES,
  };

  const NO_ENTRA = {
    OWNER_ROLES: ["owner"],
    ADMIN_ROLES: ["admin", "owner"],
    COACH_ROLES,
    TRAINING_ROLES,
    PROGRAMAS_ROLES,
    PROGRAMAS_LIST_ROLES,
    PLANES_WRITE_ROLES,
    TV_CONTROL_ROLES,
    CHECKIN_ROSTER_ROLES,
    STAFF_ATTENDANCE_ROLES,
    STAFF_ATTENDANCE_REPORT_ROLES,
    REFERRAL_PROGRAM_REPORT_ROLES,
    ANATOMIA_STAFF_ROLES,
  };

  it.each(Object.entries(ENTRA))(
    "admin_sede ∈ %s (hereda la superficie de gestion)",
    (_name, set) => {
      expect([...(set as readonly string[])]).toContain(ADMIN_SEDE_ROLE);
    },
  );

  it.each(Object.entries(NO_ENTRA))(
    "admin_sede ∉ %s (dueño / entrenamiento / jornada / TV)",
    (_name, set) => {
      expect([...(set as readonly string[])]).not.toContain(ADMIN_SEDE_ROLE);
    },
  );

  it("PROGRAMAS_LIST_ROLES deja de coincidir en valor con FINANCE_WRITE_ROLES", () => {
    // Eran byte-idénticos hasta 2026-09-08. `admin_sede` rompe la coincidencia a
    // propósito: entra en finanzas, NO en Programas.
    expect([...FINANCE_WRITE_ROLES]).toContain(ADMIN_SEDE_ROLE);
    expect([...PROGRAMAS_LIST_ROLES]).not.toContain(ADMIN_SEDE_ROLE);
  });
});

/**
 * 2026-10-06 — rol `coach_actividad` (migración 0258): profe de actividad
 * (yoga) con la superficie operativa de coach pero SIN plata. Este bloque
 * congela QUÉ sets lo incluyen y, sobre todo, cuáles NO: ensanchar uno de los
 * excluidos le abriría cobros / caja / deudas / planes.
 */
describe("RBAC — rol coach_actividad (profe sin plata)", () => {
  const ENTRA = {
    ALL_STAFF_ROLES,
    ATTENDANCE_ROLES,
    MEMBER_ROLES,
    TV_CONTROL_ROLES,
    CHECKIN_ROSTER_ROLES,
    STAFF_ATTENDANCE_ROLES,
    ANATOMIA_STAFF_ROLES,
  };

  const NO_ENTRA = {
    COACH_ROLES,
    TRAINING_ROLES,
    COACH_DEBTS_ROLES,
    CAJA_ROLES,
    PAYMENT_ROLES,
    SUBSCRIPTION_ROLES,
    PLANES_READ_ROLES,
    PLANES_WRITE_ROLES,
    PROGRAMAS_ROLES,
    PROGRAMAS_LIST_ROLES,
    FINANCE_LOAD_ROLES,
    FINANCE_WRITE_ROLES,
    FINANCE_READ_ROLES,
    FINANCE_VOID_ROLES,
    FINANCE_ADJUSTMENT_ROLES,
    MEMBER_LIFECYCLE_ROLES,
    ANALYTICS_OPERATIONAL_ROLES,
    ANALYTICS_ADMIN_ROLES,
    STAFF_ATTENDANCE_REPORT_ROLES,
  };

  it.each(Object.entries(ENTRA))(
    "coach_actividad ∈ %s (superficie operativa de coach)",
    (_name, set) => {
      expect([...(set as readonly string[])]).toContain(COACH_ACTIVIDAD_ROLE);
    },
  );

  it.each(Object.entries(NO_ENTRA))(
    "coach_actividad ∉ %s (plata / entrenamiento / dueño)",
    (_name, set) => {
      expect([...(set as readonly string[])]).not.toContain(
        COACH_ACTIVIDAD_ROLE,
      );
    },
  );

  it("isFinanceBlindRole es true SOLO para coach_actividad", () => {
    expect(isFinanceBlindRole("coach_actividad")).toBe(true);
    for (const role of [
      "coach",
      "admin",
      "owner",
      "gestion",
      "recepcion",
      "admin_sede",
      "tv",
      "member",
    ]) {
      expect(isFinanceBlindRole(role)).toBe(false);
    }
  });

  it("isCoachLikeRole es true para coach y coach_actividad, nada más", () => {
    expect(isCoachLikeRole("coach")).toBe(true);
    expect(isCoachLikeRole("coach_actividad")).toBe(true);
    for (const role of [
      "admin",
      "owner",
      "gestion",
      "recepcion",
      "admin_sede",
    ]) {
      expect(isCoachLikeRole(role)).toBe(false);
    }
  });
});
