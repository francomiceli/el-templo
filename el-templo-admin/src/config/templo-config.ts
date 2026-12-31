import type { AdminRole, AdminUser } from 'src/types/admin';
import { canAccessTraining, canReviewExercises3d } from 'src/utils/trainingAccess';

/**
 * Templo Config — single declarative source of truth for the admin drawer.
 *
 * Direction-of-imports rule (D-06 + `.docs/saas-multitenancy/04-mecanismo-modulos.md`):
 * this config imports FROM `types/admin.ts` and `utils/trainingAccess.ts`; NOTHING
 * in the core imports this config. It is the tenant/plantilla layer; the core stays
 * free of Templo-isms.
 *
 * The nav only HIDES items — it is NOT security (D-04). The real gate is the API
 * (Plan 01 + existing router/route guards). A hidden item still returns 403 by API.
 *
 * v5.4 (Reforma del Admin): la categoría monolítica "Templo" se disolvió y sus
 * entradas se redistribuyeron en Gestión / Entrenamiento / Landing; Deudas quedó
 * como herramienta coach-only del Templo (owner/admin la ven dentro de Reportes).
 */

/**
 * Central gate for the Templo-specific feature surface (Entrenamiento, Campañas,
 * Profes, landing). When multi-tenancy lands this becomes per-tenant config
 * (D-06 + `.docs/saas-multitenancy/04-mecanismo-modulos.md`): a fresh white-label
 * tenant gets `false`, El Templo keeps `true`. Kept as a single constant so the
 * whole Templo layer flips with one edit.
 */
export const TEMPLO_ENABLED = true;

/**
 * Surface gate for the Greek-level system (Alfa..Omega ranks shown in AlumnosPage
 * / AlumnoDetailPage). Like TEMPLO_ENABLED this is a per-INSTALLATION surface flag
 * (D-08) — NOT a per-user gate, so do NOT reuse canAccessTraining here. El Templo
 * keeps the Greek levels visible (`true`); a fresh white-label tenant would set
 * this to `false` to hide the level column/filter/badges. Consumed by Plan 05
 * (AlumnosPage / AlumnoDetailPage). Defaults to TEMPLO_ENABLED so the whole Templo
 * surface flips together, while staying an independent knob for future tenants.
 */
export const TEMPLO_GREEK_LEVELS = TEMPLO_ENABLED;

/**
 * Surface gate for the "Rutinas de entrenamiento" (`/programas`) nav item. Like
 * TEMPLO_GREEK_LEVELS this is a per-INSTALLATION surface flag (D-02/D-07/D-08) —
 * NOT a per-user gate, so do NOT reuse canAccessTraining here (that is the
 * owner-vs-Fran per-user knob of 149 D-15, which still applies on top via the
 * item's `roles`). El Templo keeps the routines surface visible (`true`); a fresh
 * white-label tenant would set this to `false` to hide the /programas item. The
 * nav only HIDES the item — the real gate stays the API (dueño-only by role, 149
 * D-15). Defaults to TEMPLO_ENABLED so the whole Templo surface flips together,
 * while staying an independent knob for future tenants.
 */
export const TEMPLO_TRAINING_ROUTINES = TEMPLO_ENABLED;

/**
 * Copy del precio de $0 (precio "Zero"). En El Templo se llama "Precio Zero"; en un
 * white-label SaaS el mismo mecanismo se ofrece como "Precio promocional" (revisión
 * v5.4). Deriva de TEMPLO_ENABLED para que el copy cambie con el mismo flag que el
 * resto de la superficie Templo. `SHORT` es la variante sin la palabra "Precio"
 * (labels de campos/toggles donde el contexto ya dice "precio").
 */
export const ZERO_PRICE_LABEL = TEMPLO_ENABLED ? 'Precio Zero' : 'Precio promocional';
export const ZERO_PRICE_LABEL_SHORT = TEMPLO_ENABLED ? 'Zero' : 'Promocional';

