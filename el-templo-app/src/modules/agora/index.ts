import type { Router } from 'vue-router'
import type { ModuleManifest } from '../types'
import { AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { AGORA_PATH, navTabIcon } from 'src/utils/nav-tabs'
import routes from './routes'

// Fase 220 (D-16): módulo provisorio. La fase 221 suma acá el Olimpo y los encuentros.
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
