import type { RouteRecordRaw } from 'vue-router'
import { parseAgoraDeepLink } from 'src/utils/agora-deep-link'
import {
  AGORA_ENCUENTROS_ROUTE_NAME,
  AGORA_OLIMPO_ROUTE_NAME,
  AGORA_ROUTE_NAME,
} from 'src/utils/nav-tabs'

// Fase 220 (D-16): rutas de Ágora. El path va SIN barra inicial: cuelga del layout `/` (mismo registro que
// `plan`). El test lo ata a `AGORA_PATH`. Sketch 048: la portada y, a un toque, el detalle del Olimpo y la lista
// de encuentros; todas cuelgan de `/agora`, así el botón Ágora de la barra queda marcado en las tres.
const routes: RouteRecordRaw[] = [
  {
    path: 'agora',
    name: AGORA_ROUTE_NAME,
    component: () => import('./pages/AgoraPage.vue'),
    meta: { requiresAuth: true },
    // Fase 221 D-20: el aviso del lunes llega como `/agora?semana=pasada&sedes=todas` y abre directo el detalle del
    // Olimpo (la portada ni se monta). Cualquier otra query se descarta ahí mismo.
    beforeEnter: (to) =>
      parseAgoraDeepLink(to.query)
        ? { name: AGORA_OLIMPO_ROUTE_NAME, query: to.query, replace: true }
        : true,
  },
  {
    path: 'agora/olimpo',
    name: AGORA_OLIMPO_ROUTE_NAME,
    component: () => import('./pages/AgoraOlimpoPage.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: 'agora/encuentros',
    name: AGORA_ENCUENTROS_ROUTE_NAME,
    component: () => import('./pages/AgoraEncuentrosPage.vue'),
    meta: { requiresAuth: true },
  },
]

export default routes