// ---------------------------------------------------------------------------
// Role sets — mirror the backend permission sets in
// `el-templo-api/src/modules/shared/permissions.ts` (D-01/D-02/D-03/D-15).
// "Dueño" = admin + owner; "Empleado" = coach + gestion + recepcion.
// ---------------------------------------------------------------------------

/**
 * Dueño core (admin + owner). Mirrors ADMIN_ROLES / PROGRAMAS_ROLES of the API.
 * Exported so Plan 04 reuses it in the `meta.allowedRoles` of `/programas`
 * (avoids hardcoding roles inline) and here for Caja/Analíticas/Programas.
 */
export const DUENO_ROLES: AdminRole[] = ['admin', 'owner'];

/** All staff (non-member). Mirrors ALL_STAFF_ROLES of the API. */
export const ALL_STAFF_ROLES: AdminRole[] = [
  'coach',
  'gestion',
  'recepcion',
  'admin',
  'owner',
  // `admin_sede` (2026-09-08): entra a Alumnos/Horarios/Planes como cualquier
  // empleado. Lo que ve adentro lo acota el API a sus sedes.
  'admin_sede',
  // `coach_actividad` (2026-10-06): profe de yoga, sin plata. Entra a Alumnos y
  // Horarios; lo financiero se le oculta (ver isFinanceBlindRole).
  'coach_actividad',
];

/**
 * Rol del profe de actividad (2026-10-06, API mig 0258): todo lo de un coach
 * EXCEPTO plata. Mirrors COACH_ACTIVIDAD_ROLE de `shared/permissions.ts`.
 * El dueño lo asigna en Usuarios ("Profe de actividad").
 */
export const COACH_ACTIVIDAD_ROLE: AdminRole = 'coach_actividad';

/**
 * ¿Rol ciego a las finanzas? Hoy solo `coach_actividad`. Mirrors
 * `isFinanceBlindRole` del API. Las páginas lo usan para OCULTAR plata (planes,
 * deudas, caja, suscripción); el recorte real lo hace el API (403 / campos null).
 */
export function isFinanceBlindRole(role: string | null | undefined): boolean {
  return role === COACH_ACTIVIDAD_ROLE;
}

/**
 * Pagos (PoS): all staff, recepcion INCLUDED. Mirrors FINANCE_LOAD_ROLES
 * (= FINANCE_WRITE_ROLES + coach) of the API.
 */
export const PAGOS_ROLES: AdminRole[] = [
  'coach',
  'gestion',
  'recepcion',
  'admin',
  'owner',
  'admin_sede',
];

/**
 * Deudas detail tabs ("Por deuda" / "Vencidos"): Dueño + gestion, coach EXCLUDED
 * (D-12). Mirrors CAJA_ROLES of the API (the reports plugin guard). The coach
 * only sees "Por socio" (the minimal projection the coach endpoint exposes);
 * the detail tabs are business management → gestion/admin/owner. This only HIDES
 * the tabs — the real gate is the API (reports/outstanding-balances returns 403
 * to coach, plan 153-01 + plugin guard). Do NOT rely on this for security (D-04).
 */
export const DEUDAS_DETAIL_ROLES: AdminRole[] = ['gestion', 'admin', 'owner', 'admin_sede'];

/**
 * Reportes: Dueño + Templo override (gestion). Mirrors CAJA_ROLES of the API.
 */
export const REPORTES_ROLES: AdminRole[] = ['gestion', 'admin', 'owner', 'admin_sede'];

/**
 * Tablero semanal de gerencia (fase 206): admin, owner y admin_sede
 * (2026-11-06, D-02). Espejo exacto de `WEEKLY_BOARD_ROLES` del API
 * (`weekly-board/routes.ts`): cambiar los dos. admin_sede ve solo la columna
 * de su sede, sin Total ni Online, y eso lo fuerza el API. gestion (D-01)
 * queda para más adelante. Esto solo OCULTA: el gate real es el API.
 */
export const TABLERO_ROLES: AdminRole[] = ['admin', 'owner', 'admin_sede'];

