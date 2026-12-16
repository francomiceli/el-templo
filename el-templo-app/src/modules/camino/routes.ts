import type { RouteRecordRaw } from 'vue-router'

/**
 * Tu camino (fase 228): rutas del reproductor.
 *
 * `camino-dev` (`/dev/camino/1` a `/dev/camino/7`) es SOLO desarrollo: recorre las 47 pantallas con datos
 * del contenido, sin API, sin eventos y sin almacenamiento. Vite reemplaza `import.meta.env.DEV` por
 * `false` en el build de producción: ni la ruta ni la página existen. Sin layout (pantalla completa),
 * como las demos de las fases 223 y 226. Parámetros opcionales de la URL para las capturas:
 * `?s=N&r=none|bien|mal&f=fa1|fa2|final` (los `#p=N&r=…&f=…` de los sketches).
 *
 * `camino-splash` (`/bienvenida`) y `camino-ping-pong` (`/tu-camino/:step`) son las del alumno (228-17): piden
 * sesión, son de nivel raíz sin layout y comparten la misma página. Si su chunk no carga, `Router.onError`
 * (router/index.ts) lleva al alumno a Mi Templo; la página sale a Mi Templo ante cualquier otra falla.
 */
export const caminoRoutes: RouteRecordRaw[] = [
  ...(import.meta.env.DEV
    ? [
        {
          path: '/dev/camino/:step(\\d)',
          name: 'camino-dev',
          component: () => import('./pages/CaminoPlayerPage.vue'),
          meta: { caminoPlayerMode: 'dev' },
        },
      ]
    : []),
  {
    path: '/bienvenida',
    name: 'camino-splash',
    component: () => import('./pages/CaminoPlayerPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/tu-camino/:step(\\d)',
    name: 'camino-ping-pong',
    component: () => import('./pages/CaminoPlayerPage.vue'),
    props: true,
    meta: { requiresAuth: true },
  },
]

export default caminoRoutes
