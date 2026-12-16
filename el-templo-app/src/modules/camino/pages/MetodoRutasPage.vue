<template>
  <MetodoLista
    :kicker="METODO_COPY.rutasKicker"
    :title="METODO_COPY.rutasTitle"
    :lead="METODO_COPY.rutasLead"
    :view="loader.view.value"
    @back="volver"
    @retry="loader.load"
  />
</template>

<script setup lang="ts">
// Las rutas de El método: cada ruta con su línea de «qué trabaja» (fase 228, plan 28, F-03). Pide el catálogo al montar (leer acá no llama a la API de pasos ni escribe
// nada) y deja el dibujo y los estados (cargando, error con «Reintentar», vacío) a `MetodoLista`.
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { METODO_COPY } from '../camino-content'
import { createMetodoListaLoader } from '../metodo-lista-loader'
import { buildMetodoRutasView } from '../metodo-listas'
import { leaveMetodoLista } from '../metodo-nav'
import MetodoLista from '../components/MetodoLista.vue'

const log = createLogger('Camino.metodoRutas')
const router = useRouter()
const loader = createMetodoListaLoader(buildMetodoRutasView)

onMounted(() => {
  void loader.load()
})
onBeforeUnmount(loader.cleanup)

function volver(): void {
  leaveMetodoLista(router, log)
}
</script>