/**
 * Planes (read-only for the employee surface): all staff. Mirrors PLANES_READ_ROLES
 * (= SUBSCRIPTION_ROLES) of the API. Edition is hidden in PlanesPage (Plan 04).
 */
export const PLANES_READ_ROLES: AdminRole[] = [
  'coach',
  'gestion',
  'recepcion',
  'admin',
  'owner',
  'admin_sede',
];

/**
 * Caja (saldos/arqueo/retiros): gestión + dueño (2026-09-07: gestión opera la
 * caja a diario). Mirrors the /caja route allowedRoles. El ABM de cuentas
 * sigue admin/owner (CuentasTab lo oculta). Los rubros (ex categorías de egreso)
 * se mudaron a Caja → Egresos → Rubros (fase 209) y siguen admin/owner.
 */
export const CAJA_SALDOS_ROLES: AdminRole[] = ['gestion', 'admin', 'owner', 'admin_sede'];

/**
 * Egresos (fase 209, DI-14): owner, admin y gestión operan gastos y pagos.
 * Espeja EXPENSES_ROLES del API y gobierna la pestaña Caja → Egresos. Esto
 * solo oculta: el gate real es el API (admin_sede y recepción reciben 403).
 */
export const EGRESOS_ROLES: AdminRole[] = ['gestion', 'admin', 'owner'];

/**
 * Egresos: anular un gasto o un pago es solo owner y admin. Espeja
 * EXPENSES_VOID_ROLES del API; también gobierna la pestaña Rubros. Esto solo
 * oculta: el gate real es el API.
 */
export const EGRESOS_ANULAR_ROLES: AdminRole[] = ['admin', 'owner'];

/**
 * Egresos → Resultado por sede: solo owner y admin (D-17). Espeja
 * EXPENSES_RESULT_ROLES del API. Literal propio, no alias de
 * EGRESOS_ANULAR_ROLES. Esto solo oculta: el gate real es el API.
 */
export const EGRESOS_RESULTADO_ROLES: AdminRole[] = ['admin', 'owner'];

/**
 * Analíticas: Dueño + admin_sede (2026-09-09, feedback UAT). Mirrors the
 * /analiticas route allowedRoles y `ANALYTICS_ADMIN_ROLES` del API. El
 * admin_sede la ve, pero SIEMPRE acotada a SU sede — el server la fuerza
 * (`enforceBranchScope`) y la página oculta el selector "Todas" + las tabs
 * sin dimensión de sede (Programas, Referidos A/B).
 */
export const ANALITICAS_ROLES: AdminRole[] = ['admin', 'owner', 'admin_sede'];

/**
 * Partners (fase 179, D-20): comercios/marcas con código de referido propio.
 * Espeja MEMBER_LIFECYCLE_ROLES del API (owner/admin/gestion — mismo set que
 * referidos: gestión administra, coach/recepción no). La liquidación de
 * comisiones (179-13) tiene un gate MÁS ESTRICTO del lado del servidor
 * (FINANCE_VOID_ROLES) — este set solo cubre el CRUD/listado.
 */
export const PARTNERS_ROLES: AdminRole[] = ['gestion', 'admin', 'owner'];

/**
 * Oficina (fase 205, D-10): central de temas de gestión. Espeja OFFICE_ROLES del
 * API y es el mismo set que el Tablero (TABLERO_ROLES): solo owner/admin. También
 * define quién puede ser responsable de un tema o mencionado. El gate REAL es el API
 * (403); este set solo decide nav + `meta.allowedRoles` + opciones de personas.
 */
export const OFICINA_ROLES: AdminRole[] = ['admin', 'owner'];

/**
 * Revisan fotos de perfil (la cola, aprobar, rechazar y quitar, con su pelotita). Mirrors
 * PHOTO_REVIEW_ROLES de `shared/permissions.ts` (decisión de Franco, 2026-11-18): admin_sede
 * (el servidor lo acota a sus sedes), gestión, recepción, dueño y admin. `coach` y
 * `coach_actividad` ya no revisan. El gate REAL es el API: esto solo decide nav,
 * `meta.allowedRoles`, las pestañas y si se pide el conteo de la pelotita.
 */
