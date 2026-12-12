<template>
  <!-- Fase 223 (D-09) y fase 227 (D-05, D-07): los avisos a pantalla completa. Salteables: «×», «Ahora no»
       o el botón atrás cierran la tanda ENTERA, y no vuelven porque quedaron presentados. -->
  <q-dialog v-model="show" maximized transition-show="fade" transition-hide="fade" @hide="onHide">
    <!-- Fase 225 (D-25): el aviso del resumen del año no es una imagen para compartir: muestra la
         presentación y lleva a la pantalla de las tarjetas. Va SOLO, nunca dentro de la tanda. -->
    <div v-if="isYear" class="splash splash--year" data-testid="share-splash-year">
      <YearIntroScreen
        variant="presentation"
        :steps="cardCount + 2"
        :current="0"
        :card-count="cardCount"
        @primary="onOpenYear"
      />
      <button
        class="splash__x"
        type="button"
        :aria-label="SHARE_COPY.close"
        data-testid="splash-year-dismiss"
        @click="onDismiss"
      >
        <q-icon name="close" size="24px" />
      </button>
    </div>

    <!-- Fase 227 (D-05): la tanda de avisos (hazañas, mes y semana) en un carrusel. -->
    <ShareSplashBatch
      v-else-if="items.length > 0"
      v-model:index="index"
      :items="items"
      :hint="hint"
      :animate="animate"
      data-testid="share-splash-batch"
      @share="onBatchShare"
      @dismiss="onDismiss"
    />
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { useAvisosStore } from 'src/stores/useAvisosStore'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import { useShareReliefStorage } from 'src/composables/useShareReliefStorage'
import { composePieceCard } from 'src/modules/share/compose-piece-card'
import { pieceCardOf } from 'src/modules/share/piece-copy'
import { buildPieceSpec } from 'src/modules/share/piece-spec'
import type { PieceRelief } from 'src/modules/share/piece-card-layout'
import { fetchShareContext } from 'src/modules/share/share-api'
import { sendPresented, withTimeout } from 'src/modules/share/present-piece'
import { SHARE_COPY } from 'src/modules/share/share-copy'
import ShareSplashBatch from 'src/modules/share/components/ShareSplashBatch.vue'
import YearIntroScreen from 'src/modules/share/components/YearIntroScreen.vue'
import { achievementPendingPiece } from 'src/modules/share/achievement-copy'
import { achievementNoticeOf } from 'src/modules/share/achievement-notice'
import type { AchievementNotice } from 'src/modules/share/achievement-notice'
import { useAchievementsStore } from 'src/stores/useAchievementsStore'
import { periodNoticeCopy, periodWindowOfRef } from 'src/modules/share/period-notice'
import { batchIdOf, returnStep } from 'src/modules/share/splash-batch'
import type { BatchItem } from 'src/modules/share/splash-batch-types'
import { fetchYearSummary } from 'src/modules/share/year-api'
import { yearCardSpecs } from 'src/modules/share/year-copy'
import type { PieceKey, SplashPiece } from 'src/modules/share/types'

// Fase 223 (plan 14, D-09, D-10) y fase 227 (plan 14, D-05, D-07): los avisos que el servidor ofrece al
// abrir la app. El servidor ya decidió cuáles tocan; acá solo se preparan y se muestran. Va montada
// en la misma cola de pop-ups de siempre y no reemplaza a ninguno.
//
// - Tanda (227): se preparan TODOS los avisos antes de mostrar nada (tope `PREPARE_TIMEOUT_MS` por
//   aviso). El que no se pudo preparar se omite en silencio (queda en el log y presentado); si no
//   queda ninguno, no se muestra nada. Nunca sale una tanda con un aviso en blanco.
// - `presented` se manda al MOSTRAR, uno por aviso (también por los omitidos), no al cerrar: por eso
//   «×», «Ahora no» y el botón atrás cierran la tanda entera y ningún aviso vuelve a saltar.
// - Al cerrar con «Ahora no» el pop-up queda marcado en el store: así el pop-up de dirección (que
//   espera a que «no haya salido ninguno») no se encadena con este en la misma apertura.
// - Fase 225: para `year` no se compone ninguna imagen (el `content` que manda la API es mínimo y
//   no se dibuja): se pide el resumen solo para contar las tarjetas y se muestra la presentación;
//   «Ver mi 2026» lleva a `/mi-2026?paso=1` y la «×» la descarta como «Ahora no». Va siempre sola.
// - Fase 226 (D-21): una hazaña no compone imagen en el aviso: se arma el aviso desde el store de
//   hazañas. Si la hazaña ya no está o el alumno no puede compartir, se omite como cualquier aviso.
// - Textos de semana y mes: salen SOLO de `periodNoticeCopy`, nunca de `title` ni `subtitle` del
//   servidor (son de respaldo para apps viejas).
// - Tamaños solo con CSS: nada de medir el layout desde JavaScript (riesgo de bucle en iOS).

