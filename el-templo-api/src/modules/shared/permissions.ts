/**
 * Centralized Role Permission Registry
 *
 * Single source of truth for role-based access control across all API modules.
 * Maps to the permission matrix defined in Phase 66 CONTEXT.md.
 *
 * Hierarchy: owner > admin > coach = gestion (parallel)
 */

/** All staff roles (non-member). Used for login gating in admin app. */
export const ALL_STAFF_ROLES = [
  "coach",
  "admin",
  "owner",
  "gestion",
  "recepcion",
  // 2026-09-08 (migración 0225): el admin_sede de sucursal entra al admin como
  // cualquier otro empleado. Su alcance NO lo da este set sino `user_branches`
  // + `enforcedBranchIds` (shared/branch-access.ts). Ver ADMIN_SEDE_ROLE abajo.
  "admin_sede",
  // 2026-10-06 (migración 0258): profe de actividad SIN plata. Entra al admin
  // como cualquier empleado; lo financiero se le recorta por set y por
  // `isFinanceBlindRole`. Ver COACH_ACTIVIDAD_ROLE abajo.
  "coach_actividad",
] as const;

/** Roles that can access owner-only features (franchise, users, blog, gladius, academy, app-waitlist, labs). */
export const OWNER_ROLES = ["owner"] as const;

/** Roles that can access admin-level features (planes, analiticas, configuracion, blog, gladius, academy, etc). */
export const ADMIN_ROLES = ["admin", "owner"] as const;

/** Roles that can access coach-level features (programs enrollment, alumnos). */
export const COACH_ROLES = [
  "coach",
  "admin",
  "owner",
  "gestion",
  "recepcion",
] as const;

/** Roles that can access training features (sesiones, generar, ejercicios, horarios). */
export const TRAINING_ROLES = ["coach", "owner"] as const;

/**
 * Email of the original planning coach (Fran). Kept as its own constant because
 * migration 0017 seeds it literally and several tests create that user. Access
 * is decided by TRAINING_COACH_EMAILS below, not by this constant alone.
 */
export const TRAINING_EXCLUSIVE_COACH_EMAIL = "Scaine7@hotmail.com";

/**
 * Emails of the coaches ("planificadores") allowed into the Entrenamiento admin
 * surface (sesiones, programador, ejercicios, árbol). Identified by email rather
 * than user.id because the email is stable across environments, whereas the
 * numeric id depends on row insert order and differs between local / staging /
 * prod. Mirrored in el-templo-admin/src/utils/trainingAccess.ts — keep both
 * lists identical.
 *
 * 2026-12-21: se suma Luciano Luengo como planificador.
 */
export const TRAINING_COACH_EMAILS: readonly string[] = [
  TRAINING_EXCLUSIVE_COACH_EMAIL,
  "luchoeluengo@gmail.com",
];

const TRAINING_COACH_EMAILS_LOWER = new Set(
  TRAINING_COACH_EMAILS.map((email) => email.toLowerCase()),
);

/**
 * Whether a user may access the Entrenamiento admin surface. Owners always
 * retain full access; among the rest, only the planning coaches listed in
 * TRAINING_COACH_EMAILS are allowed. Stricter than TRAINING_ROLES: a plain
 * coach who is not in the list is rejected.
 */
export function canAccessTraining(user: {
  role: string;
  email: string | null;
}): boolean {
  if (user.role === "owner") return true;
  return (
    user.email != null &&
    TRAINING_COACH_EMAILS_LOWER.has(user.email.toLowerCase())
  );
}

/** Quién revisa los ejercicios con cuerpo 3D: owner y admin, más los profes planificadores (TRAINING_COACH_EMAILS). */
export function canReviewExercises3d(user: {
  role: string;
  email: string | null;
}): boolean {
  return (
    (ADMIN_ROLES as readonly string[]).includes(user.role) ||
    canAccessTraining(user)
  );
}

