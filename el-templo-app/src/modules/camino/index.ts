import type { Router } from 'vue-router'
import type { ModuleManifest } from '../types'
import routes, { metodoRoutes } from './routes'

export const manifest: ModuleManifest = {
  name: 'camino',
  label: 'Tu camino',
  icon: 'route',
  basePath: '/tu-camino',
  routes,
}

export function registerModule(router: Router): void {
  // Tu camino es de nivel raíz (NO va bajo 'layout'), como onboarding: se agrega directo.
  routes.forEach((route) => {
    router.addRoute(route)
  })
  // El método (228-27) sí cuelga del layout: encabezado y barra de abajo, como el resto de la Guía.
  metodoRoutes.forEach((route) => {
    router.addRoute('layout', route)
  })
}

export default manifest
