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
 * Las rutas del splash y de los ping pongs NO están acá todavía (228-17).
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
]

export default caminoRoutes