/**
 * Templo-specific RBAC overrides layered ON TOP OF the white-label core.
 *
 * Direction-of-composition rule (D-06 + `.docs/saas-multitenancy/04-mecanismo-modulos.md`):
 * the SaaS core defines the generic 2-level surface (owner/admin = "Dueño" via
 * ADMIN_ROLES; employees via the module role sets). Tenant customizations are
 * expressed as an override object that WIDENS a core set for El Templo, and the
 * composition always flows override → core (`[...override, ...ADMIN_ROLES]`),
 * NEVER core → Templo. This keeps the core free of Templo-isms: a fresh tenant
 * gets the core sets unchanged; El Templo layers `reportes`/`deudas` on top.
 *
 * - `reportes`: extra roles (beyond Dueño) that see Reportes/Caja → gestion +
 *   admin_sede (2026-09-08: el admin_sede de sucursal ve la caja de SU sede — el
 *   recorte por sede lo hace `enforcedBranchIds`, no este set).
 * - `deudas`: extra roles (beyond Dueño) that see the simplified Deudas tab →
 *   coach + gestion + admin_sede (coach so profes can look up what to collect at
 *   the door).
 */
export const TEMPLO_RBAC_OVERRIDES = {
  reportes: ["gestion", "admin_sede"],
  deudas: ["coach", "gestion", "admin_sede"],
} as const;

/**
 * Roles that can access caja and reportes (gestion, admin, owner).
 *
 * Composed core + Templo override (D-01/D-02/D-03/D-06): the Dueño core
 * (ADMIN_ROLES) plus the Templo `reportes` override. Order preserved so the
 * effective value stays byte-identical to the historical
 * `["gestion", "admin", "owner"]` — consumers (reports, leads) are untouched.
 */
export const CAJA_ROLES = [
  ...TEMPLO_RBAC_OVERRIDES.reportes,
  ...ADMIN_ROLES,
] as const;

/**
 * Fase 205 (Oficina, D-10): roles que ven la central de temas de gestión
 * (`/api/admin/office`). Espejo del Tablero (`WEEKLY_BOARD_ROLES`): solo
 * `owner` y `admin`; `gestion`, `admin_sede`, `recepcion` y `coach` quedan
 * afuera. Es también la única fuente de quién puede ser responsable de un
 * tema o recibir una mención. Literal propio (no `CAJA_ROLES`) para que abrir o
 * cerrar Oficina sea una decisión de este módulo y no un efecto de reportes.
 */
export const OFFICE_ROLES = ["owner", "admin"] as const;

/** Roles that can read the operational analytics endpoints surfaced inside
 *  Reportes — attendance, unique members, check-in adoption, and engagement
 *  (Phase 117). Mirrors the Reportes route access (gestion + admin + owner).
 *  The financial/KPI/member analytics endpoints stay admin-only
 *  (ANALYTICS_ADMIN_ROLES, below). */
export const ANALYTICS_OPERATIONAL_ROLES = [
  "gestion",
  "admin",
  "owner",
  "admin_sede",
] as const;

/**
 * Roles that can read the admin-only analytics endpoints (KPIs, member
 * analytics, financial analytics, retention/churn/ltv/etc.) — Dueño (ADMIN_ROLES)
 * + `admin_sede` (2026-09-08, feedback UAT). El admin_sede las ve, pero SIEMPRE
 * acotadas a SU sede: todas esas rutas ya encadenan `enforceBranchScope` (D-14),
 * así que ensanchar este set no le abre datos de otra sucursal, solo la
 * pantalla de Analíticas de la suya. `gestion` sigue afuera — literal en vez de
 * `[...ADMIN_ROLES, "admin_sede"]` sería equivalente en valor, pero se declara
 * explícito para que quede fijado byte a byte por `rbac-sets.test.ts` igual
 * que el resto de los sets nuevos del rol.
 */
export const ANALYTICS_ADMIN_ROLES = ["admin", "owner", "admin_sede"] as const;

