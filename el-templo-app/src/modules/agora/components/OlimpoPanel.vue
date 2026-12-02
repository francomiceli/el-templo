<template>
  <section class="olimpo-panel" aria-labelledby="agora-olimpo">
    <h2 id="agora-olimpo" ref="titleRef" tabindex="-1" class="olimpo-panel__title">
      {{ AGORA_COPY.olimpoTitle }}
    </h2>

    <OlimpoGate v-if="gateView" :view="gateView" @go="onGate" />

    <template v-else>
      <template v-if="table && selection">
        <OlimpoPeriodBar
          :kind="table.period"
          :periods="periods"
          :selected="selection.period"
          @select="onPeriod"
        />
        <div class="olimpo-panel__tables">
          <OlimpoTables
            :tables="tables"
            :selected="selection.table"
            :panel-id="PANEL_ID"
            @select="onTable"
          />
        </div>
        <div
          :id="PANEL_ID"
          role="tabpanel"
          class="olimpo-panel__body"
          :aria-labelledby="`olimpo-tab-${table.key}`"
        >
          <OlimpoScopes :scopes="scopes" :selected="selection.scope" @select="onScope" />
          <OlimpoRuleTip
            :blurb="table.blurb"
            :rule="table.rule"
            :period-kind="table.period"
            :table-name="tables.length === 1 ? table.name : null"
            :close-key="comboKey"
          />
          <div class="olimpo-panel__board">
            <OlimpoBoard v-bind="boardProps" @retry="onRetry" @see-last-week="onSeeLast" />
          </div>
        </div>
      </template>

      <template v-else>
        <div v-if="store.olimpoStatus !== 'error'" class="olimpo-panel__skeleton">
          <q-skeleton type="rect" height="44px" animation="none" />
          <q-skeleton type="rect" height="52px" animation="none" />
          <q-skeleton type="rect" height="36px" animation="none" />
        </div>
        <div class="olimpo-panel__board">
          <OlimpoBoard v-bind="boardProps" @retry="onRetry" @see-last-week="onSeeLast" />
        </div>
      </template>
    </template>

    <p v-if="announce" class="olimpo-panel__sr" role="status">{{ announce }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { useUserStore } from 'src/stores/useUserStore'
import { shownPhotoUrl } from 'src/utils/bar-profile-photo'
import {
  boardAnnounceText,
  olimpoBoardState,
  olimpoComboKey,
  olimpoCutLine,
  olimpoEmptyView,
  olimpoGateRoute,
  olimpoGateView,
  olimpoMeView,
  olimpoRowViews,
  skeletonRowCount,
} from 'src/utils/olimpo-view'
import type { OlimpoGateAction } from 'src/utils/olimpo-view'
import type { OlimpoPeriodKey, OlimpoSelection } from 'src/types/agora'
import OlimpoBoard from './OlimpoBoard.vue'
import OlimpoGate from './OlimpoGate.vue'
import OlimpoPeriodBar from './OlimpoPeriodBar.vue'
import OlimpoRuleTip from './OlimpoRuleTip.vue'
import OlimpoScopes from './OlimpoScopes.vue'
import OlimpoTables from './OlimpoTables.vue'

// Fase 221 plan 18 (D-28, D-29): el Olimpo dentro de Ágora. El servidor decide todo: quién puede verlo, qué
// tablas y sedes hay, qué períodos y fechas, los puestos y los empates. Esta pieza no decide nada: solo
// elige qué pedir (la parte que cambió; el store conserva las otras dos) y pasa lo que llega a los
// controles. El tipo de período sale de la tabla elegida y solo se le pasa a quien lo necesita.
const PANEL_ID = 'agora-olimpo-panel'
/** Filas de esqueleto al entrar, antes de tener una lista anterior. */
const FIRST_LOAD_ROWS = 10
/** Antes de tener tabla elegida no hay nada que decir en la lista vacía. */
const NO_EMPTY_VIEW = { title: null, body: '', link: false, linkText: null }

const props = withDefaults(
  defineProps<{
    /** Lo que deja elegido el aviso del lunes (plan 20). Sin esto, el servidor elige (Propuesta 23). */
    initial?: Partial<OlimpoSelection> | null
  }>(),
  { initial: null },
)

const store = useAgoraStore()
const userStore = useUserStore()
const router = useRouter()

const titleRef = ref<HTMLElement | null>(null)
/** Cantidad de filas de la última lista que llegó bien: el esqueleto de un cambio tiene tantas. */
const lastRowCount = ref(FIRST_LOAD_ROWS)

const meta = computed(() => store.olimpoMeta)
const tables = computed(() => meta.value?.tables ?? [])
const scopes = computed(() => meta.value?.scopes ?? [])
const selection = computed(() => store.selection)
const table = computed(() => tables.value.find((t) => t.key === selection.value?.table) ?? null)
const periods = computed(() =>
  table.value ? (store.olimpoPeriods[table.value.key] ?? null) : null,
)
const scope = computed(() => scopes.value.find((s) => s.key === selection.value?.scope) ?? null)

/** El cartel lo decide el servidor (`access`), no el perfil de la persona. */
const gateView = computed(() => {
  const current = meta.value
  if (!current || current.access.canSee) return null
  return olimpoGateView(current.access.reason)
})

const comboKey = computed(() => (selection.value ? olimpoComboKey(selection.value) : ''))
const entry = computed(() => (selection.value ? store.boards[comboKey.value] : undefined))
const boardState = computed(() => {
  // Sin lista de la primera carga: cargando, o error si falló la primera vez.
  if (meta.value === null) return store.olimpoStatus === 'error' ? 'error' : 'loading'
  return olimpoBoardState(entry.value)
})

const boardProps = computed(() => {
  const data = entry.value?.data ?? null
  const sel = selection.value
  const current = table.value
  const mePhotoUrl = shownPhotoUrl(userStore.profile?.photo ?? null)
  return {
    state: boardState.value,
    rows: data ? olimpoRowViews(data) : [],
    cutLine: data ? olimpoCutLine(data) : null,
    me: data && sel && current ? olimpoMeView(data.me, current.period, sel.period) : null,
    mePhoto: {
      url: mePhotoUrl,
      firstName: userStore.profile?.firstName ?? '',
      lastInitial: userStore.profile?.lastName?.trim().charAt(0) ?? null,
    },
    listLabel:
      current && sel && scope.value
        ? boardAnnounceText({
            tableName: current.name,
            scopeName: scope.value.name,
            kind: current.period,
            period: sel.period,
          })
        : '',
    empty: sel && current ? olimpoEmptyView(current.period, sel.period) : NO_EMPTY_VIEW,
    skeletonRows: skeletonRowCount(lastRowCount.value),
  }
})

watch(
  () => entry.value?.data?.rows.length,
  (count) => {
    if (typeof count === 'number' && count > 0) lastRowCount.value = count
  },
)

/** Anuncio para el lector de pantalla cuando llega la lista de la combinación elegida. */
const announce = computed(() => {
  const sel = selection.value
  const current = table.value
  if (!sel || !current || !scope.value) return ''
  if (boardState.value !== 'board' && boardState.value !== 'empty') return ''
  return boardAnnounceText({
    tableName: current.name,
    scopeName: scope.value.name,
    kind: current.period,
    period: sel.period,
  })
})

function onPeriod(period: OlimpoPeriodKey): void {
  void store.loadOlimpo({ period })
}

function onTable(key: string): void {
  void store.loadOlimpo({ table: key })
}

function onScope(key: string): void {
  void store.loadOlimpo({ scope: key })
}

function onSeeLast(): void {
  void store.loadOlimpo({ period: 'pasada' })
}

function onRetry(): void {
  void store.loadOlimpo()
}

function onGate(action: OlimpoGateAction): void {
  void router.push(olimpoGateRoute(action))
}

/**
 * El plan 20 lleva el foco al título cuando se entra desde el aviso del lunes. Sin desplazar: de bajar hasta acá
 * se encarga la página con `scrollIntoView`.
 */
function focusTitle(): void {
  titleRef.value?.focus({ preventScroll: true })
}

onMounted(() => {
  // El panel no reinicia el store: de eso se encarga la portada al entrar a Ágora (Propuesta 23), y así este
  // panel abre sin esperar con lo que la portada ya pidió (sketch 048). `initial` manda cuando hay un aviso.
  void store.loadOlimpo(props.initial ?? undefined)
})

defineExpose({ focusTitle })
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-panel {
  padding: 0 16px;

  &__title {
    margin: 0 0 8px;
    color: $pd-ink;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 22px;
    letter-spacing: -0.01em;
    line-height: 1.2;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }
  }

  &__tables {
    margin-top: 8px;
  }

  &__skeleton {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__board {
    margin-top: 4px;
  }

  // Solo para el lector de pantalla: el mismo bloque de reglas que `.novelty-dot__sr`.
  &__sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
}
</style>
