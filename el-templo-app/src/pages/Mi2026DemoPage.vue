<!-- Fase 225 (plan 11): entrada de DESARROLLO al resumen del año con alumnos de mentira. La ruta
     `mi-2026-demo` solo existe con `import.meta.env.DEV` (ver router/routes.ts): en el build de
     producción ni la ruta ni esta página existen. Sin sesión y sin servidor: el pedido del resumen y
     del contexto se contesta acá con datos de mentira.

     Se lee de la URL (ej. /mi-2026-demo?caso=medio&codigo=normal&vista=tarjetas&tarjeta=2):
       caso    medio | antiguo | justo | una-cifra | tres-cifras | franja | una-sede | bienvenida
       codigo  normal (FRAN-7K2Q, también 1) | largo (ALEJANDRA-7K2Q) | sin (también 0)
       vista   tarjetas (la imagen que sale del compositor) | app (la pantalla real /mi-2026)
               | aviso (la presentación del aviso de apertura)
       tarjeta n de la tarjeta a 1080x1920 sin escalar (solo en `tarjetas`; sin esto, todas en fila)
       paso    paso de la pantalla (solo en `app`): 0 presentación, 1..n tarjetas, n+1 cierre
       hechas  tarjetas (n) con el Aura ya cobrada, separadas por coma (solo en `app`) -->
<template>
  <div class="yd" :class="{ 'yd--bare': vista === 'aviso' }" data-testid="mi-2026-demo">
    <template v-if="vista === 'tarjetas'">
      <p v-if="error" class="yd__err" role="alert">{{ error }}</p>
      <p v-else-if="cards.length === 0" class="yd__err" role="status">Armando las tarjetas…</p>
      <div v-else class="yd__row" :class="{ 'yd__row--single': single !== null }">
        <img
          v-for="item in shown"
          :key="item.n"
          class="yd__card"
          :class="{ 'yd__card--single': single !== null }"
          :src="item.url"
          :data-card="item.n"
          alt=""
        />
      </div>
    </template>
    <!-- Marco de teléfono: Chrome no baja de ~500 px de ancho de ventana, así que la pantalla real se
         mide dentro de un marco de 390x844. El `transform` hace que su `position: fixed` se ubique
         respecto del marco y no de la ventana. -->
    <div v-else-if="vista === 'app'" class="yd__phone">
      <Mi2026Page />
    </div>
    <SharePieceSplash v-else />
  </div>
</template>

<script setup lang="ts">
import { AxiosError } from 'axios'
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from 'src/boot/axios'
import { useAvisosStore } from 'src/stores/useAvisosStore'
import { composeYearCard } from 'src/modules/share/compose-year-card'
import {
  demoInvite,
  demoShareContext,
  demoSplashPiece,
  demoSummary,
  isDemoCaseId,
} from 'src/modules/share/demo-year'
import type { DemoCaseId, DemoCodeMode } from 'src/modules/share/demo-year'
import SharePieceSplash from 'src/modules/share/components/SharePieceSplash.vue'
import { welcomeCardSpec, yearCardSpecs } from 'src/modules/share/year-copy'
import type { YearCardSpec } from 'src/modules/share/year-types'
import Mi2026Page from 'src/pages/Mi2026Page.vue'

type Vista = 'tarjetas' | 'app' | 'aviso'

interface ShownCard {
  n: number
  url: string
  dataUrl: string
}

const route = useRoute()
const avisosStore = useAvisosStore()

function queryText(name: string): string | null {
  const raw = route.query[name]
  const first = Array.isArray(raw) ? raw[0] : raw
  return typeof first === 'string' ? first : null
}

const casoText = queryText('caso')
const caso: DemoCaseId = isDemoCaseId(casoText) ? casoText : 'medio'

const codigoText = queryText('codigo')
const codigo: DemoCodeMode =
  codigoText === 'largo' ? 'largo' : codigoText === 'sin' || codigoText === '0' ? 'sin' : 'normal'

const vistaText = queryText('vista')
const vista: Vista = vistaText === 'app' || vistaText === 'aviso' ? vistaText : 'tarjetas'

const tarjetaText = queryText('tarjeta')
const single: number | null =
  tarjetaText !== null && Number.isInteger(Number(tarjetaText)) ? Number(tarjetaText) : null