/**
 * Roles que ven la lista de Bajas del mes (`GET /admin/analytics/churned-members`
 * y su Excel), 2026-12-17: gestión no entra a Analíticas, pero la lista de bajas
 * es lista de trabajo (a quién llamar y por qué se fue), así que también vive
 * como pestaña de Reportes. El resto de Analíticas sigue en
 * `ANALYTICS_ADMIN_ROLES`. Mismo alcance que el resto: `admin_sede` acotado a
 * sus sedes (`enforceBranchScope`), gestión/admin a su país. Recepción afuera.
 */
export const CHURNED_MEMBERS_ROLES = [
  "gestion",
  "admin_sede",
  "admin",
  "owner",
] as const;

/**
 * Roles que ven los reportes agregados del programa de Invitaciones/Referidos
 * (`GET /admin/referrals/ab-results`, y desde la Fase 194 el reporte
 * `GET /admin/referrals/invitations/report`; antes se llamaba `REFERRAL_AB_RESULTS_ROLES`)
 * — 2026-09-09. La bandeja de leads (y su seguimiento) salió de este set: ver
 * `INVITATION_FOLLOWUP_ROLES`. Superficie SIN dimensión de
 * sede (números de TODO el gimnasio, no filtrables por branch): el admin_sede
 * queda afuera a propósito, a diferencia de `ANALYTICS_OPERATIONAL_ROLES` (del
 * que este set se separa) — no hay `enforceBranchScope` que lo acote y mostrarle
 * el agregado global violaría el alcance por sede del rol.
 */
export const REFERRAL_PROGRAM_REPORT_ROLES = [
  "gestion",
  "admin",
  "owner",
] as const;

/**
 * Roles que operan el SEGUIMIENTO de invitados del programa de Invitaciones
 * (bandeja `GET /admin/referrals/invitations`, su contador `pending-count` y las
 * escrituras `PATCH .../:invitationId/followup` y `POST .../:invitationId/notes`).
 * A diferencia del reporte agregado (`REFERRAL_PROGRAM_REPORT_ROLES`), esta es una
 * lista de trabajo POR FILA con sede propia (`invitations.branch_id`), igual que
 * Renovaciones: por eso entra `admin_sede`, que la ve y la opera acotada a sus
 * sedes (`enforcedBranchIds`). Mismos roles que `CAJA_ROLES` (gestion, admin_sede,
 * admin, owner), pero como literal propio para que abrir o cerrar este seguimiento
 * sea una decisión de este módulo y no un efecto de Caja. Recepción y coach quedan
 * afuera (403).
 */
export const INVITATION_FOLLOWUP_ROLES = [
  "gestion",
  "admin_sede",
  "admin",
  "owner",
] as const;

/**
 * Roles que ESCRIBEN los parámetros del programa de Invitaciones
 * (`PUT /api/admin/settings/invitations`, Fase 194). D-10c: gestión carga el
 * tope en dinero cuando quiera, así que no es owner-only. Coach, recepción y
 * admin_sede quedan afuera (T-194-21): los parámetros mueven plata y reglas
 * antiabuso de todo el gimnasio. La lectura (GET) es para cualquier staff.
 */
export const INVITATION_SETTINGS_WRITE_ROLES = [
  "gestion",
  "admin",
  "owner",
] as const;

/** Roles that can view the simplified Deudas tab for coaches. Coach included
 *  on top of the Dueño core so professors can look up how much to collect from
 *  a member at the door without exposing the full financial detail surface
 *  (see FINANCE_READ_ROLES, which excludes coach for privacy).
 *
 *  Composed core + Templo override (D-06): the Dueño core (ADMIN_ROLES) plus
 *  the Templo `deudas` override. Order preserved so the effective value stays
 *  byte-identical to the historical `["coach", "gestion", "admin", "owner"]` —
 *  consumers (coach routes) are untouched. */
export const COACH_DEBTS_ROLES = [
  ...TEMPLO_RBAC_OVERRIDES.deudas,
  ...ADMIN_ROLES,
] as const;

/** Roles that can access attendance features (coach, admin, owner, gestion, recepcion, admin_sede, coach_actividad). */
export const ATTENDANCE_ROLES = [
  "coach",
  "admin",
  "owner",
  "gestion",
  "recepcion",
  "admin_sede",
  "coach_actividad",
] as const;

