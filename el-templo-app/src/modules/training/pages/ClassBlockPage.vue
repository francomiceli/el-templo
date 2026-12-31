<template>
  <q-page class="class-block">
    <div v-if="isLoading" class="class-block__center flex flex-center">
      <TemploLoader size="lg" />
    </div>

    <!-- Otro día, sin sesión o un bloque que no es de la plani de hoy -->
    <div v-else-if="!block" class="class-block__center flex flex-center column">
      <q-icon name="event_busy" size="80px" class="class-block__empty-icon" aria-hidden="true" />
      <div class="class-block__empty-text text-h6 q-mt-md">
        Este bloque no es de la plani de hoy
      </div>
      <q-btn flat color="primary" label="Volver" class="q-mt-lg" @click="goBack" />
    </div>

    <!-- Los ejercicios del bloque, uno por historia: video, explicación y músculos -->
    <BlockProgressionView
      v-else
      day-name=""
      consult
      :playable-blocks="blocks"
      :active-block-index="0"
      :completed-blocks="NO_BLOCKS"
      :elapsed-seconds="0"
      :completed-exercises="NO_EXERCISES"
      :show-final-prompt="false"
      @back="goBack"
    />
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TemploLoader from 'src/components/TemploLoader.vue'
import { useUserStore } from 'src/stores/useUserStore'
import { createLogger } from 'src/utils/logger'
import { DEFAULT_BRANCH_TZ, todayInTz } from 'src/utils/tz'
import BlockProgressionView from '../components/BlockProgressionView.vue'
import { formatDayName, getDateState, getWeekDates } from '../composables/useDateNavigation'
import { useWeekData } from '../composables/useWeekData'
import { useWeekStore } from '../stores/weekStore'
import type { Block, BlockRole } from '../types/session'
import { resolveClassBlock } from '../utils/classMode'

// Reforma de Entrenar (2026-12): consulta de UN bloque de la plani de hoy durante la clase
// presencial. Se llega tocando una tarjeta de bloque en Semana cuando el alumno ya marcó
// asistencia. No es una sesión: no hay cuenta regresiva, cronómetro, progreso guardado ni cierre,
// y no suma Aura (ese día ya la sumó la asistencia). Por eso no usa `useSessionPlayer`.
const log = createLogger('ClassBlockPage')

const NO_BLOCKS: BlockRole[] = []
const NO_EXERCISES: Record<string, number[]> = {}

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const weekStore = useWeekStore()
const { sessions: weekSessions, completedDates, fetchWeekSessions } = useWeekData()

const dateParam = computed(() => String(route.params.date ?? ''))
const blockIdParam = computed(() => String(route.params.blockId ?? ''))

const today = computed(() => todayInTz(userStore.profile?.branchTimezone ?? DEFAULT_BRANCH_TZ))

const weekDay = computed(() => weekStore.weekDays.find((d) => d.date === dateParam.value))

const block = computed<Block | null>(() =>
  resolveClassBlock({
    date: dateParam.value,
    today: today.value,
    blocks: weekDay.value?.session?.blocks ?? null,
    blockId: blockIdParam.value,
  }),
)

// La vista de bloque recibe una lista: acá siempre es el único bloque que se consulta
const blocks = computed<Block[]>(() => (block.value ? [block.value] : []))

// Entrando desde Semana la semana ya está en el store. Solo se carga si se llega directo a la ruta.
const fetching = ref(false)
const isLoading = computed(() => fetching.value && !block.value)

async function loadWeekIfMissing(): Promise<void> {
  if (weekDay.value || dateParam.value !== today.value) return
  fetching.value = true
  try {
    const dates = getWeekDates(new Date(`${dateParam.value}T00:00:00`))
    await fetchWeekSessions(dates)
    weekStore.setWeekDays(
      dates.map((date) => ({
        date,
        dayName: formatDayName(date),
        dayOfWeek: new Date(`${date}T00:00:00`).getDay(),
        state: getDateState(date, completedDates.value),
        session: weekSessions.value.get(date) ?? null,
      })),
    )
  } catch (err: unknown) {
    log.error('Failed to load week data', {
      error: err instanceof Error ? err.message : String(err),
    })
  } finally {
    fetching.value = false
  }
}

function goBack(): void {
  void router.push({ name: 'training' })
}

onMounted(() => {
  void loadWeekIfMissing()
})
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/premium-card';

.class-block {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: $cream;
}

.class-block__center {
  flex: 1;
  padding: 24px;
}

.class-block__empty-text {
  color: $pd-ink;
  text-align: center;
}

.class-block__empty-icon {
  color: $pd-ink-2;
}
</style>
