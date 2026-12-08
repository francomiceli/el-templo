<template>
  <section class="olimpo-panel" aria-labelledby="agora-olimpo">
    <!-- Sketch 051: el título "Olimpo" ya no se ve. Queda uno solo para el lector de pantalla, que nombra la sección. -->
    <h2 id="agora-olimpo" ref="titleRef" tabindex="-1" class="olimpo-panel__sr">
      {{ AGORA_COPY.olimpoTitle }}
    </h2>

    <OlimpoGate v-if="gateView" :view="gateView" @go="onGate" />

    <template v-else>
      <template v-if="table && selection">
        <div class="olimpo-panel__controls">
          <OlimpoAxes
            v-if="axes && table.measure"
            :axes="axes"
            :selected-measure="table.measure"
            :selected-kind="table.period"
            @select-measure="onMeasure"
            @select-kind="onKind"
          />
          <OlimpoTables
            v-else
            :tables="tables"
            :selected="selection.table"
            :panel-id="PANEL_ID"
            @select="onTable"
          />
        </div>
        <div
          :id="PANEL_ID"
          :role="axes ? 'region' : 'tabpanel'"
          class="olimpo-panel__body"
          :aria-label="axes ? table.name : undefined"
          :aria-labelledby="axes ? undefined : `olimpo-tab-${table.key}`"
        >
          <OlimpoRuleTip
            :blurb="table.blurb"
            :rule="table.rule"
            :period-kind="table.period"
            :table-name="tables.length === 1 ? table.name : null"
            :close-key="comboKey"
            :when-label="when.label"
            :when-closes="when.closes"
          />
          <OlimpoClosed v-if="closedView" ref="closedRef" :view="closedView" />
          <p v-if="closedView && podium" class="olimpo-panel__now">{{ nowText }}</p>
          <div v-if="podium" class="olimpo-panel__podium">
            <OlimpoPodium :podium="podium" @open="onOpenBreakdown" />
          </div>
          <p v-if="notes.first" class="olimpo-panel__note">
            <OlimpoRichText :parts="notes.first" />
          </p>
          <p v-if="notes.room" class="olimpo-panel__note">
            <OlimpoRichText :parts="notes.room" />
          </p>
          <OlimpoBoard v-bind="boardProps" @retry="onRetry" @open="onOpenBreakdown" />
          <p v-if="showBreakdownHint" class="olimpo-panel__hint">
            {{ AGORA_COPY.breakdownHint }}
          </p>
        </div>
      </template>

      <template v-else>
        <div
          v-if="store.olimpoStatus !== 'error'"
          class="olimpo-panel__skeleton"
          aria-hidden="true"
        >
          <span class="olimpo-panel__ghost olimpo-panel__ghost--controls" />
          <span class="olimpo-panel__ghost olimpo-panel__ghost--caption" />
        </div>
        <OlimpoBoard v-bind="boardProps" @retry="onRetry" />
      </template>
    </template>

    <p v-if="announce" class="olimpo-panel__sr" role="status">{{ announce }}</p>

    <OlimpoBreakdownSheet
      v-model="breakdownOpen"
      :target="breakdownTarget"
      :subtitle="table?.name ?? ''"
      :status="breakdownStatus"
      :view="breakdownView"
      @retry="loadBreakdown"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { AGORA_COPY, AGORA_COVER_COPY, nowLabel } from 'src/constants/agora-copy'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { useUserStore } from 'src/stores/useUserStore'