/**
 * Roles that can access member management (coach, admin, owner, gestion, recepcion, admin_sede, coach_actividad).
 * coach_actividad (2026-10-06) ve la lista y el detalle del alumno, pero sin
 * plata: members/routes.ts le recorta plan/deuda/suscripción por
 * `isFinanceBlindRole`.
 */
export const MEMBER_ROLES = [
  "coach",
  "admin",
  "owner",
  "gestion",
  "recepcion",
  "admin_sede",
  "coach_actividad",
] as const;

/**
 * Roles que revisan las fotos de perfil de la comunidad (la cola, aprobar,
 * rechazar y quitar). Decisión de Franco del 2026-11-18 (fase 215, "Revisión de
 * fotos", DECISIONES-REVISION-2026-11-18.md): `coach` y `coach_actividad` dejan
 * de revisar (revoca la parte de revisión de la D-46) y siguen cargando la foto
 * de ficha (`users.photo_url`) como siempre. El acotado por sede de `admin_sede`
 * lo fuerza `enforcedBranchIds` / `enforceMemberBranchScope`, no este set.
 */
export const PHOTO_REVIEW_ROLES = [
  "admin",
  "owner",
  "gestion",
  "recepcion",
  "admin_sede",
] as const;

/** Roles that can access payment management. */
export const PAYMENT_ROLES = [
  "coach",
  "admin",
  "owner",
  "gestion",
  "recepcion",
  "admin_sede",
] as const;

/** Roles that can access subscription management. */
export const SUBSCRIPTION_ROLES = [
  "coach",
  "admin",
  "owner",
  "gestion",
  "recepcion",
  "admin_sede",
] as const;

/**
 * Roles that can WRITE subscription plans / promo plans (create, update,
 * deactivate, bulk-migrate) — the Dueño core only (owner + admin).
 *
 * Closes the D-11 privilege-escalation bug: the subscriptions plugin gates the
 * whole module with SUBSCRIPTION_ROLES (which includes coach, needed for the
 * PoS assign/renew/pause flows), so without a per-handler guard a coach could
 * create/edit/archive plans and promos by API. This set is applied per-handler
 * on the 7 write endpoints. NOT owner-only: admin is also "Dueño" (D-01).
 */
export const PLANES_WRITE_ROLES = ADMIN_ROLES;

/**
 * Roles that can READ subscription plans (GET /plans) — all staff. Planes is
 * read-only for the employee surface: a coach sees the plan catalog (to quote
 * prices) but cannot mutate it (D-11). = SUBSCRIPTION_ROLES.
 */
export const PLANES_READ_ROLES = SUBSCRIPTION_ROLES;

/**
 * Roles that can operate the admin CRUD of micro-programs (Programas) — the
 * Dueño core only (owner + admin).
 *
 * Closes the D-15/D-04 backdoor: the programs admin CRUD historically gated on
 * CAJA_ROLES (which includes gestion), but Programas is a Dueño-only training
 * surface — gestion must not create/edit/list/deactivate programs by API. This
 * set REPLACES the CAJA_ROLES check on the 7 admin CRUD handlers of the
 * programs module. Programas is a training surface that phase 156 will move to
 * the Templo layer; today it is owner + admin.
 */
export const PROGRAMAS_ROLES = ADMIN_ROLES;