const log = createLogger('share-splash')
const router = useRouter()
const route = useRoute()
const avisosStore = useAvisosStore()
const pieceStore = useSharePieceStore()
// Solo lee el último fondo que eligió el alumno en la pantalla Compartir; este aviso nunca lo guarda.
const reliefStorage = useShareReliefStorage()
const achievementsStore = useAchievementsStore()

/** Si preparar un aviso tarda más que esto, no se muestra en esta apertura. */
const PREPARE_TIMEOUT_MS = 8000

const show = ref(false)
/** Los avisos de la tanda, ya preparados y en el orden en que salen. */
const items = shallowRef<BatchItem[]>([])
const index = ref(0)
const hint = ref(false)
const animate = ref(true)
/** La pieza del servidor de cada aviso mostrado (misma posición que `items`): «Compartir» la abre. */
let shownPieces: SplashPiece[] = []
/** El aviso del resumen del año (solo cuando la tanda es ese único aviso). */
const active = shallowRef<SplashPiece | null>(null)
/** Tarjetas del resumen del año (solo para `year`: el renglón y las barras de la presentación). */
const cardCount = ref(0)

/**
 * El aviso que se fue a compartir (D-08): su posición en la tanda y su pieza. Mientras haya uno, el
 * diálogo está cerrado pero la tanda NO suelta sus imágenes ni sus avisos: al volver se reabre.
 */
let awaiting: { index: number; key: PieceKey } | null = null

/** Una tanda se atiende una sola vez por apertura aunque el `watch` vuelva a correr. */
let handledId: string | null = null
let disposed = false
/** Descarta una preparación vieja que termina después de una nueva o del desmontaje. */
let turn = 0

const isYear = computed(() => active.value?.kind === 'year')

function keyOf(piece: SplashPiece): PieceKey {
  return { kind: piece.kind, ref: piece.ref }
}

/** Suelta las URL de objeto de la tanda: las imágenes no quedan vivas en memoria. */
function releaseImages(): void {
  for (const item of items.value) {
    if (item.type === 'period') URL.revokeObjectURL(item.imageUrl)
  }
  items.value = []
  shownPieces = []
}

function markPresented(key: PieceKey): void {
  void sendPresented(key, { isCancelled: () => disposed })
}

/**
 * Un aviso no se pudo preparar: no se muestra, el error se registra y queda presentado para que no
 * se repita en cada apertura. NO baja el pop-up del store: dentro de una tanda, bajarlo haría
 * desaparecer los demás avisos. La cola se baja en `prepareBatch`, solo si no queda ninguno.
 */
function omit(key: PieceKey, err: unknown): void {
  log.error('No se pudo preparar el aviso', {
    message: err instanceof Error ? err.message : String(err),
  })
  markPresented(key)
}

async function buildImage(
  piece: SplashPiece,
  relief: PieceRelief,
): Promise<{ blob: Blob; auraOffer: number | null }> {
  const key = keyOf(piece)
  const context = await fetchShareContext(key)
  if (!context.eligible) throw new Error('El alumno no puede compartir esta pieza')
  const spec = buildPieceSpec({ key, content: piece.content, compact: false }, context, true)
  // UAT 3: el aviso no tiene selector ni foto; compone con el último fondo que eligió el alumno.
  const blob = await composePieceCard(pieceCardOf(spec), spec.invite, { photo: null, relief })
  return { blob, auraOffer: context.auraOffer ?? null }
}

/** Cuántas tarjetas tiene el resumen; si ya no corresponde la presentación, rechaza (no se muestra). */
async function loadYearCardCount(): Promise<number> {
  const summary = await fetchYearSummary()
  if (!summary.eligible || summary.entry !== 'presentation') {
    throw new Error('El alumno no tiene presentación del resumen del año')
  }
  const count = yearCardSpecs(summary.cards).length
  if (count === 0) throw new Error('El resumen del año no tiene tarjetas')
  return count
}

