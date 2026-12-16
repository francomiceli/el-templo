import type { Router } from 'vue-router'
import type { ModuleManifest } from '../types'
import routes from './routes'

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
}

export default manifest