/**
 * Roles that can READ the program catalog — GET /admin/programs (list) only —
 * = the administrative staff (owner + admin + gestion + recepcion), WITHOUT coach.
 *
 * Espeja en FORMA el par PLANES_WRITE_ROLES / PLANES_READ_ROLES (separar lectura
 * de escritura en el módulo) y en VALOR a FINANCE_WRITE_ROLES
 * (["owner","admin","gestion","recepcion"]). Se declara con literal (no la
 * referencia FINANCE_WRITE_ROLES) porque esa constante se declara MÁS ABAJO en
 * este archivo — usarla acá caería en la temporal dead zone; el valor queda
 * fijado por rbac-sets.test.ts. (2026-09-08: la equivalencia de valor con
 * FINANCE_WRITE_ROLES se ROMPIÓ a propósito — `admin_sede` entra en finanzas pero
 * NO en Programas, que es superficie de dueño.)
 *
 * Por qué existe: angostar GET /admin/programs a dueño-only (Plan 01) rompió dos
 * consumidores frontend vivos que corren para staff no-dueño — la columna
 * "Programa" de `PlanesPage.vue` (Planes en modo lectura, abierto a todo el
 * staff en esta fase) y el diálogo `AssignProgramAddonDialog.vue`, cuyo POST de
 * asignación ya está permitido a gestion/recepcion vía FINANCE_WRITE_ROLES
 * (D-22). Reabrir el listado a ese mismo set deja el flujo consistente.
 *
 * Coach queda EXCLUIDO per D-10: Programas es una superficie de entrenamiento
 * que NO se le muestra al empleado-profe (la opción "todo incluido programas"
 * fue rechazada en la discusión de fase); coach tampoco puede asignar add-ons,
 * así que no tiene uso funcional del catálogo.
 *
 * La escritura/detalle/analytics/deactivate sigue dueño-only vía PROGRAMAS_ROLES
 * (D-15) — este set gatea ÚNICAMENTE el GET de listado.
 */
export const PROGRAMAS_LIST_ROLES = [
  "owner",
  "admin",
  "gestion",
  "recepcion",
] as const;

export type AdminRole = (typeof ALL_STAFF_ROLES)[number];

/** Roles that can create finance transactions of operational kinds
 *  (plan_charge, debt_settlement, refund, advance_payment) — Phase 106 D-02. */
export const FINANCE_WRITE_ROLES = [
  "owner",
  "admin",
  "gestion",
  "recepcion",
  "admin_sede",
] as const;

/**
 * Roles that can use the coach LOAD endpoints (Phase 140 D-06): the dead-simple
 * PoS "Cargar pago" surface where coach renewals/standalone charges are born
 * PENDIENTE (validation_status derived server-side from the role, never the
 * body). = FINANCE_WRITE_ROLES + coach. This gates ONLY the load endpoints;
 * coach stays ABSENT from FINANCE_VOID_ROLES / FINANCE_ADJUSTMENT_ROLES /
 * FINANCE_READ_ROLES (no validating/observing/voiding, no caja balances —
 * D-06/D-08). Do NOT widen those three sets.
 */
export const FINANCE_LOAD_ROLES = [...FINANCE_WRITE_ROLES, "coach"] as const;

/** Roles that can create kind=adjustment (sensitive — Phase 106 D-01). */
export const FINANCE_ADJUSTMENT_ROLES = [
  "owner",
  "admin",
  "gestion",
  "admin_sede",
] as const;

/** Roles that can void a finance transaction (Phase 106 D-03 — recepcion excluded for abuse risk). */
export const FINANCE_VOID_ROLES = [
  "owner",
  "admin",
  "gestion",
  "admin_sede",
] as const;

/** Roles that can read finance transactions / financial history (Phase 106 D-04 — coach excluded for privacy). */
export const FINANCE_READ_ROLES = [
  "owner",
  "admin",
  "gestion",
  "recepcion",
  "admin_sede",
] as const;

/**
 * Roles que operan Egresos (fase 209, DI-14): Gastos, Por pagar, Resumen, cargar
 * pagos y las opciones del formulario. `admin_sede`, `recepcion`, `coach` y
 * `coach_actividad` NO entran. OJO: el hook del plugin finance deja pasar a
 * `admin_sede` y `recepcion` (están en FINANCE_READ_ROLES), así que cada ruta
 * de Egresos tiene que chequear este set y responder 403.
 */
export const EXPENSES_ROLES = ["owner", "admin", "gestion"] as const;

