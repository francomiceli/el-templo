import type { RouteRecordRaw } from 'vue-router'
import { AGORA_ROUTE_NAME } from 'src/utils/nav-tabs'

// Fase 220 (D-16): ruta provisoria de Ágora. El path va SIN barra inicial: cuelga del layout `/`
// (mismo registro que `plan`). El test lo ata a `AGORA_PATH`.
const routes: RouteRecordRaw[] = [
  {
    path: 'agora',
    name: AGORA_ROUTE_NAME,
    component: () => import('./pages/AgoraPage.vue'),
    meta: { requiresAuth: true },
  },
]

export default routes