/** Carga las hazañas UNA vez por tanda; `false` si no llegaron a tiempo (cada hazaña se omite). */
function loadAchievements(pieces: readonly SplashPiece[]): Promise<boolean> {
  if (!pieces.some((piece) => piece.kind === 'achievement')) return Promise.resolve(true)
  return withTimeout(achievementsStore.load(), PREPARE_TIMEOUT_MS).then(
    (result) => result === 'ok',
    () => false,
  )
}

/** El aviso de la hazaña `ref`; rechaza si ya no está para compartir (no se muestra). */
function achievementNoticeFor(ref: number, loaded: boolean): AchievementNotice {
  const data = achievementsStore.data
  if (!loaded || data === null) throw new Error('No se pudieron cargar las hazañas')
  const notice = achievementNoticeOf(ref, data)
  if (notice === null) throw new Error('La hazaña ya no está para compartir')
  return notice
}

/** Lo que sale de preparar un aviso, antes de crear ninguna URL de objeto. */
type Prepared =
  | { type: 'achievement'; notice: AchievementNotice }
  | { type: 'period'; blob: Blob; title: string; body: string; aura: number | null }

async function prepareItem(
  piece: SplashPiece,
  relief: PieceRelief,
  achievementsLoaded: boolean,
): Promise<Prepared> {
  if (piece.kind === 'achievement') {
    return { type: 'achievement', notice: achievementNoticeFor(piece.ref, achievementsLoaded) }
  }
  if (piece.kind !== 'week' && piece.kind !== 'month') {
    throw new Error(`El aviso ${piece.kind} no va en la tanda`)
  }
  const window = periodWindowOfRef(piece.kind, piece.ref)
  if (window === null) throw new Error('La referencia del período no es válida')
  const built = await buildImage(piece, relief)
  const copy = periodNoticeCopy(piece.kind, window.start, window.end, built.auraOffer)
  return {
    type: 'period',
    blob: built.blob,
    title: copy.title,
    body: copy.body,
    aura: built.auraOffer,
  }
}

async function prepareYear(piece: SplashPiece): Promise<void> {
  const key = keyOf(piece)
  const id = batchIdOf([piece])
  if (handledId === id) return
  handledId = id
  const myTurn = ++turn
  try {
    const count = await withTimeout(loadYearCardCount(), PREPARE_TIMEOUT_MS)
    if (disposed || myTurn !== turn) return
    active.value = piece
    cardCount.value = count
    show.value = true
    // Al MOSTRAR, sin esperar la respuesta.
    markPresented(key)
  } catch (err: unknown) {
    if (disposed || myTurn !== turn) return
    omit(key, err)
    // Es el único aviso: no queda nada para mostrar, la cola queda libre.
    avisosStore.clearPrompt()
  }
}

async function prepareBatch(pieces: readonly SplashPiece[]): Promise<void> {
  const id = batchIdOf(pieces)
  if (handledId === id) return
  handledId = id
  const myTurn = ++turn
  // Una sola lectura del fondo y una sola carga de hazañas por tanda.
  const relief = await reliefStorage.load()
  const achievementsLoaded = await loadAchievements(pieces)
  const settled = await Promise.allSettled(
    pieces.map((piece) =>
      withTimeout(prepareItem(piece, relief, achievementsLoaded), PREPARE_TIMEOUT_MS),
    ),
  )
  if (disposed || myTurn !== turn) return

  const ready: BatchItem[] = []
  const readyPieces: SplashPiece[] = []
  settled.forEach((outcome, position) => {
    const piece = pieces[position]
    if (piece === undefined) return
    if (outcome.status === 'rejected') {
      omit(keyOf(piece), outcome.reason)
      return
    }
    const key = keyOf(piece)
    const prepared = outcome.value
    if (prepared.type === 'achievement') {
      ready.push({
        type: 'achievement',
        key,
        notice: prepared.notice,
        shared: pieceStore.wasShared(key),
      })
    } else {
      ready.push({
        type: 'period',
        key,
        imageUrl: URL.createObjectURL(prepared.blob),
        title: prepared.title,
        body: prepared.body,
        aura: prepared.aura,
        shared: pieceStore.wasShared(key),
      })
    }
    readyPieces.push(piece)
  })

  // Ninguno se pudo preparar: no se muestra nada y la cola queda libre (todos quedaron presentados).
  if (ready.length === 0) {
    avisosStore.clearPrompt()
    return
  }
  items.value = ready
  shownPieces = readyPieces
  index.value = 0
  hint.value = true
  animate.value = true
  show.value = true
  // Al MOSTRAR, un `presented` por cada aviso de la tanda, sin esperar la respuesta.
  for (const piece of readyPieces) markPresented(keyOf(piece))
}