/**
 * Roles que anulan un gasto o un pago de Egresos (fase 209, DI-14). Rubros ya
 * usa `ADMIN_ROLES` en las rutas de cost-centers. Es un literal propio (no un
 * alias de `ADMIN_ROLES`) para que abrir o cerrar Egresos sea una decisión
 * visible en el diff.
 */
export const EXPENSES_VOID_ROLES = ["owner", "admin"] as const;

/**
 * Resultado por sede (fase 211, D-17/DI-01): solo owner y admin. Literal propio
 * (no alias de `EXPENSES_VOID_ROLES`) para que abrir o cerrar el Resultado sea
 * una decisión visible en el diff. Gestión pasa `EXPENSES_ROLES` (opera
 * Egresos), así que cada ruta del Resultado chequea ESTE set.
 */
export const EXPENSES_RESULT_ROLES = ["owner", "admin"] as const;

/** Roles that can soft-delete a member and reset member passwords. */
export const MEMBER_LIFECYCLE_ROLES = [
  "owner",
  "admin",
  "gestion",
  "admin_sede",
] as const;

/**
 * Roles DESTINO cuya contraseña se puede resetear a la temporal desde la ficha
 * (PUT /admin/members/:userId/password). Todos están por DEBAJO de
 * MEMBER_LIFECYCLE_ROLES, así que el reset no permite escalar privilegios:
 * quien resetea ya tiene más permisos que la cuenta que podría usar.
 * `coach` entra porque hay profes que también entrenan como alumnos (caso
 * Patricio Duran, 2026-11-04). El resto del staff (recepcion, gestion,
 * admin_sede, admin, owner, tv) solo lo cambia el owner desde Usuarios.
 */
export const TEMP_PASSWORD_RESETTABLE_ROLES = ["member", "coach"] as const;

/**
 * Fase 194: roles que operan las invitaciones desde la ficha del alumno — ver
 * la pestaña Invitaciones, crear una invitación EN NOMBRE de un socio (canal
 * asistido D-16: ficha del invitado y alta "Nuevo en Prueba"), cargar quién lo
 * invitó (D-17) y anular. Incluye `recepcion` (es quien de verdad carga las
 * invitaciones; decisión de Franco 2026-10-13: la pestaña es la de todas las
 * operaciones y recepción ve todo) pero NO `coach`.
 */
export const INVITATION_ROLES = [
  "owner",
  "admin",
  "gestion",
  "admin_sede",
  "recepcion",
] as const;

/**
 * Roles that can operate the branch TV screen (Fase 164 D-01): vincular un
 * televisor a una sede, listarlos, revocarlos y manejar la botonera de clase.
 * = el core Dueño (ADMIN_ROLES) + coach, porque el profe es quien tiene el TV
 * enfrente durante la clase y quien lo vincula el día que lo cuelgan.
 *
 * Composición override → core igual que FINANCE_LOAD_ROLES: `[...ADMIN_ROLES,
 * "coach"]`. El valor efectivo es `["admin", "owner", "coach"]` y está fijado
 * byte a byte por `rbac-sets.test.ts`.
 *
 * ALCANCE: gatea ÚNICAMENTE el plugin `/api/admin/tv`. NO habilita ninguna otra
 * superficie — coach sigue AUSENTE de FINANCE_READ_ROLES, FINANCE_VOID_ROLES,
 * PROGRAMAS_LIST_ROLES, etc. No ensanchar este set para reusarlo en otro módulo:
 * si otro módulo necesita "dueño + coach", que declare el suyo.
 *
 * El acceso por SEDE no lo resuelve este set: lo impone `requireBranchAccess`
 * sobre `request.scope` (Rule 4 acota al coach a sus sedes operativas), así que
 * un coach de Moreno no puede vincular un TV de Jujuy aunque pase este guard.
 */
export const TV_CONTROL_ROLES = [
  ...ADMIN_ROLES,
  "coach",
  "tv",
  // 2026-10-06: el profe de actividad (yoga) tiene el TV enfrente igual que el coach.
  "coach_actividad",
] as const;