export const PHOTO_REVIEW_ROLES: AdminRole[] = [
  'admin',
  'owner',
  'gestion',
  'recepcion',
  'admin_sede',
];

/**
 * Comunidad (fase 215, ajustes): pestaña Fotos para quienes revisan fotos y pestaña Regalos de
 * Aura para dueño, admin y admin_sede (los profes y la recepción no anulan regalos). Espeja los
 * roles de cada ruta del API.
 */
export const COMUNIDAD_FOTOS_ROLES: AdminRole[] = PHOTO_REVIEW_ROLES;
export const COMUNIDAD_REGALOS_ROLES: AdminRole[] = ['owner', 'admin', 'admin_sede'];
/**
 * Pestaña Encuentros (fase 219, D-19): la ven dueño, admin y admin_sede (este último ve los encuentros
 * de su país, lo recorta el API: fase 221 D-22, DP-12); solo dueño y admin crean, editan, suman fechas
 * y cancelan. Espeja los roles de `/api/admin/encuentros`. Coach y recepción no la ven.
 */
export const COMUNIDAD_ENCUENTROS_ROLES: AdminRole[] = ['owner', 'admin', 'admin_sede'];
export const COMUNIDAD_ENCUENTROS_WRITE_ROLES: AdminRole[] = ['owner', 'admin'];
/** "Comunidad" se muestra si el rol ve al menos una pestaña (profes: ninguna, no aparece). */
export const COMUNIDAD_ROLES: AdminRole[] = ALL_STAFF_ROLES.filter(
  (role) =>
    COMUNIDAD_FOTOS_ROLES.includes(role) ||
    COMUNIDAD_REGALOS_ROLES.includes(role) ||
    COMUNIDAD_ENCUENTROS_ROLES.includes(role)
);

/**
 * Televisores de sucursal (fase 164): Dueño + coach + cuenta tv (incidente
 * 2026-09: la tele quedaba logueada con la cuenta de un coach y un cambio de
 * sedes la dejaba en 403 silencioso — la cuenta `tv` es dedicada, ve TODAS las
 * sedes y solo entra a esta sección). Mirrors TV_CONTROL_ROLES of the API
 * (`shared/permissions.ts`), que es el gate REAL de `/api/admin/tv` — este set
 * solo decide qué se ve (nav + `meta.allowedRoles`). Un rol fuera del set que
 * navegue por URL directa es rebotado por el guard, y aun si llegara, el API
 * le responde 403.
 */
export const TV_CONTROL_ROLES: AdminRole[] = ['coach', 'admin', 'owner', 'tv', 'coach_actividad'];

/**
 * "Planis" (2026-09): vista previa de la plani de la semana (esta y la que
 * viene, aprobada o no) tal cual la muestra el TV. Para el staff de piso que
 * hoy revisaba el PDF del Drive: coach + Dueño. La cuenta `tv` queda afuera
 * (es un televisor, no navega el drawer); el API igual la deja pasar porque
 * el gate real es TV_CONTROL_ROLES.
 */
export const PLANIS_ROLES: AdminRole[] = ['coach', 'admin', 'owner', 'coach_actividad'];

/**
 * "Anatomía" (fase 200 D6): qué músculos trabaja cada ruta, para el staff de piso.
 * Fase 200 R1: = PLANIS_ROLES; espejo de ANATOMIA_STAFF_ROLES del API (el gate real es el API,
 * el nav y la ruta solo ordenan la navegación).
 */
export const ANATOMIA_ROLES: AdminRole[] = ['coach', 'admin', 'owner', 'coach_actividad'];

/**
 * Ejercicios con cuerpo 3D (reemplazo de los videos), pantalla técnica del piloto (revisión
 * automática y rendimiento): la ve solo el dueño. No tiene API: dibuja en el navegador con datos
 * que viajan en el propio admin.
 */
