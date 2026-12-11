<template>
  <q-page class="hazanas-page">
    <div class="hazanas-wrap">
      <header class="hazanas-bar">
        <button
          type="button"
          class="hazanas-bar__back"
          aria-label="Volver"
          data-testid="hazanas-back"
          @click="leave"
        >
          ‹
        </button>
        <h1 class="hazanas-bar__title">{{ MIS_HAZANAS_TITLE }}</h1>
      </header>

      <p class="hazanas-intro">{{ MIS_HAZANAS_INTRO }}</p>

      <!-- Con dato (aunque se esté pidiendo de nuevo): las cuatro tarjetas. -->
      <HazanaCards
        v-if="phase === 'ready' && data"
        :data="data"
        :highlight="highlight"
        @share="onShare"
      />

      <!-- Sin dato todavía (o saliendo, si el alumno no tiene hazañas): cuatro esqueletos del alto final. -->
      <div
        v-else-if="phase === 'loading' || phase === 'hidden'"
        class="hazanas-skeletons"
        role="status"
        aria-label="Cargando tus hazañas"
      >
        <div v-for="n in 4" :key="n" class="hazanas-skeleton" data-testid="hazanas-skeleton"></div>
      </div>

      <!-- No llegó y no hay nada que mostrar: se puede reintentar sin salir. -->
      <div v-else class="hazanas-error" role="alert">
        <p class="hazanas-error__text">No pudimos cargar tus hazañas.</p>
        <button
          type="button"
          class="hazanas-error__cta"
          data-testid="hazanas-retry"
          @click="reload"
        >
          Reintentar
        </button>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { createLogger } from 'src/utils/logger'
import { useAchievementsStore } from 'src/stores/useAchievementsStore'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import HazanaCards from 'src/modules/share/components/HazanaCards.vue'
import { MEDAL_ORDER } from 'src/modules/share/achievement-types'
import type { MedalKey } from 'src/modules/share/achievement-types'
import {
  MIS_HAZANAS_INTRO,
  MIS_HAZANAS_TITLE,
  achievementPendingPiece,
} from 'src/modules/share/achievement-copy'

// Fase 226 (plan 11, D-14 y D-15): «Mis hazañas», el lugar propio de las cuatro monedas. Se llega
// tocando una moneda de la barra de Mi Templo (`?hazana=<moneda>` marca la que se tocó). Muestra qué
// es cada una, cuánto falta para la próxima y «Compartir» en las ganadas; los menores ven todo sin
// el botón (D-20, lo decide `canShare` de los datos).
//
// - Pide las hazañas SIEMPRE al montarse, aunque el store ya las tenga: al volver de compartir
//   llega el `shared` nuevo (el «+2» pasa a «Ya sumaste el +2»).
// - `?hazana=` llega de afuera: se compara contra `MEDAL_ORDER` y cualquier otro valor se ignora
//   (T-226-26). Se lleva esa tarjeta a la vista una sola vez; `scrollIntoView` no escribe estado.
// - Compartir va a la función de compartir de la 223 (`useSharePieceStore.open` y la ruta
//   `compartir`) con un `ref` que sale de los datos del servidor, que además lo revalida (T-226-01).

const log = createLogger('mis-hazanas')
const route = useRoute()
const router = useRouter()
const store = useAchievementsStore()
const pieceStore = useSharePieceStore()
const { data, loading, lastLoadOk } = storeToRefs(store)

/** Pasó `onBeforeUnmount`: nada que llegue tarde navega ni escribe. */
let disposed = false
let scrolled = false

type Phase = 'loading' | 'ready' | 'error' | 'hidden'

const phase = computed<Phase>(() => {
  if (data.value !== null) return 'ready'
  if (loading.value || lastLoadOk.value === null) return 'loading'
  if (lastLoadOk.value === false) return 'error'
  // El servidor dijo que este alumno no tiene hazañas: no se queda en una pantalla vacía.
  return 'hidden'
})

/** La moneda que pidió la URL; null si falta o no es una de las cuatro. */
const highlight = computed<MedalKey | null>(() => {
  const raw = route.query.hazana
  const value = Array.isArray(raw) ? raw[0] : raw
  return MEDAL_ORDER.find((key) => key === value) ?? null
})

// ── Salida ───────────────────────────────────────────────────────────────────

function leave(): void {
  // vue-router deja en `history.state.back` la ruta anterior: sin ella no hay a dónde volver.
  const state: unknown = window.history.state
  const hasHistory =
    typeof state === 'object' &&
    state !== null &&
    'back' in state &&
    typeof (state as { back: unknown }).back === 'string'
  if (hasHistory) router.back()
  else void router.replace('/mi-templo')
}

// ── Carga ────────────────────────────────────────────────────────────────────

async function load(): Promise<void> {
  const result = await store.load()
  if (disposed) return
  if (result === 'ineligible') leave()
  else if (result === 'error') log.warn('No se pudieron cargar las hazañas')
}

function reload(): void {
  void load()
}

// ── La tarjeta de la URL, una sola vez ───────────────────────────────────────

watch(
  [data, highlight],
  async ([value, key]) => {
    if (scrolled || value === null || key === null) return
    scrolled = true
    await nextTick()
    if (disposed) return
    document
      .getElementById(`hazana-${key}`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  },
  { immediate: true },
)

// ── Compartir ────────────────────────────────────────────────────────────────

function onShare(ref: number): void {
  if (data.value === null) return
  const piece = achievementPendingPiece(ref, data.value)
  if (piece === null) {
    log.warn('La hazaña no se puede compartir', { ref })
    return
  }
  pieceStore.open(piece)
  void router.push({ name: 'compartir' })
}

onMounted(() => {
  void load()
})

onBeforeUnmount(() => {
  disposed = true
})
</script>

<style scoped lang="scss">
$ink: #3d3732;
$terracotta: #96593a;

.hazanas-page {
  background-color: #f2ede5;
}

.hazanas-wrap {
  max-width: 600px;
  margin: 0 auto;
  padding: 6px 14px 32px;
}

.hazanas-bar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 6px 2px 10px;

  &__back {
    border: 0;
    background: transparent;
    padding: 0 6px;
    font:
      400 26px/1 'Geologica',
      sans-serif;
    color: $ink;
    cursor: pointer;
  }

  &__title {
    margin: 0;
    font:
      700 20px 'Montserrat',
      sans-serif;
    color: $ink;
  }
}

.hazanas-intro {
  margin: 0;
  padding: 0 4px 12px;
  font:
    400 13px/1.45 'Geologica',
    sans-serif;
  color: #5f584d;
}

// El alto de cada esqueleto es el de una tarjeta: no hay saltos cuando llegan los datos.
.hazanas-skeletons {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hazanas-skeleton {
  min-height: 208px;
  border-radius: 18px;
  border: 1px solid #e5dbcd;
  background: #ebe3d6;
  opacity: 0.6;
}

.hazanas-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 32px 16px;
  border-radius: 18px;
  border: 1px solid #e5dbcd;
  background: #fbf8f3;

  &__text {
    margin: 0;
    font:
      500 14px/1.4 'Geologica',
      sans-serif;
    color: $ink;
    text-align: center;
  }

  &__cta {
    height: 40px;
    padding: 0 20px;
    border: 0;
    border-radius: 20px;
    background: $terracotta;
    color: #fff;
    font:
      700 13.5px 'Montserrat',
      sans-serif;
    cursor: pointer;
  }
}
</style>