import { shownPhotoUrl } from 'src/utils/bar-profile-photo'
import {
  boardAnnounceText,
  olimpoAxes,
  olimpoAxesTable,
  olimpoBoardState,
  olimpoBreakdownView,
  olimpoClosedKey,
  olimpoClosedView,
  olimpoComboKey,
  olimpoCutLine,
  olimpoEmptyView,
  olimpoGateRoute,
  olimpoGateView,
  olimpoMeView,
  olimpoNotes,
  olimpoPodium,
  olimpoRowViews,
  olimpoWhenView,
  showClosedPiece,
  showOwnRow,
  skeletonRowCount,
} from 'src/utils/olimpo-view'
import type { OlimpoBreakdownTarget, OlimpoGateAction } from 'src/utils/olimpo-view'
import type {
  OlimpoBreakdown,
  OlimpoMeasure,
  OlimpoPeriodKind,
  OlimpoSelection,
} from 'src/types/agora'
import OlimpoAxes from './OlimpoAxes.vue'
import OlimpoBoard from './OlimpoBoard.vue'
import OlimpoBreakdownSheet from './OlimpoBreakdownSheet.vue'
import type { OlimpoBreakdownStatus } from './OlimpoBreakdownSheet.vue'
import OlimpoClosed from './OlimpoClosed.vue'
import OlimpoGate from './OlimpoGate.vue'
import OlimpoPodium from './OlimpoPodium.vue'
import OlimpoRichText from './OlimpoRichText.vue'
import OlimpoRuleTip from './OlimpoRuleTip.vue'
import OlimpoTables from './OlimpoTables.vue'

// Fase 221 plan 18 (D-28, D-29) y sketch 051: el Olimpo dentro de Ágora. El servidor decide todo: quién puede verlo,
// qué tablas y sedes hay, qué períodos y fechas, los puestos y los empates. Esta pieza no decide nada: elige qué
// pedir (la parte que cambió; el store conserva las otras) y pasa lo que llega a quien lo dibuja. La sede vive en el
// botón de arriba (lo monta la página); acá van los dos selectores, el texto del tiempo, la pieza quieta, el podio y
// la lista. El tipo de período y de medida salen de la tabla elegida.
const PANEL_ID = 'agora-olimpo-panel'
/** Filas de esqueleto al entrar, antes de tener una lista anterior. */
const FIRST_LOAD_ROWS = 10

const props = withDefaults(
  defineProps<{
    /** Lo que deja elegido el aviso del lunes (plan 20). Sin esto, el servidor elige (Propuesta 23). */
    initial?: Partial<OlimpoSelection> | null
    /**
     * Sketch 051: se llegó por el aviso del lunes. La pieza quieta "Así terminó la semana pasada" va primero, con tu
     * puesto, y abajo la tabla en curso. Vale solo en la combinación del aviso: al cambiar de tabla o de sede ya no.
     */
    closedFirst?: boolean
  }>(),
  { initial: null, closedFirst: false },
)

const store = useAgoraStore()
const userStore = useUserStore()
const router = useRouter()

const titleRef = ref<HTMLElement | null>(null)
const closedRef = ref<InstanceType<typeof OlimpoClosed> | null>(null)
/** Cantidad de filas de la última lista que llegó bien: el esqueleto de un cambio tiene tantas. */
const lastRowCount = ref(FIRST_LOAD_ROWS)
/** El foco del aviso llegó antes que la pieza quieta: se lleva ahí cuando aparezca. */
let closedFocusPending = false

const meta = computed(() => store.olimpoMeta)
const tables = computed(() => meta.value?.tables ?? [])
const scopes = computed(() => meta.value?.scopes ?? [])
const selection = computed(() => store.selection)
const table = computed(() => tables.value.find((t) => t.key === selection.value?.table) ?? null)
const periods = computed(() =>
  table.value ? (store.olimpoPeriods[table.value.key] ?? null) : null,
)
const scope = computed(() => scopes.value.find((s) => s.key === selection.value?.scope) ?? null)
const scopeName = computed(() => scope.value?.name ?? AGORA_COVER_COPY.scopeFallback)
/** Los dos selectores, o `null` si las tablas no forman la grilla qué × cuándo (se usan las pestañas de siempre). */
const axes = computed(() => olimpoAxes(tables.value))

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

const boardData = computed(() => entry.value?.data ?? null)
/** Todas las filas de la lista, en el orden del servidor: el podio y la lista salen de acá. */
const allRows = computed(() => (boardData.value ? olimpoRowViews(boardData.value) : []))
const podium = computed(() =>
  boardData.value && boardState.value === 'board' ? olimpoPodium(boardData.value) : null,
)
/** La lista arranca donde termina el podio. */
const listRows = computed(() => (podium.value ? allRows.value.slice(podium.value.listFrom) : []))
const notes = computed(() =>
  boardData.value && podium.value
    ? olimpoNotes(boardData.value, podium.value, table.value?.measure)
    : { first: null, room: null },
)
const when = computed(() =>
  table.value
    ? olimpoWhenView(table.value.period, periods.value, boardState.value === 'empty')
    : { label: '', closes: null },
)
const nowText = computed(() => (table.value ? nowLabel(table.value.period) : ''))