export const EJERCICIOS_3D_ROLES: AdminRole[] = ['owner'];

/**
 * Revisión de los ejercicios 3D (pasa / no pasa): roles que PUEDEN ser revisores. Dentro de
 * estos, el filtro por persona es `canReviewExercises3d` (un coach común no entra, solo los
 * planificadores). El gate real es el API.
 */
export const EJERCICIOS_3D_REVISION_ROLES: AdminRole[] = ['coach', 'admin', 'owner'];

/**
 * "Conquer" (fase 201 D-08): quién maneja el módulo — activa alumnos, ve el tablero y las fichas,
 * acepta recortes y pasos de nivel. Espejo de `CONQUER_MANAGER_ROLES` del API
 * (`modules/conquer/permissions.ts`); el gate real es el API (403), el nav y la ruta solo ordenan.
 * Abrir a coach = sumar 'coach' acá y en el API.
 */
export const CONQUER_MANAGER_ROLES: AdminRole[] = ['admin', 'owner'];

/**
 * "Mi jornada" (check-in/check-out de staff con el QR de la sede): jornada
 * laboral, el staff que trabaja en piso. Excluye `gestion` (decisión de
 * Franco 2026-09-07: no ve Check-in en absoluto) y `tv` (la cuenta dedicada
 * del televisor no marca jornada, D-01 espejado de TV_CONTROL_ROLES).
 * Espeja STAFF_ATTENDANCE_ROLES de la API.
 */
export const JORNADA_ROLES: AdminRole[] = [
  'coach',
  'recepcion',
  'admin',
  'owner',
  'coach_actividad',
];

/**
 * Registro de jornadas por sede/fechas (sección "Registro" de JornadaPage):
 * solo Dueño (admin + owner): es información de gestión del negocio. Espeja
 * STAFF_ATTENDANCE_REPORT_ROLES de la API.
 */
export const JORNADA_REPORT_ROLES: AdminRole[] = ['admin', 'owner'];

// ---------------------------------------------------------------------------
// Nav model
// ---------------------------------------------------------------------------

export interface NavItem {
  path: string;
  label: string;
  icon: string;
  /** Roles that see this item. Omitted for `trainingOnly` items (gated by canAccessTraining). */
  roles?: AdminRole[];
  /** Entrenamiento surface: visibility from canAccessTraining (owner or Fran), not roles (D-08). */
  trainingOnly?: boolean;
  /** Revisión de ejercicios 3D: visible para los revisores (canReviewExercises3d), no por roles. */
  exercises3dReview?: boolean;
  /** Belongs to the Templo layer — additionally gated by TEMPLO_ENABLED. */
  templo?: boolean;
  /** Routines surface (D-02) — additionally gated by TEMPLO_TRAINING_ROUTINES (per-installation). */
  routines?: boolean;
  /**
   * Badge slot ("pelotita" roja con un conteo). Cada clave mapea a un contador
   * del adminStore (ver `badgeCount` en AdminLayout.vue):
   * - 'pending': sesiones pendientes de aprobar (Sesiones).
   * - 'app-trials': SP nuevas desde la app pendientes de seguimiento.
   * - 'reportes': pelotita del ítem Reportes = SP nuevas desde la app pendientes de seguimiento +
   *   invitados sin ningún mensaje registrado (pestaña Invitaciones).
   * - 'landing-academy' | 'landing-labs' | 'landing-franquicias': leads del sitio
   *   público todavía en estado "new" (grupo Landing).
   * - 'conquer': pedidos de desbloqueo sin activar (fase 201 D-12) + correcciones con video sin
   *   responder (fase 202 D-26).
   * - 'oficina': menciones sin leer + temas donde soy responsable con novedades (fase 205 D-08).
   * - 'fotos': fotos de perfil pendientes de revisar + aprobadas con reportes (fase 214 D-45).
   */
  badge?: NavBadge;
}

