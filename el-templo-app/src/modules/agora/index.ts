import type { Router } from 'vue-router'
import type { ModuleManifest } from '../types'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { AGORA_PATH, navTabIcon } from 'src/utils/nav-tabs'
import routes from './routes'

// Fase 220 (D-16) creó el módulo; la fase 221 le suma los encuentros del país y el Olimpo de la semana.
export const manifest: ModuleManifest = {
  name: 'agora',
  label: AGORA_TAB_LABEL,
  icon: navTabIcon('agora'),
  basePath: AGORA_PATH,
  routes,
}

export function registerModule(router: Router): void {
  routes.forEach((route) => {
    router.addRoute('layout', route)
  })
}