const done: number[] = (queryText('hechas') ?? '')
  .split(',')
  .map((value) => Number(value))
  .filter((value) => Number.isInteger(value) && value > 0)

// ── Servidor de mentira (vistas `app` y `aviso`) ─────────────────────────────

const originalAdapter = api.defaults.adapter

function respond(config: InternalAxiosRequestConfig, data: unknown): AxiosResponse {
  return { data, status: 200, statusText: 'OK', headers: {}, config }
}

/** Cualquier pedido que no sea del resumen falla como un 404, igual que un servidor sin la ruta. */
const demoAdapter: AxiosAdapter = (config) => {
  const url = config.url ?? ''
  const method = (config.method ?? 'get').toLowerCase()
  if (method === 'get' && url.endsWith('/members/share/year')) {
    return Promise.resolve(respond(config, demoSummary(caso)))
  }
  if (method === 'get' && url.endsWith('/members/share/context')) {
    const params: unknown = config.params
    const ref =
      typeof params === 'object' && params !== null && 'ref' in params
        ? Number((params as { ref: unknown }).ref)
        : 0
    return Promise.resolve(respond(config, demoShareContext(codigo, ref % 10, done)))
  }
  if (method === 'post' && url.endsWith('/members/share/events')) {
    return Promise.resolve(respond(config, { auraAwarded: 0 }))
  }
  const response = { ...respond(config, {}), status: 404, statusText: 'Not Found' }
  return Promise.reject(
    new AxiosError('Demo: pedido sin respuesta', 'ERR_BAD_REQUEST', config, undefined, response),
  )
}

if (vista !== 'tarjetas') api.defaults.adapter = demoAdapter

// ── Tarjetas compuestas (vista `tarjetas`) ───────────────────────────────────

const cards = ref<ShownCard[]>([])
const error = ref<string | null>(null)
const shown = computed(() =>
  single === null ? cards.value : cards.value.filter((item) => item.n === single),
)

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'))
    reader.readAsDataURL(blob)
  })
}

function specsOf(): YearCardSpec[] {
  const summary = demoSummary(caso)
  if (!summary.eligible) return []
  return summary.entry === 'welcome'
    ? [welcomeCardSpec(summary.tenure)]
    : yearCardSpecs(summary.cards)
}

async function composeAll(): Promise<void> {
  try {
    const invite = demoInvite(codigo)
    const list: ShownCard[] = []
    for (const spec of specsOf()) {
      const blob = await composeYearCard(spec, invite)
      list.push({ n: spec.n, url: URL.createObjectURL(blob), dataUrl: await toDataUrl(blob) })
    }
    cards.value = list
    Object.assign(window, { __yearCards: list.map(({ n, dataUrl }) => ({ n, dataUrl })) })
  } catch (err: unknown) {
    error.value = err instanceof Error ? err.message : 'No se pudo armar la tarjeta'
  }
}

onMounted(() => {
  if (vista === 'tarjetas') void composeAll()
  if (vista === 'aviso') avisosStore.prompt = { kind: 'share_piece', piece: demoSplashPiece() }
})

onBeforeUnmount(() => {
  api.defaults.adapter = originalAdapter
  cards.value.forEach((item) => URL.revokeObjectURL(item.url))
  if (vista === 'aviso') avisosStore.clearPrompt()
})
</script>

<style scoped lang="scss">
.yd {
  position: fixed;
  inset: 0;
  z-index: 9000;
  overflow: auto;
  background: #14100d;

  // El aviso es un diálogo de Quasar (z-index 6000): el fondo de la demo no puede taparlo.
  &--bare {
    position: static;
    z-index: auto;
    overflow: visible;
    background: none;
  }

  &__phone {
    position: absolute;
    top: 0;
    left: 0;
    width: 390px;
    height: 844px;
    overflow: hidden;
    transform: translateZ(0);
  }

  &__err {
    margin: 24px;
    color: #f1b9a6;
    font-size: 28px;
  }

  &__row {
    display: flex;
    align-items: flex-start;
    gap: 24px;
    padding: 24px;

    // Una sola tarjeta: sin márgenes, a 1080x1920 reales, para sacarle una captura exacta.
    &--single {
      display: block;
      padding: 0;
    }
  }

  &__card {
    display: block;
    height: 960px;
    width: auto;

    &--single {
      width: 1080px;
      height: 1920px;
    }
  }
}
</style>