export type NavBadge =
  | 'pending'
  | 'app-trials'
  | 'reportes'
  | 'landing-academy'
  | 'landing-labs'
  | 'landing-franquicias'
  | 'conquer'
  | 'oficina'
  | 'fotos';

export interface NavCategory {
  header: string;
  items: NavItem[];
  /** Category belongs to the Templo layer — gated by TEMPLO_ENABLED. */
  templo?: boolean;
}

/**
 * Categorías del drawer, en orden de arriba hacia abajo (revisión v5.4):
 * Gerencia / Entrenamiento / Gestión / Planes / Finanzas / Configuración / Landing
 * (Gerencia, fase 206, D-28: categoría propia al tope).
 * Los paths reflejan las rutas del router. Un header solo se muestra si ≥1 de sus
 * ítems es visible para el usuario (isNavCategoryVisible — Pitfall 4: sin headers vacíos).
 */
export const NAV_MODEL: NavCategory[] = [
  {
    // Gerencia (fase 206, D-01/D-28): categoría propia al tope del menú, NO dentro de
    // Reportes ni de Gestión. Genérica (sin `templo`): la ve cualquier gimnasio.
    header: 'Gerencia',
    items: [
      { path: '/tablero', label: 'Tablero', icon: 'dashboard', roles: TABLERO_ROLES },
      // Oficina (fase 205 D-15): vive en Gerencia, después de Tablero. La categoría se muestra
      // con que UN ítem sea visible, así que `gestion` (que no ve Tablero) la ve igual. La
      // pelotita cuenta menciones sin leer y temas donde el usuario es responsable con actividad
      // nueva. Es genérica (no `templo`).
      { path: '/oficina', label: 'Oficina', icon: 'forum', roles: OFICINA_ROLES, badge: 'oficina' },
      {
        // Comunidad (fase 215, ajustes): Fotos de perfil y Regalos de Aura en una página con
        // pestañas (como Caja con Egresos). Cada pestaña mantiene sus roles; la pelotita cuenta
        // las fotos pendientes y reportadas (fase 214 D-45). Genérica (no `templo`).
        path: '/comunidad',
        label: 'Comunidad',
        icon: 'groups',
        roles: COMUNIDAD_ROLES,
        badge: 'fotos',
      },
    ],
  },
  {
    // Entrenamiento (revisión v5.4): la capa de entrenamiento del Templo, arriba de todo.
    // Toda la categoría es Templo (`templo: true`) → un white-label sin Templo no la ve.
    // Sesiones/Programador/Ejercicios/Árbol son trainingOnly (canAccessTraining).
    // Anatomía (fase 200 R1) NO es trainingOnly: se ve por roles (ANATOMIA_ROLES), así el
    // staff de piso (coach, coach_actividad) la tiene aunque no administre el entrenamiento.
    header: 'Entrenamiento',
    templo: true,
    items: [
      {
        path: '/sessions',
        label: 'Sesiones',
        icon: 'fitness_center',
        trainingOnly: true,
        badge: 'pending',
      },
      { path: '/generate', label: 'Programador', icon: 'auto_awesome', trainingOnly: true },
      { path: '/exercises', label: 'Ejercicios', icon: 'sports_gymnastics', trainingOnly: true },
      { path: '/tree-map', label: 'Árbol', icon: 'hub', trainingOnly: true },
      { path: '/anatomia', label: 'Anatomía', icon: 'accessibility_new', roles: ANATOMIA_ROLES },
      {
        path: '/ejercicios-3d',
        label: 'Ejercicios 3D',
        icon: 'view_in_ar',
        exercises3dReview: true,
      },
      {
        // Conquer (fase 201 D-08, D-12): owner/admin; la pelotita cuenta los pedidos de desbloqueo
        // y las correcciones con video sin responder (fase 202 D-26).
        path: '/conquer',
        label: 'Conquer',
        icon: 'military_tech',
        roles: CONQUER_MANAGER_ROLES,
        templo: true,
        badge: 'conquer',
      },
    ],
  },
  {
    // Gestión (revisión v5.4): Alumnos/Horarios universales; Feedback/Campañas quedan
    // Templo-only vía `templo: true` a nivel ítem.
    header: 'Gestión',
    items: [
      { path: '/alumnos', label: 'Alumnos', icon: 'people', roles: ALL_STAFF_ROLES },
      { path: '/horarios', label: 'Horarios', icon: 'calendar_month', roles: ALL_STAFF_ROLES },
      {
        // TV (fase 164, unificado tras el retiro del kiosco anónimo RFC 8628):
        // antes eran dos ítems ("Control TV" + "Televisores"); ahora la
        // pantalla del TV es la ruta autenticada '/pantalla-tv' (se abre
        // desde un botón dentro de TvControlPage.vue, no desde el nav — un
        // televisor de pared no navega el drawer del admin). Mismo set de
        // roles (dueño + coach, D-01) y `templo: true`: la estética
        // (mármol, logo, frases) es del Templo, un white-label no la hereda.
        path: '/tv/control',
        label: 'TV',
        icon: 'settings_remote',
        roles: TV_CONTROL_ROLES,
        templo: true,
      },
      {
        // Planis (2026-09): la plani de la semana que viene, antes de
        // aprobarse, vista como en el TV — reemplaza el PDF que se subía al
        // Drive. Va pegado a TV porque es la misma superficie (misma pantalla,
        // mismo roster). `templo: true` por el mismo motivo que TV.
        path: '/planis',
        label: 'Planis',
        icon: 'preview',
        roles: PLANIS_ROLES,
        templo: true,
      },
      {
        // "Mi jornada": check-in/check-out del staff con el QR físico de la
        // sede (mismo QR que escanean los socios). Va debajo de TV (pedido de
        // Franco 2026-09-07) — NO es `templo` (el
        // mecanismo es genérico, cualquier white-label lo hereda).
        path: '/check-in',
        label: 'Check-in',
        icon: 'qr_code_scanner',
        roles: JORNADA_ROLES,
      },
      {
        // Feedback: la voz del alumno (puntuaciones de clases/profes + sugerencias)
        // en una página con tabs. Reemplaza a los ex ítems Profes (/puntuaciones)
        // y Propuestas (/propuestas). Dueño-only por decisión 2026-07-16; qué tab
        // ve cada rol lo decide FeedbackPage y el gate real es el API.
        path: '/feedback',
        label: 'Feedback',
        icon: 'forum',
        roles: DUENO_ROLES,
        templo: true,
      },
      {
        path: '/campanias',
        label: 'Campañas',
        icon: 'campaign',
        roles: DUENO_ROLES,
        templo: true,
      },
    ],
  },
  {
    // Planes: planes de pago + Rutinas de entrenamiento (mudada acá desde Entrenamiento,
    // revisión v5.4). Rutinas sigue Dueño-only (149 D-15) AND gated como superficie de
    // rutinas (D-02) vía `routines: true` → TEMPLO_TRAINING_ROUTINES. Router/API la cierran.
    header: 'Planes',
    items: [
      { path: '/planes', label: 'Planes', icon: 'card_membership', roles: PLANES_READ_ROLES },
      { path: '/programas', label: 'Rutinas', icon: 'school', roles: DUENO_ROLES, routines: true },
    ],
  },
  {
    // Finanzas. Orden: Caja, Cobros, Reportes, Analíticas (revisión v5.4; Egresos es una
    // pestaña de Caja desde 2026-11-13). Deudas es la
    // herramienta operativa del profe (coach-only + Templo): owner/admin/gestion ven la
    // morosidad DENTRO de Reportes; el coach NO tiene acceso a Reportes, así que ve
    // "Deudas" por fuera. El nav solo HIDE — el gate real sigue en el API/route guard (D-04).
    header: 'Finanzas',
    items: [
      { path: '/caja', label: 'Caja', icon: 'point_of_sale', roles: CAJA_SALDOS_ROLES },
      { path: '/cobros', label: 'Cobros', icon: 'payments', roles: PAGOS_ROLES },
      { path: '/deudas', label: 'Deudas', icon: 'request_quote', roles: ['coach'], templo: true },
      {
        path: '/reportes',
        label: 'Reportes',
        icon: 'summarize',
        roles: REPORTES_ROLES,
        badge: 'reportes',
      },
      { path: '/analiticas', label: 'Analíticas', icon: 'analytics', roles: ANALITICAS_ROLES },
    ],
  },
  {
    header: 'Configuración',
    items: [
      { path: '/usuarios', label: 'Usuarios', icon: 'manage_accounts', roles: ['owner'] },
      {
        path: '/configuracion/precios',
        label: 'Reglas de precio',
        icon: 'sell',
        // Fase 194 (D-10c): gestión/admin entran por la tarjeta de Invitaciones.
        roles: ['gestion', 'admin', 'owner'],
      },
      {
        // Fase 222 (D-13, DP-11): textos de los grupos de la lista de la clase.
        path: '/configuracion/accionables',
        label: 'Accionables del profe',
        icon: 'checklist',
        roles: DUENO_ROLES,
      },
      {
        path: '/comunicaciones',
        label: 'Comunicaciones',
        icon: 'campaign',
        roles: DUENO_ROLES,
      },
      {
        // Partners (fase 179): comercios/marcas con código de referido propio.
        // Nació en "Planes" (D-20) y se movió acá el 2026-09-06: es un alta
        // esporádica de configuración, no una pantalla del día a día.
        path: '/partners',
        label: 'Partners',
        icon: 'handshake',
        roles: PARTNERS_ROLES,
      },
    ],
  },
  {
    // Landing (revisión v5.4): gestión del sitio público, solo Templo. "App Waitlist"
    // se retiró del admin el 2026-09-06 (el formulario público sigue guardando en
    // app_waitlist). Las secciones que reciben consultas llevan pelotita de "nuevos".
    header: 'Landing',
    templo: true,
    items: [
      { path: '/blog', label: 'Blog', icon: 'article', roles: ['owner'] },
      { path: '/gladius', label: 'Gladius', icon: 'fitness_center', roles: ['owner'] },
      {
        path: '/academy',
        label: 'Academy',
        icon: 'school',
        roles: ['owner'],
        badge: 'landing-academy',
      },
      {
        path: '/labs-inquiries',
        label: 'Labs',
        icon: 'business',
        roles: ['owner'],
        badge: 'landing-labs',
      },
      {
        path: '/franquicias',
        label: 'Franquicias',
        icon: 'store',
        roles: ['owner'],
        badge: 'landing-franquicias',
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Visibility helpers (pure)
// ---------------------------------------------------------------------------

/**
 * Whether a nav item is visible for the given user. `trainingOnly` items defer
 * to canAccessTraining (owner or Fran); everything else checks `roles`. Templo
 * items additionally require TEMPLO_ENABLED. The `templo` category flag is
 * threaded in via `isNavCategoryVisible`, so item-level Templo gating is only
 * needed for items whose parent category carries `templo`.
 */
export function isNavItemVisible(item: NavItem, user: AdminUser | null): boolean {
  if (item.templo && !TEMPLO_ENABLED) return false;
  if (item.routines && !TEMPLO_TRAINING_ROUTINES) return false;
  if (item.trainingOnly) {
    return canAccessTraining(user);
  }
  if (item.exercises3dReview) {
    return canReviewExercises3d(user);
  }
  if (!user || !item.roles) return false;
  return item.roles.includes(user.role);
}

/**
 * Whether a category header should render. Templo categories require TEMPLO_ENABLED.
 * A header shows only if ≥1 of its items is visible for the user (Pitfall 4: no
 * empty headers — the empleado sees "Finanzas" only because Pagos is visible).
 */
export function isNavCategoryVisible(cat: NavCategory, user: AdminUser | null): boolean {
  if (cat.templo && !TEMPLO_ENABLED) return false;
  return cat.items.some((item) => isNavItemVisible(item, user));
}