/**
 * Fase 200 R1: Admin › Anatomía = staff de piso, mismo valor que PLANIS_ROLES
 * del admin (`coach`, `admin`, `owner`, `coach_actividad`). No es trainingOnly:
 * si no, los profes no la ven (200-RESEARCH Open Question 1). Deliberadamente
 * EXCLUYE gestion, recepcion, member, tv y admin_sede. Fijado byte a byte por
 * `rbac-sets.test.ts`.
 */
export const ANATOMIA_STAFF_ROLES = [
  ...ADMIN_ROLES,
  "coach",
  "coach_actividad",
] as const;

/**
 * Rol de la cuenta dedicada de los televisores (2026-09-07, migración 0222).
 *
 * Nació de un incidente: las pantallas de dos sedes estaban logueadas con la
 * cuenta de un coach y, al editarle las sedes desde Usuarios, `user_branches`
 * se reescribió y el poll pasó a 403 (`BRANCH_OUT_OF_SCOPE`) sin que la
 * pantalla avisara. Con este rol:
 *   - entra SOLO a `/api/admin/tv` (`TV_CONTROL_ROLES`), a nada más — NO está
 *     en ALL_STAFF_ROLES ni en MEMBER_ROLES a propósito;
 *   - `canAccessBranch` (Regla 2b) le da todas las sedes reales del gimnasio
 *     sin mirar `user_branches`, así que cambiar sedes/horarios de profes no
 *     lo toca;
 *   - la lista de sedes la saca de `GET /api/admin/tv/branches`, no del módulo
 *     de socios.
 */
export const TV_ACCOUNT_ROLE = "tv" as const;

/**
 * Rol del admin_sede de sucursal (2026-09-08, migración 0225).
 *
 * Un admin_sede activo de UNA sede que hace gestión administrativa + financiera
 * de SUS sedes: caja (saldos, movimientos, retiros, bandeja pendiente), cobros,
 * alumnos, sesiones de prueba y leads. Hereda la superficie de `gestion` (está
 * en todos los sets donde está `gestion`, salvo los que excluyen a gestión a
 * propósito: CHECKIN_ROSTER_ROLES, STAFF_ATTENDANCE_ROLES, TV_CONTROL_ROLES, y
 * los de Programas/Entrenamiento, que son superficie de dueño).
 *
 * Lo que lo hace distinto de `gestion` NO es este set sino el ALCANCE:
 *   - `attachScope` le carga `branchIds` desde `user_branches` (igual que
 *     coach/recepción), no `users.country`;
 *   - `canAccessBranch` lo resuelve por la Regla 4 (sede ∈ branchIds);
 *   - `enforcedBranchIds` (shared/branch-access.ts) FUERZA el filtro por sede
 *     en los listados y agregados: pedir otra sede es 403 y omitir la sede
 *     filtra a las suyas, en vez de degenerar a "todo el país" como pasa hoy
 *     con coach/recepción (gap preexistente que este rol NO cambia).
 */
export const ADMIN_SEDE_ROLE = "admin_sede" as const;

/**
 * Rol del profe de actividad (2026-10-06, migración 0258) — p. ej. el profe de
 * yoga. Hace TODO lo que hace un `coach` en el piso (alumnos, horarios, tomar
 * asistencia, TV, planis, jornada, ser profe de un horario) EXCEPTO plata: no
 * cobra (PoS / coach-load), no ve ni cuenta la caja, no ve deudas, planes,
 * suscripciones ni historial financiero del alumno. El recorte sale de DOS
 * lados: está AUSENTE de COACH_ROLES / TRAINING_ROLES / PAYMENT_ROLES /
 * SUBSCRIPTION_ROLES / FINANCE_LOAD_ROLES / COACH_DEBTS_ROLES, y donde un set
 * compartido lo deja pasar (MEMBER_ROLES) el handler anula los campos de plata
 * con `isFinanceBlindRole`. Su alcance por sede es `user_branches` igual que
 * coach (ver `isCoachLikeRole`).
 */
export const COACH_ACTIVIDAD_ROLE = "coach_actividad" as const;