watch(
  () => avisosStore.sharePieces,
  (pieces) => {
    const [first] = pieces
    if (!first) return
    if (pieces.length === 1 && first.kind === 'year') void prepareYear(first)
    else void prepareBatch(pieces)
  },
  { immediate: true },
)

/**
 * «Compartir» de un aviso de la tanda (D-08): recuerda cuál era, abre la pieza en la pantalla de
 * compartir y deja la tanda en pie (no suelta imágenes ni avisos) para reabrirla al volver.
 */
function onBatchShare(position: number): void {
  const piece = shownPieces[position]
  if (!piece) return
  const key = keyOf(piece)
  if (piece.kind === 'achievement') {
    const data = achievementsStore.data
    const pending = data ? achievementPendingPiece(piece.ref, data) : null
    if (pending === null) {
      show.value = false
      return
    }
    awaiting = { index: position, key }
    pieceStore.open(pending)
  } else {
    awaiting = { index: position, key }
    pieceStore.open({ key, content: piece.content, compact: false })
  }
  show.value = false
  void router.push({ name: 'compartir' }).then((failure) => {
    // La pantalla de compartir no se abrió: la tanda sigue donde estaba, no se pierde.
    if (failure && awaiting !== null && awaiting.key === key) {
      awaiting = null
      show.value = true
    }
  })
}

/** «Ver mi 2026»: cierra el aviso y entra a la primera tarjeta (la presentación ya se vio). */
function onOpenYear(): void {
  show.value = false
  void router.push({ name: 'mi-2026', query: { paso: '1' } })
}

/** «×», «Ahora no» o atrás: cierra la tanda entera. Todos ya quedaron presentados al mostrarse. */
function onDismiss(): void {
  show.value = false
}

/**
 * Se dispara siempre que el diálogo se cierra (botón, atrás o ir a Compartir). Si el alumno se fue a
 * compartir (hay `awaiting`) o la tanda ya se reabrió, no suelta nada: lo necesita para volver.
 */
function onHide(): void {
  if (awaiting !== null || show.value) return
  releaseImages()
}

onBeforeUnmount(() => {
  disposed = true
  turn++
  awaiting = null
  releaseImages()
  // Cerrar sesión o salir del layout: no deja una pieza ofrecida para el próximo alumno. Solo baja
  // este pop-up: si hay otro (vencimiento, aviso del staff), no se toca.
  if (avisosStore.isSharePiece) avisosStore.clearPrompt()
})

// D-08: al salir de la pantalla de compartir, la tanda vuelve parada donde dice `returnStep` y con los
// avisos ya compartidos marcados. No manda ningún evento: cada aviso ya quedó presentado al mostrarse.
watch(
  () => route.name,
  (now, before) => {
    const pending = awaiting
    if (before !== 'compartir' || now === 'compartir' || pending === null) return
    awaiting = null
    const step = returnStep({
      index: pending.index,
      count: items.value.length,
      tapped: pieceStore.wasShared(pending.key),
    })
    if (!step.reopen) {
      releaseImages()
      return
    }
    items.value = items.value.map((item) => ({ ...item, shared: pieceStore.wasShared(item.key) }))
    index.value = step.index
    hint.value = false
    animate.value = false
    show.value = true
  },
)
</script>

<style scoped lang="scss">
$bg: #14100d;

.splash {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  background: $bg;
  color: #fff;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  font-family: 'Geologica', sans-serif;

  // Presentación del año: la pantalla de `YearIntroScreen` ocupa todo el diálogo.
  &--year {
    position: relative;
    padding: 0;
    background: #f2ede5;
  }

  &__x {
    position: absolute;
    z-index: 5;
    top: calc(26px + env(safe-area-inset-top, 0px));
    left: 6px;
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: none;
    color: #3d3732;
    cursor: pointer;
  }
}
</style>
