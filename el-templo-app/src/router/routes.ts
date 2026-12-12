/// <reference types="vite/client" />
// El tsconfig de la app no trae los tipos de Vite: sin esta línea `import.meta.env` no tiene tipo.
import { RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  // Public routes (no layout)
  {
    path: '/login',
    name: 'login',
    component: () => import('pages/LoginPage.vue'),
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('pages/RegisterPage.vue'),
  },
  // Olvidé mi contraseña (código de 6 dígitos por mail). Pública, como login
  // y register: está en `publicRoutes` de src/router/guards.ts.
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: () => import('pages/ForgotPasswordPage.vue'),
  },
  // Landing del link de invitación (Fase 194, D-06). Sin layout de tabs; auth-agnóstica
  // (`authAgnosticRoutes` en src/router/guards.ts): el link llega con o sin sesión.
  {
    path: '/invitacion/:code',
    name: 'invitacion',
    component: () => import('pages/InvitacionLandingPage.vue'),
  },
  // Magic-link landing (Phase 180, D-03). Path EXACTO: los `.well-known`
  // (assetlinks + AASA) de la fase 119 ya lo cubren — cambiarlo rompe el
  // deep link nativo.
  {
    path: '/r/trial',
    name: 'magic-link',
    component: () => import('pages/MagicLinkPage.vue'),
  },
  // "Empezá acá" (SPEC "La Guía pasa a ser las historias", 2026-09-24): ya no
  // es una pantalla propia — las historias viven en la Guía (`/training/guia`,
  // tab del nav, dentro de MainLayout). Este path queda como REDIRECT para no
  // romper links viejos (notificaciones/avisos ya enviados, marcadores,
  // deep-links nativos): no se borra la ruta, apunta al nuevo destino.
  {
    path: '/empeza-aca',
    redirect: '/training/guia',
  },

  // Protected routes (with MainLayout)
  {
    path: '/',
    name: 'layout',
    component: () => import('layouts/MainLayout.vue'),
    children: [
      {
        path: '',
        name: 'home',
        redirect: '/mi-templo',
      },
      {
        path: 'profile',
        name: 'profile',
        component: () => import('pages/ProfilePage.vue'),
      },
      {
        path: 'check-in',
        name: 'check-in',
        component: () => import('pages/CheckInPage.vue'),
      },
      {
        path: 'reservas',
        name: 'reservas',
        component: () => import('pages/ReservasPage.vue'),
      },
      {
        // Destino de bajas / prueba-no-convertida (D-13, Phase 180). Dentro
        // del layout protegido: se llega ya logueado por el canje del
        // magic-link.
        path: '/volver',
        name: 'volver',
        component: () => import('pages/VolverPage.vue'),
      },
      {
        // Destino común WhatsApp de ventas (Fase 193, D-03). Path EXACTO:
        // debe coincidir literal con CONTACT_SALES_ROUTE de
        // src/config/destinations.ts (resolveDestinationRoute lo produce).
        path: '/contacto-ventas',
        name: 'contacto-ventas',
        component: () => import('pages/ContactoVentasPage.vue'),
      },
      {
        path: 'change-password',
        name: 'change-password',
        component: () => import('pages/ChangePasswordPage.vue'),
      },
      // Bandeja de notificaciones (Fase 215, D-17/D-18): pantalla propia a la que lleva la campana.
      {
        path: 'notificaciones',
        name: 'notifications',
        component: () => import('pages/NotificationsPage.vue'),
      },
      // Fase 219: página del encuentro (cada fecha es un encuentro, D-29).
      {
        path: 'encuentros/:id',
        name: 'encuentro',
        component: () => import('pages/EncuentroPage.vue'),
      },
      // "Activar invitación" (Fase 194, D-06): dentro del layout autenticado; el guard de
      // onboarding NO la intercepta (`onboardingExemptRoutes` en guards.ts).
      {
        path: 'activar-invitacion',
        name: 'activar-invitacion',
        component: () => import('pages/ActivarInvitacionPage.vue'),
      },
      {
        path: 'mis-invitados',
        name: 'mis-invitados',
        component: () => import('pages/MisInvitadosPage.vue'),
      },
      // Fase 194: la pantalla "Mis referidos" pasó a "Mis invitados". La ruta vieja queda como
      // REDIRECT (no se borra): builds publicadas, pushes y avisos con destino `referidos` la usan.
      {
        path: 'mis-referidos',
        name: 'mis-referidos',
        redirect: { name: 'mis-invitados' },
      },
      // Fase 223: pantalla de compartir. Llega con una pieza cargada en useSharePieceStore.
      {
        path: 'compartir',
        name: 'compartir',
        component: () => import('pages/SharePage.vue'),
      },
      // Fase 225: «Mi 2026 en El Templo», el resumen del año. `?paso=1` entra directo a la primera
      // tarjeta (viene del aviso, que ya mostró la presentación). Mismo guard que `compartir`.
      {
        path: 'mi-2026',
        name: 'mi-2026',
        component: () => import('pages/Mi2026Page.vue'),
      },
      // Fase 226 (D-14, D-15): las cuatro hazañas en grande. Se llega tocando una moneda de la barra de Mi Templo.
      {
        path: 'mis-hazanas',
        name: 'mis-hazanas',
        component: () => import('pages/MisHazanasPage.vue'),
      },
      {
        path: 'proponer-mejora',
        name: 'proponer-mejora',
        component: () => import('pages/ProponerMejoraPage.vue'),
      },
      {
        path: 'desafio-barra',
        name: 'desafio-barra-explicacion',
        component: () => import('src/modules/bar-challenge/pages/Explicacion.vue'),
      },
      {
        path: 'desafio-barra/timer',
        name: 'desafio-barra-timer',
        component: () => import('src/modules/bar-challenge/pages/Timer.vue'),
      },
      {
        path: 'desafio-barra/resultado',
        name: 'desafio-barra-resultado',
        component: () => import('src/modules/bar-challenge/pages/Resultado.vue'),
      },
    ],
  },

  // Fase 225 (plan 11): el resumen del año con alumnos de MENTIRA, SOLO desarrollo. Sin layout y sin
  // sesión (`router/index.ts` la deja pasar también solo en desarrollo). Vite reemplaza
  // `import.meta.env.DEV` por `false` en el build de producción: ni la ruta ni la página existen.
  ...(import.meta.env.DEV
    ? [
        {
          path: '/mi-2026-demo',
          name: 'mi-2026-demo',
          component: () => import('pages/Mi2026DemoPage.vue'),
        },
      ]
    : []),

  // Fase 225.1 (plan 09): la pantalla de prueba de las piezas, con datos de MENTIRA y SOLO desarrollo.
  // Sin layout y sin sesión, igual que la de arriba. Vite reemplaza `import.meta.env.DEV` por `false`
  // en el build de producción: ni la ruta ni la página existen.
  ...(import.meta.env.DEV
    ? [
        {
          path: '/compartir-demo',
          name: 'compartir-demo',
          component: () => import('pages/ShareDemoPage.vue'),
        },
      ]
    : []),

  // Fase 226 (plan 16): la pantalla de prueba de las hazañas (barra, «Mis hazañas» y aviso), con datos
  // de MENTIRA y SOLO desarrollo. Sin layout y sin sesión, igual que las de arriba. Vite reemplaza
  // `import.meta.env.DEV` por `false` en el build de producción: ni la ruta ni la página existen.
  ...(import.meta.env.DEV
    ? [
        {
          path: '/hazanas-demo',
          name: 'hazanas-demo',
          component: () => import('pages/HazanasDemoPage.vue'),
        },
      ]
    : []),

  // Fase 227 (plan 19): la pantalla de prueba de la tanda de avisos y de la tarjeta de Ágora, con datos de
  // MENTIRA y SOLO desarrollo. Sin layout y sin sesión, igual que las de arriba.
  ...(import.meta.env.DEV
    ? [
        {
          path: '/resumen-demo',
          name: 'resumen-demo',
          component: () => import('pages/ResumenDemoPage.vue'),
        },
      ]
    : []),

  // Catch-all
  {
    path: '/:catchAll(.*)*',
    component: () => import('pages/ErrorNotFound.vue'),
  },
]

export default routes