/**
 * ¿Rol ciego a las finanzas? Hoy solo `coach_actividad`. Usar SIEMPRE este
 * helper para recortar datos de plata en respuestas compartidas (en vez de
 * comparar el literal), así un segundo rol sin plata se agrega en un solo lugar.
 */
export function isFinanceBlindRole(role: string): boolean {
  return role === COACH_ACTIVIDAD_ROLE;
}

/**
 * ¿Se comporta como profe en el piso? `coach` o `coach_actividad`. Para los
 * sitios donde el código compara `role === "coach"` por comportamiento de profe
 * (alcance por `user_branches`, auto-escaneo de asistencia, asignable como profe
 * de horario) y NO por plata: lo financiero sigue mirando `role === "coach"`
 * (p. ej. la validación pendiente de lo que cobra un coach).
 */
export function isCoachLikeRole(role: string): boolean {
  return role === "coach" || role === COACH_ACTIVIDAD_ROLE;
}

/**
 * Roles que ven el "Registro del día" del alumno (energía/sueño/molestias) en la
 * lista de asistencia y en la card de Horarios (2026-08-13): el core Dueño
 * (ADMIN_ROLES) + coach, porque el profe es quien tiene la clase enfrente y
 * ajusta el entrenamiento según cómo llegó cada uno.
 *
 * Valor efectivo `["admin", "owner", "coach"]`, fijado byte a byte por
 * `rbac-sets.test.ts`. Deliberadamente EXCLUYE gestion/recepcion: el check-in es
 * dato de salud autorreportado con nombre y apellido, y la vista de Feedback lo
 * mantiene dueño-only. Coincide en VALOR con TV_CONTROL_ROLES, pero se declara
 * aparte a propósito (misma regla que ahí: "si otro módulo necesita dueño +
 * coach, que declare el suyo") para que ensanchar uno no ensanche el otro.
 */
export const CHECKIN_ROSTER_ROLES = [
  ...ADMIN_ROLES,
  "coach",
  // 2026-10-06: el profe de actividad también ajusta la clase según cómo llegó cada uno.
  "coach_actividad",
] as const;

/**
 * Roles que pueden abrir/cerrar su propia jornada laboral (check-in/check-out
 * de staff, 2026-09-07): el core Dueño (ADMIN_ROLES) + coach + recepcion —
 * el personal que efectivamente trabaja en piso y tiene que fichar
 * entrada/salida.
 *
 * EXCLUYE a propósito `gestion` (decisión de Franco 2026-09-07: no ve
 * Check-in "en absoluto"), `tv` (la cuenta dedicada de los televisores, D-01
 * de TV_CONTROL_ROLES — una pantalla de pared no ficha jornada) y `member`
 * (un socio no es staff). Se declara como literal (no compone sobre otro set)
 * porque es el único módulo que necesita exactamente esta combinación de
 * roles — ensanchar ATTENDANCE_ROLES o MEMBER_ROLES para este caso los
 * acoplaría a un módulo que no tienen por qué conocer.
 */
export const STAFF_ATTENDANCE_ROLES = [
  "coach",
  "recepcion",
  "admin",
  "owner",
  // 2026-10-06: ficha jornada pero SIN caja (checklist reducido, ver
  // staff-attendance/checklist.ts y isFinanceBlindRole).
  "coach_actividad",
] as const;

/**
 * Roles que pueden ver el registro de jornadas de TODO el staff
 * (`GET /api/admin/staff-attendance/shifts`) — solo el core Dueño
 * (ADMIN_ROLES): es información de gestión del negocio. Subconjunto de
 * STAFF_ATTENDANCE_ROLES: coach y recepcion pueden fichar su propia jornada
 * pero NO ven el registro ajeno (mismo criterio de privacidad que
 * FINANCE_READ_ROLES vs FINANCE_LOAD_ROLES). Se declara aparte de ADMIN_ROLES
 * para que ensanchar uno no ensanche el otro.
 */
export const STAFF_ATTENDANCE_REPORT_ROLES = ["admin", "owner"] as const;