// ── La pieza quieta ─────────────────────────────────────────────────────────

/** Llegó por el aviso y sigue mirando la combinación que el aviso pidió. */
const noticeActive = computed(() => {
  const sel = selection.value
  const initial = props.initial
  if (!props.closedFirst || !sel || !initial) return false
  return (
    sel.period === 'esta' &&
    (initial.table === undefined || initial.table === sel.table) &&
    (initial.scope === undefined || initial.scope === sel.scope)
  )
})
const closedEntry = computed(() =>
  selection.value ? store.boards[olimpoClosedKey(selection.value)] : undefined,
)
const closedData = computed(() =>
  closedEntry.value?.status === 'ok' ? closedEntry.value.data : null,
)
const closedView = computed(() => {
  const current = table.value
  const data = closedData.value
  if (!current || !data) return null
  const visible = showClosedPiece({
    closedFirst: noticeActive.value,
    currentRows: entry.value?.status === 'ok' ? (entry.value.data?.rows.length ?? null) : null,
    closedRows: data.rows.length,
  })
  if (!visible) return null
  return olimpoClosedView(current.period, periods.value, scopeName.value, data, noticeActive.value)
})

// La lista cerrada se pide solo cuando hace falta: llegó el aviso, o la de ahora vino vacía. Es un pedido aparte
// que no cambia la selección.
watch(
  [
    () =>
      selection.value?.period === 'esta' && (noticeActive.value || boardState.value === 'empty'),
    comboKey,
  ],
  ([wanted]) => {
    if (wanted) void store.loadClosedBoard()
  },
  { immediate: true },
)

watch(closedView, (view) => {
  if (!view || !closedFocusPending) return
  closedFocusPending = false
  void nextTick(() => closedRef.value?.focus())
})

