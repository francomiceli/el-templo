import type { RouteRecordRaw } from 'vue-router';
import type { AdminRole } from 'src/types/admin';
import { useAuthStore } from 'stores/useAuthStore';
import { canAccessTraining } from 'src/utils/trainingAccess';
import {
  PLANES_READ_ROLES,
  PAGOS_ROLES,
  DUENO_ROLES,
  TV_CONTROL_ROLES,
  PLANIS_ROLES,
  ANATOMIA_ROLES,
  EJERCICIOS_3D_REVISION_ROLES,
  EJERCICIOS_3D_ROLES,
  CONQUER_MANAGER_ROLES,
  PARTNERS_ROLES,
  JORNADA_ROLES,
  ANALITICAS_ROLES,
  OFICINA_ROLES,
  TABLERO_ROLES,
  COMUNIDAD_ROLES,
} from 'src/config/templo-config';
import { COMUNIDAD_TABS } from 'src/constants/comunidad';

/**
 * Landing por rol al entrar en '/' (D-14). Orden CRÍTICO (Pitfall 2):
 * canAccessTraining devuelve true para CUALQUIER owner, por eso el coach
 * exclusivo (Fran) se resuelve ANTES del bloque dueño — así el owner NO cae
 * en /sessions sino en /tablero.
 *   1. tv                        → /tv/control (cuenta dedicada del televisor)
 *   2. coach + canAccessTraining → /sessions (los planificadores, no el owner)
 *   3. owner/admin               → /tablero  (dueño, fase 206)
 *   4. coach_actividad (profe de yoga, sin plata) → /horarios
 *   5. resto (coach no planificador/gestion/recepcion) → /cobros (empleado)
 */
