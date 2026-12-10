<template>
  <!-- Fase 225 (plan 10, D-13, D-25): entrada fija al resumen del año. Con presentación (10 sesiones o
       más) muestra «Mi 2026 en El Templo»; sin piso, la bienvenida. Para menores, no alumnos o si el
       pedido falla no pinta nada (el resumen es un extra: nunca rompe Mi Templo). -->
  <button
    v-if="view"
    class="m26-entry"
    :class="{ 'm26-entry--welcome': view.kind === 'welcome' }"
    type="button"
    data-testid="mi-2026-entry"
    @click="openYear"
  >
    <span class="m26-entry__spark" aria-hidden="true">✦</span>
    <span class="m26-entry__text">
      <span class="m26-entry__title">{{ view.title }}</span>
      <span class="m26-entry__line">{{ view.line }}</span>
    </span>
    <q-icon name="chevron_right" class="m26-entry__chevron" />
  </button>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { fetchYearSummary } from 'src/modules/share/year-api'
import { YEAR_SCREEN_COPY, yearCardSpecs } from 'src/modules/share/year-copy'

// La entrada decide sola si se muestra: `eligible` lo resuelve la API (menores y no alumnos quedan
// fuera). Los textos salen de `YEAR_SCREEN_COPY`.

const log = createLogger('mi-2026-entry')
const router = useRouter()

type EntryState =
  | { kind: 'hidden' }
  | { kind: 'presentation'; cardCount: number }
  | { kind: 'welcome' }

const state = ref<EntryState>({ kind: 'hidden' })
/** Si Mi Templo se cierra antes de que llegue la respuesta, no se escribe nada. */
let disposed = false

const view = computed(() => {
  const current = state.value
  if (current.kind === 'presentation') {
    return {
      kind: current.kind,
      title: YEAR_SCREEN_COPY.barTitle,
      line: YEAR_SCREEN_COPY.entry.line(current.cardCount),
    }
  }
  if (current.kind === 'welcome') {
    return {
      kind: current.kind,
      title: YEAR_SCREEN_COPY.welcome.entryTitle,
      line: YEAR_SCREEN_COPY.welcome.notice,
    }
  }
  return null
})

async function load(): Promise<void> {
  try {
    const summary = await fetchYearSummary()
    if (disposed) return
    if (!summary.eligible) {
      state.value = { kind: 'hidden' }
      return
    }
    if (summary.entry === 'welcome') {
      state.value = { kind: 'welcome' }
      return
    }
    const cardCount = yearCardSpecs(summary.cards).length
    state.value = cardCount > 0 ? { kind: 'presentation', cardCount } : { kind: 'hidden' }
  } catch (err: unknown) {
    if (disposed) return
    state.value = { kind: 'hidden' }
    log.warn('No se pudo cargar la entrada del resumen del año', {
      err: err instanceof Error ? err.message : String(err),
    })
  }
}

function openYear(): void {
  void router.push({ name: 'mi-2026' })
}

onMounted(() => {
  void load()
})

onBeforeUnmount(() => {
  disposed = true
})
</script>

<style scoped lang="scss">
// Paleta cálida de la 225 (crema, tinta y terracota; sin azul).
$cream: #f2ede5;
$ink: #3d3732;
$accent: #96593a;
$label: #4d463f;

.m26-entry {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 64px;
  padding: 14px 16px;
  border: 1px solid rgba($accent, 0.28);
  border-radius: 12px;
  background: $cream;
  color: $ink;
  cursor: pointer;
  text-align: left;
  font-family: 'Geologica', sans-serif;

  &--welcome {
    background: #fff;
  }

  &__spark {
    flex: none;
    font-size: 24px;
    line-height: 1;
    color: $accent;
  }

  &__text {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }

  &__title {
    font-family: 'Montserrat', sans-serif;
    font-size: 16px;
    font-weight: 800;
    line-height: 1.2;
  }

  &__line {
    margin-top: 2px;
    font-size: 13px;
    line-height: 1.35;
    color: $label;
  }

  &__chevron {
    flex: none;
    font-size: 22px;
    color: $accent;
  }
}
</style>
