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

/**
 * El método (228-27): `metodo-capitulo` lee un capítulo sin preguntas ni «Saltear» y sin escribir nada. Cuelga
 * del layout de la app (encabezado y barra de abajo), así que NO va con las de arriba: se registra aparte, bajo
 * el prefijo de la Guía para que la pestaña Oráculo quede marcada (`nav-tabs.ts`). Un capítulo fuera de 1 a 7
 * lo resuelve la página: vuelve a la portada de El método. 228-28 suma las listas de rutas y de formatos.
 */
export const metodoRoutes: RouteRecordRaw[] = [
  // Las dos listas (228-28): van antes del capítulo para que se lea claro que son rutas propias (`:step(\\d)` no las
  // captura: solo acepta un dígito).
  {
    path: 'training/guia/metodo/rutas',
    name: 'metodo-rutas',
    component: () => import('./pages/MetodoRutasPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: 'training/guia/metodo/formatos',
    name: 'metodo-formatos',
    component: () => import('./pages/MetodoFormatosPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: 'training/guia/metodo/:step(\\d)',
    name: 'metodo-capitulo',
    component: () => import('./pages/CaminoPlayerPage.vue'),
    meta: { requiresAuth: true },
  },
]

export default caminoRoutes