export function landingForRole(): string {
  const authStore = useAuthStore();
  const user = authStore.user;
  if (user?.role === 'tv') {
    return '/tv/control';
  }
  if (user?.role === 'coach' && canAccessTraining(user)) {
    return '/sessions';
  }
  if (user && DUENO_ROLES.includes(user.role)) {
    return '/tablero';
  }
  // El admin_sede de sucursal aterriza en Caja: es la razón por la que entra
  // (saldos, movimientos y retiros de SU sede).
  if (user?.role === 'admin_sede') {
    return '/caja';
  }
  // 2026-10-06: el profe de actividad no cobra (no tiene /cobros): aterriza en Horarios.
  if (user?.role === 'coach_actividad') {
    return '/horarios';
  }
  return '/cobros';
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    component: () => import('pages/LoginPage.vue'),
    meta: { public: true },
  },
  {
    // Olvidé mi contraseña (código de 6 dígitos por mail, 2026-09-15).
    path: '/forgot-password',
    component: () => import('pages/ForgotPasswordPage.vue'),
    meta: { public: true },
  },
  {
    // Pantalla de sede, fullscreen y AUTENTICADA (reemplaza al kiosco anónimo
    // `/tv/` de RFC 8628, retirado). Top-level y NO child de AdminLayout a
    // propósito: un televisor de pared no necesita (ni debe mostrar) el
    // drawer/header del admin. Mismo set de roles que '/tv/control'
    // (TV_CONTROL_ROLES) — NO `public`: el guard de abajo exige login y, si
    // el TV todavía no tiene sesión, manda a /login preservando el destino
    // para volver acá después (ver `router/index.ts`).
    path: '/pantalla-tv',
    component: () => import('pages/TvScreenPage.vue'),
    meta: { allowedRoles: TV_CONTROL_ROLES },
  },
  {
    // Placa animada de inauguración de sede (Alberti 2024): fullscreen para el
    // navegador del TV, mismo patrón que '/pantalla-tv' (top-level, sin layout
    // del admin, mismos roles). Página autocontenida y estática — se puede
    // retirar cuando pase la inauguración.
    path: '/pantalla-inauguracion',
    component: () => import('pages/TvInauguracionPage.vue'),
    meta: { allowedRoles: TV_CONTROL_ROLES },
  },
  {
    path: '/',
    component: () => import('layouts/AdminLayout.vue'),
    children: [
      // Fallback estático pre-auth: el redirect de route-record se resuelve
      // durante el matching, ANTES de checkAuth (user aún null → landing
      // incorrecto, WR-01). Con un destino estático accesible a todo el staff
      // (/cobros) el guard toma el control y re-resuelve por rol vía
      // landingForRole() en el beforeEach post-checkAuth (index.ts).
      { path: '', redirect: '/cobros' },
      {
        path: 'sessions',
        component: () => import('pages/SessionsPage.vue'),
        meta: { allowedRoles: ['coach', 'owner'] as AdminRole[], trainingOnly: true },
      },
      {
        path: 'sessions/edit',
        component: () => import('pages/SessionEditPage.vue'),
        meta: { allowedRoles: ['coach', 'owner'] as AdminRole[], trainingOnly: true },
      },
      {
        path: 'sessions/:id',
        component: () => import('pages/SessionEditLegacyRedirect.vue'),
        meta: { allowedRoles: ['coach', 'owner'] as AdminRole[], trainingOnly: true },
      },
      {
        path: 'generate',
        component: () => import('pages/GeneratePage.vue'),
        meta: { allowedRoles: ['coach', 'owner'] as AdminRole[], trainingOnly: true },
      },
      {
        path: 'exercises',
        component: () => import('pages/ExercisesPage.vue'),
        meta: { allowedRoles: ['coach', 'owner'] as AdminRole[], trainingOnly: true },
      },
      {
        path: 'tree-map',
        component: () => import('pages/TreeMapPage.vue'),
        meta: { allowedRoles: ['coach', 'owner'] as AdminRole[], trainingOnly: true },
      },
      {
        path: 'alumnos',
        component: () => import('pages/AlumnosPage.vue'),
        meta: {
          allowedRoles: [
            'coach',
            'admin',
            'owner',
            'gestion',
            'recepcion',
            'admin_sede',
            'coach_actividad',
          ] as AdminRole[],
        },
      },
      {
        // Fotos de perfil (fase 214, D-46) y Regalos de Aura (fase 215) viven en la página
        // Comunidad (Gerencia), una pestaña cada una. Las rutas viejas redirigen a su pestaña por
        // si hay enlaces guardados. Van ANTES de `alumnos/:userId` para que "fotos" y "regalos" no
        // se tomen como un id.
        path: 'alumnos/fotos',
        redirect: { path: '/comunidad', query: { tab: COMUNIDAD_TABS.fotos } },
      },
      {
        path: 'alumnos/regalos',
        redirect: { path: '/comunidad', query: { tab: COMUNIDAD_TABS.regalos } },
      },
      {
        // Comunidad (fase 215, ajustes): hub de pestañas como Caja. `allowedRoles` es la unión de
        // las pestañas; cada pestaña mantiene sus roles adentro (Fotos: todo el staff, el servidor
        // acota admin_sede; Regalos: dueño, admin y admin_sede, los profes no anulan).
        path: 'comunidad',
        component: () => import('pages/ComunidadPage.vue'),
        meta: { allowedRoles: COMUNIDAD_ROLES },
      },
      {
        path: 'alumnos/:userId',
        component: () => import('pages/AlumnoDetailPage.vue'),
        meta: {
          allowedRoles: [
            'coach',
            'admin',
            'owner',
            'gestion',
            'recepcion',
            'admin_sede',
            'coach_actividad',
          ] as AdminRole[],
        },
      },
      {
        path: 'planes',
        component: () => import('pages/PlanesPage.vue'),
        // Widening D-10: todo el staff entra a Planes en modo lectura (ve qué
        // incluye + precios). La edición se oculta en PlanesPage (canEditPlans)
        // y la API bloquea los writes (Plan 01, PLANES_WRITE_ROLES).
        meta: { allowedRoles: PLANES_READ_ROLES },
      },
      {
        path: 'programas',
        component: () => import('pages/ProgramasPage.vue'),
        // Dueño-only (D-15): angostado de gestion/admin/owner a admin/owner para
        // cerrar el lado router de la puerta trasera de Programas. Consistente
        // con el nav (Plan 03) y la API (Plan 01, PROGRAMAS_ROLES). Un gestion
        // que navega a /programas por URL directa es rebotado por el guard.
        meta: { allowedRoles: DUENO_ROLES },
      },
      {
        // Partners (fase 179, D-20): CRUD de comercios/marcas con código de
        // referido propio. El nav solo oculta — el gate real es la API
        // (MEMBER_LIFECYCLE_ROLES en referral-partners/admin-routes.ts).
        path: 'partners',
        component: () => import('pages/PartnersPage.vue'),
        meta: { allowedRoles: PARTNERS_ROLES },
      },
      {
        // Fase 206: Tablero semanal de gerencia. El guard solo oculta: el gate real
        // es el API (CAJA_ROLES en weekly-board/routes.ts).
        path: 'tablero',
        component: () => import('pages/TableroPage.vue'),
        meta: { allowedRoles: TABLERO_ROLES },
      },
      {
        path: 'caja',
        component: () => import('pages/CajaPage.vue'),
        // 2026-09-07: gestión (Fer/Mica) opera la caja a diario — valida,
        // registra retiros, concilia. La API ya lo permitía (FINANCE_VOID_ROLES);
        // el ABM de cuentas/categorías sigue admin/owner (se oculta en la UI).
        meta: {
          allowedRoles: ['gestion', 'admin', 'owner', 'admin_sede'] as AdminRole[],
        },
      },
      {
        path: 'cobros',
        component: () => import('pages/CobrosPage.vue'),
        // Phase 140 (CARGA-04): opens the coach PoS load surface (ruta /cobros,
        // ex /pagos, ex /cargar). El coach (PoS profe, fase 148) entra junto con
        // gestion/admin/owner. Widening D-14: recepcion incluida vía PAGOS_ROLES
        // (espeja FINANCE_LOAD_ROLES de la API). Sincronizado con el nav (Plan 03).
        meta: { allowedRoles: PAGOS_ROLES },
      },
      // Egresos vive dentro de Caja desde 2026-11-13 (pestaña Caja → Egresos). Los
      // links viejos /egresos?tab=X&nuevo=1 siguen andando: la pestaña de Egresos
      // pasa a ?sub= y ?tab= queda en "egresos". El gate real es el API
      // (EXPENSES_ROLES); Caja oculta la pestaña a admin_sede.
      {
        path: 'egresos',
        redirect: (to) => {
          const query: Record<string, string> = { tab: 'egresos' };
          if (typeof to.query.tab === 'string') query.sub = to.query.tab;
          if (typeof to.query.nuevo === 'string') query.nuevo = to.query.nuevo;
          return { path: '/caja', query };
        },
      },
      // Phase 151 (COBRO-01): /pagos renombrado a /cobros. Redirect para que los
      // enlaces viejos (bookmarks, landing pre-151) sigan resolviendo.
      { path: 'pagos', redirect: '/cobros' },
      {
        path: 'horarios',
        component: () => import('pages/HorariosPage.vue'),
        meta: {
          allowedRoles: [
            'coach',
            'admin',
            'owner',
            'gestion',
            'recepcion',
            'admin_sede',
            'coach_actividad',
          ] as AdminRole[],
        },
      },
      {
        path: 'deudas',
        component: () => import('pages/DeudasPage.vue'),
        meta: {
          allowedRoles: ['coach', 'gestion', 'admin', 'owner', 'admin_sede'] as AdminRole[],
        },
      },
      {
        // "Mi jornada" — check-in/check-out del staff con el QR de sede.
        // Roles = JORNADA_ROLES (todo el staff de piso, sin `tv`).
        path: 'check-in',
        component: () => import('pages/CheckInPage.vue'),
        meta: { allowedRoles: JORNADA_ROLES },
      },
      {
        // Fase 164 — control del TV desde el celular del profe (D-13). El
        // kiosco anónimo (RFC 8628, código de vinculación) se retiró: la
        // pantalla del TV ahora es la ruta top-level '/pantalla-tv' (ver
        // abajo, fuera de AdminLayout). Este panel es la única sección de
        // nav que queda bajo /tv — el path se mantiene por compatibilidad de
        // bookmarks/nav existentes.
        path: 'tv/control',
        component: () => import('pages/TvControlPage.vue'),
        meta: { allowedRoles: TV_CONTROL_ROLES },
      },
      {
        // Planis (2026-09): vista previa de la plani semanal tal como la
        // muestra el TV, aprobada o no. Embebe '/pantalla-tv?preview=1' en un
        // iframe (misma sesión, mismo render). Roles = PLANIS_ROLES ⊂
        // TV_CONTROL_ROLES, así el iframe pasa el guard de la pantalla.
        path: 'planis',
        component: () => import('pages/PlanisPage.vue'),
        meta: { allowedRoles: PLANIS_ROLES },
      },
      {
        // Anatomía (fase 200 D6/R1): músculos por zona y por ruta para el staff de piso.
        // Mismo set que Planis; el gate real es GET /api/admin/anatomy (ANATOMIA_STAFF_ROLES).
        path: 'anatomia',
        component: () => import('pages/AnatomiaPage.vue'),
        meta: { allowedRoles: ANATOMIA_ROLES },
      },
      {
        // Revisión de ejercicios con cuerpo 3D (pasa / no pasa, de a uno): dueño, admin y profes
        // planificadores. El gate real es /api/admin/exercises-3d/reviews.
        path: 'ejercicios-3d',
        component: () => import('pages/Ejercicios3dRevisionPage.vue'),
        meta: { allowedRoles: EJERCICIOS_3D_REVISION_ROLES, exercises3dReview: true },
      },
      {
        // Pantalla técnica del piloto (revisión automática y rendimiento): solo el dueño. No
        // llama al API.
        path: 'ejercicios-3d/piloto',
        component: () => import('pages/Ejercicios3dPilotoPage.vue'),
        meta: { allowedRoles: EJERCICIOS_3D_ROLES },
      },
      {
        // Conquer (fase 201 D-08): tablero, pedidos y alta para owner/admin. Las tabs viajan en
        // ?tab=. El gate real es el API.
        path: 'conquer',
        name: 'conquer',
        component: () => import('pages/ConquerPage.vue'),
        meta: { allowedRoles: CONQUER_MANAGER_ROLES },
      },
      {
        // Ficha del alumno de Conquer (fase 201 §7.2): Progreso, Evolución y acciones del coach.
        path: 'conquer/alumno/:userId',
        name: 'conquer-alumno',
        component: () => import('pages/ConquerAlumnoPage.vue'),
        meta: { allowedRoles: CONQUER_MANAGER_ROLES },
      },
      {
        path: 'analiticas',
        component: () => import('pages/AnaliticasPage.vue'),
        // 2026-09-09: `admin_sede` entra (ANALITICAS_ROLES = ADMIN_ROLES +
        // admin_sede), acotado a su sede por el API + la página (branchScoped).
        meta: { allowedRoles: ANALITICAS_ROLES },
      },
      {
        path: 'reportes',
        component: () => import('pages/ReportesPage.vue'),
        // `admin_sede` entra por Sesiones de Prueba + Leads (los dos viven acá
        // como pestañas). El resto de las pestañas le llegan ya acotadas a su
        // sede por el API; la de Recategorización se le oculta (agregado
        // cross-sede que el API le deniega).
        meta: {
          allowedRoles: ['gestion', 'admin', 'owner', 'admin_sede'] as AdminRole[],
        },
      },
      {
        // Renovaciones (SPEC 2026-09-24; mudada a tab de Reportes el mismo
        // día): la pantalla ahora vive en '/reportes' (q-tab "renovaciones").
        // Redirect función (no objeto estático) para conservar `?from=&to=&
        // branch=` de links/favoritos viejos — sólo se pisa/agrega `tab`.
        path: 'renovaciones',
        redirect: (to) => ({ path: '/reportes', query: { ...to.query, tab: 'renovaciones' } }),
      },
      {
        path: 'campanias',
        component: () => import('pages/CampaniasPage.vue'),
        meta: { allowedRoles: ['admin', 'owner'] as AdminRole[] },
      },
      {
        path: 'blog',
        component: () => import('pages/BlogListPage.vue'),
        meta: { allowedRoles: ['owner'] as AdminRole[] },
      },
      {
        path: 'blog/new',
        component: () => import('pages/BlogEditorPage.vue'),
        meta: { allowedRoles: ['owner'] as AdminRole[] },
      },
      {
        path: 'blog/:id',
        component: () => import('pages/BlogEditorPage.vue'),
        meta: { allowedRoles: ['owner'] as AdminRole[] },
      },
      {
        path: 'gladius',
        component: () => import('pages/GladiusProductsPage.vue'),
        meta: { allowedRoles: ['owner'] as AdminRole[] },
      },
      {
        path: 'academy',
        component: () => import('pages/AcademyInquiriesPage.vue'),
        meta: { allowedRoles: ['owner'] as AdminRole[] },
      },
      {
        path: 'labs-inquiries',
        component: () => import('pages/LabsInquiriesPage.vue'),
        meta: { allowedRoles: ['owner'] as AdminRole[] },
      },
      {
        path: 'franquicias',
        component: () => import('pages/FranchiseListPage.vue'),
        meta: { allowedRoles: ['owner'] as AdminRole[] },
      },
      {
        path: 'franquicias/:id',
        component: () => import('pages/FranchiseDetailPage.vue'),
        meta: { allowedRoles: ['owner'] as AdminRole[] },
      },
      {
        path: 'usuarios',
        component: () => import('pages/UsuariosPage.vue'),
        meta: { allowedRoles: ['owner'] as AdminRole[] },
      },
      {
        path: 'configuracion/precios',
        component: () => import('pages/ConfiguracionPreciosPage.vue'),
        // Fase 194 (D-10c): gestión carga el tope de invitaciones acá; las reglas de
        // tarjeta/Precio Zero de la página se esconden a quien no es owner.
        meta: { allowedRoles: ['gestion', 'admin', 'owner'] as AdminRole[] },
      },
      {
        // Fase 222 (D-13): textos de los grupos de accionables del profe. Solo admin y dueño;
        // la autoridad es la API (403 al resto).
        path: 'configuracion/accionables',
        component: () => import('pages/AccionablesTextosPage.vue'),
        meta: { allowedRoles: ['admin', 'owner'] as AdminRole[] },
      },
      {
        // Comunicaciones (Fase 193, D-30/D-31): reemplaza a Notificaciones.
        // Push (este plan) + Avisos en la app / Tarjetas / Avisos en TV
        // (planes 11, 14, 16) como pestañas de la misma página.
        path: 'comunicaciones',
        component: () => import('pages/ComunicacionesPage.vue'),
        meta: { allowedRoles: ['admin', 'owner'] as AdminRole[] },
      },
      {
        // Oficina (fase 205): central de temas de gestión. `/oficina/:topicId` abre el
        // detalle de un tema (misma página, la lista queda a la izquierda).
        path: 'oficina',
        component: () => import('pages/OficinaPage.vue'),
        meta: { allowedRoles: OFICINA_ROLES },
      },
      {
        path: 'oficina/:topicId',
        component: () => import('pages/OficinaPage.vue'),
        meta: { allowedRoles: OFICINA_ROLES },
      },
      {
        // Feedback del alumno: Clases / Profes / Sugerencias en tabs.
        // Dueño-only (decisión 2026-07-16); qué tab ve cada rol se decide
        // en la página (el gate real sigue siendo el API por endpoint).
        path: 'feedback',
        component: () => import('pages/FeedbackPage.vue'),
        meta: { allowedRoles: ['admin', 'owner'] as AdminRole[] },
      },
      // Rutas viejas de puntuaciones/propuestas → tabs de Feedback.
      { path: 'puntuaciones', redirect: { path: '/feedback', query: { tab: 'profes' } } },
      { path: 'propuestas', redirect: { path: '/feedback', query: { tab: 'sugerencias' } } },
      // Ruta vieja de notificaciones → Comunicaciones (D-31). El guard
      // (`router/index.ts`) evalúa `to.meta` DESPUÉS de resolver el
      // redirect, así que el `allowedRoles` de destino ya rige — mismo
      // criterio, sin meta propio, que puntuaciones/propuestas arriba.
      { path: 'notificaciones', redirect: '/comunicaciones' },
    ],
  },
  {
    path: '/:catchAll(.*)*',
    component: () => import('pages/ErrorNotFound.vue'),
  },
];

export default routes;