const boardProps = computed(() => {
  const data = boardData.value
  const sel = selection.value
  const current = table.value
  const mePhotoUrl = shownPhotoUrl(userStore.profile?.photo ?? null)
  const meView = data && sel && current ? olimpoMeView(data.me, current.period, sel.period) : null
  return {
    state: boardState.value,
    rows: listRows.value,
    cutLine: data && podium.value ? olimpoCutLine(data) : null,
    me: meView,
    // Quien ya está en el podio o en la lista no repite su fila abajo.
    showMe: showOwnRow(meView, allRows.value),
    mePhoto: {
      url: mePhotoUrl,
      firstName: userStore.profile?.firstName ?? '',
      lastInitial: userStore.profile?.lastName?.trim().charAt(0) ?? null,
    },
    listLabel:
      current && scope.value
        ? boardAnnounceText({
            tableName: current.name,
            scopeName: scope.value.name,
            kind: current.period,
          })
        : '',
    empty: current ? olimpoEmptyView(current.period, scopeName.value) : null,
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
  const current = table.value
  if (!selection.value || !current || !scope.value) return ''
  if (boardState.value !== 'board' && boardState.value !== 'empty') return ''
  return boardAnnounceText({
    tableName: current.name,
    scopeName: scope.value.name,
    kind: current.period,
  })
})

// ── Desglose de una fila (2026-12-08) ───────────────────────────────────────

const breakdownOpen = ref(false)
/** Se conserva al cerrar: el encabezado de la hoja no queda vacío mientras baja. */
const breakdownTarget = ref<OlimpoBreakdownTarget | null>(null)
const breakdownStatus = ref<OlimpoBreakdownStatus>('loading')
const breakdownData = ref<OlimpoBreakdown | null>(null)
/** Número del último pedido de desglose: una respuesta vieja (otra fila, otra tabla) se descarta. */
let breakdownSeq = 0

const breakdownView = computed(() =>
  breakdownData.value ? olimpoBreakdownView(breakdownData.value) : null,
)
/** La frase que avisa que se puede tocar: solo con una lista a la vista y filas que traen su clave. */
const showBreakdownHint = computed(
  () => boardState.value === 'board' && allRows.value.some((row) => row.ref !== null),
)

async function loadBreakdown(): Promise<void> {
  const target = breakdownTarget.value
  const sel = selection.value
  if (!target || !sel) return
  const seq = ++breakdownSeq
  breakdownStatus.value = 'loading'
  breakdownData.value = null
  const result = await store.loadOlimpoBreakdown({ ...sel }, target.ref)
  if (seq !== breakdownSeq) return
  if (result.status === 'stale') {
    breakdownOpen.value = false
    return
  }
  if (result.status === 'ok') breakdownData.value = result.data
  breakdownStatus.value = result.status
}

function onOpenBreakdown(target: OlimpoBreakdownTarget): void {
  breakdownTarget.value = target
  breakdownOpen.value = true
  void loadBreakdown()
}

// La clave de una fila solo vale en la lista donde se la tocó: al cambiar de tabla o de sede la hoja se cierra y
// lo que estuviera en vuelo se descarta.
watch(comboKey, () => {
  breakdownSeq++
  breakdownOpen.value = false
})

// Sin flechas de período: se mira siempre el período en curso. Cada selector pide la tabla del cruce nuevo.
function onMeasure(measure: OlimpoMeasure): void {
  pickCross(measure, table.value?.period)
}

function onKind(kind: OlimpoPeriodKind): void {
  pickCross(table.value?.measure, kind)
}

function pickCross(measure: OlimpoMeasure | undefined, kind: OlimpoPeriodKind | undefined): void {
  if (!axes.value || !measure || !kind) return
  const target = olimpoAxesTable(axes.value, measure, kind)
  if (target) void store.loadOlimpo({ table: target.key, period: 'esta' })
}

function onTable(key: string): void {
  void store.loadOlimpo({ table: key, period: 'esta' })
}

function onRetry(): void {
  void store.loadOlimpo()
}

function onGate(action: OlimpoGateAction): void {
  void router.push(olimpoGateRoute(action))
}

/**
 * El plan 20 lleva el foco al título cuando se entra desde el aviso del lunes. Sketch 051: el foco va al título de la
 * pieza quieta; si todavía no llegó, se guarda y se lleva cuando aparece (mientras tanto queda en el título oculto
 * del panel). Sin desplazar: de bajar hasta acá se encarga la página.
 */
function focusTitle(): void {
  if (closedRef.value) {
    closedRef.value.focus()
    return
  }
  titleRef.value?.focus({ preventScroll: true })
  if (noticeActive.value) closedFocusPending = true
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

  @media (max-width: 389px) {
    padding: 0 14px;
  }

  &__controls {
    margin: 2px 0 0;
  }

  &__skeleton {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  // Esqueleto del primer pedido, sobre el terracota (sin animación).
  &__ghost {
    display: block;
    border-radius: 11px;
    background: rgba(246, 220, 192, 0.14);

    &--controls {
      height: 44px;
    }

    &--caption {
      height: 36px;
    }
  }

  // "ESTA SEMANA ———": el rótulo de la tabla en curso cuando arriba va la pieza quieta.
  &__now {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 18px 0 0;
    color: $pd-terra-text;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;

    &::after {
      content: '';
      flex: 1;
      height: 1px;
      background: linear-gradient(90deg, rgba(246, 220, 192, 0.6), rgba(246, 220, 192, 0.08));
    }
  }

  &__podium {
    margin: 18px 0 0;
  }

  // Frases sueltas (vas primero, hay lugar en el podio).
  &__note {
    margin: 12px 0 0;
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 14px;
    line-height: 1.45;
    text-align: center;
  }

  // "Tocá a alguien para ver de dónde sale su Aura": chica, debajo de la lista.
  &__hint {
    margin: 10px 0 0;
    color: $pd-terra-text;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 13px;
    line-height: 1.4;
    text-align: center;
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
