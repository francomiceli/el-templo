<template>
  <!-- Fase 223 (D-09): pieza lista para compartir, a pantalla completa. Salteable: "Ahora no" o el
       botón atrás la cierran, y ya no vuelve porque quedó presentada. -->
  <q-dialog v-model="show" maximized transition-show="fade" transition-hide="fade" @hide="onHide">
    <!-- Fase 225 (D-25): el aviso del resumen del año no es una imagen para compartir: muestra la
         presentación y lleva a la pantalla de las tarjetas. -->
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

    <!-- Fase 226 (D-21): el aviso de la hazaña nueva. No compone imagen: muestra la moneda y «Compartir»
         lleva a la pantalla de compartir con esa hazaña. -->
    <div
      v-else-if="isAchievement && achievementNotice"
      class="splash splash--achievement"
      data-testid="share-splash-achievement"
    >
      <HazanaSplash :notice="achievementNotice" @share="onShareAchievement" @dismiss="onDismiss" />
    </div>

    <div v-else class="splash" data-testid="share-splash">
      <div class="splash__stage">
        <div class="splash__frame">
          <img v-if="imageUrl" class="splash__img" :src="imageUrl" :alt="SHARE_COPY.pieceAlt" />
        </div>
      </div>

      <div class="splash__copy">
        <h2 class="splash__title">{{ titleText }}</h2>
        <p class="splash__sub">{{ subtitleText }}</p>

        <div class="splash__go-wrap">
          <button class="splash__go" type="button" data-testid="splash-share" @click="onShare">
            {{ SHARE_COPY.splashCta }}
          </button>
          <AuraPickup
            v-if="auraOffer > 0"
            class="splash__pickup"
            :amount="auraOffer"
            :got="false"
          />
        </div>
        <button class="splash__no" type="button" data-testid="splash-dismiss" @click="onDismiss">
          {{ SHARE_COPY.splashDismiss }}
        </button>
      </div>
    </div>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { useAvisosStore } from 'src/stores/useAvisosStore'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import { useShareReliefStorage } from 'src/composables/useShareReliefStorage'
import { composePieceCard } from 'src/modules/share/compose-piece-card'
import { pieceCardOf } from 'src/modules/share/piece-copy'
import { buildPieceSpec } from 'src/modules/share/piece-spec'
import { fetchShareContext } from 'src/modules/share/share-api'
import { sendPresented, withTimeout } from 'src/modules/share/present-piece'
import { SHARE_COPY } from 'src/modules/share/share-copy'
import AuraPickup from 'src/modules/share/components/AuraPickup.vue'
import HazanaSplash from 'src/modules/share/components/HazanaSplash.vue'
import YearIntroScreen from 'src/modules/share/components/YearIntroScreen.vue'
import { achievementPendingPiece } from 'src/modules/share/achievement-copy'
import { achievementNoticeOf } from 'src/modules/share/achievement-notice'
import type { AchievementNotice } from 'src/modules/share/achievement-notice'
import { useAchievementsStore } from 'src/stores/useAchievementsStore'
import { fetchYearSummary } from 'src/modules/share/year-api'
import { yearCardSpecs } from 'src/modules/share/year-copy'
import type { PieceKey, SplashPiece } from 'src/modules/share/types'

// Fase 223 (plan 14, D-09, D-10): la pieza lista que el servidor ofrece al abrir la app. El servidor
// ya decidió cuál toca (una sola por apertura, una vez por pieza); acá solo se prepara la imagen y
// se muestra. Va montada en la misma cola de pop-ups de siempre y no reemplaza a ninguno.
//
// - `presented` se manda al MOSTRAR (no al cerrar). Si la pieza no se puede preparar, no se muestra
//   nada y se manda igual, para que una pieza rota no se repita en cada apertura.
// - Al cerrar con "Ahora no" el pop-up queda marcado en el store: así el pop-up de dirección (que
//   espera a que "no haya salido ninguno") no se encadena con este en la misma apertura.
// - Fase 225: para `year` no se compone ninguna imagen (el `content` que manda la API es mínimo y
//   no se dibuja): se pide el resumen solo para contar las tarjetas y se muestra la presentación;
//   «Ver mi 2026» lleva a `/mi-2026?paso=1` y la «×» la descarta como «Ahora no».
// - Fase 226 (D-21): para `achievement` tampoco se compone imagen en el aviso: se buscan las hazañas
//   del alumno, se arma el aviso de ESA hazaña (`HazanaSplash`, que no lee estado) y «Compartir» abre
//   la pantalla de compartir con la pieza. Si la hazaña ya no está o el alumno no puede compartir, no
//   se muestra y queda presentada como cualquier pieza omitida.
// - Tamaños solo con CSS: nada de medir el layout desde JavaScript (riesgo de bucle en iOS).

const log = createLogger('share-splash')
const router = useRouter()
const avisosStore = useAvisosStore()
const pieceStore = useSharePieceStore()
// Solo lee el último fondo que eligió el alumno en la pantalla Compartir; este aviso nunca lo guarda.
const reliefStorage = useShareReliefStorage()
const achievementsStore = useAchievementsStore()

/** Si preparar la imagen tarda más que esto, no se muestra nada en esta apertura. */
const PREPARE_TIMEOUT_MS = 8000

const show = ref(false)
const imageUrl = ref<string | null>(null)
const auraOffer = ref(0)
const active = shallowRef<SplashPiece | null>(null)
/** Tarjetas del resumen del año (solo para `year`: el renglón y las barras de la presentación). */
const cardCount = ref(0)
/** El aviso de la hazaña nueva (solo para `achievement`). */
const achievementNotice = shallowRef<AchievementNotice | null>(null)

/** Una pieza se atiende una sola vez por apertura aunque el `watch` vuelva a correr. */
let handledId: string | null = null
let disposed = false
/** Descarta una preparación vieja que termina después de una nueva o del desmontaje. */
let turn = 0

const isYear = computed(() => active.value?.kind === 'year')
const isAchievement = computed(() => active.value?.kind === 'achievement')
const titleText = computed(() => active.value?.title || active.value?.content.kicker || '')
const subtitleText = computed(() => active.value?.subtitle || SHARE_COPY.splashSubtitle)

function pieceId(key: PieceKey): string {
  return `${key.kind}:${key.ref}`
}

/** Suelta la URL de objeto: la imagen no queda viva en memoria. */
function releaseImage(): void {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
  imageUrl.value = null
}

function markPresented(key: PieceKey): void {
  void sendPresented(key, { isCancelled: () => disposed })
}

/** La pieza no se pudo preparar: nada se muestra, el error se registra y la cola sigue libre. */
function omit(key: PieceKey, err: unknown): void {
  log.error('No se pudo preparar la pieza del aviso', {
    message: err instanceof Error ? err.message : String(err),
  })
  markPresented(key)
  avisosStore.clearPrompt()
}

async function buildImage(piece: SplashPiece): Promise<{ blob: Blob; auraOffer: number }> {
  const key: PieceKey = { kind: piece.kind, ref: piece.ref }
  // `load` nunca rechaza: sin nada guardado (o si falla) devuelve «Las anillas».
  const [context, relief] = await Promise.all([fetchShareContext(key), reliefStorage.load()])
  if (!context.eligible) throw new Error('El alumno no puede compartir esta pieza')
  const spec = buildPieceSpec({ key, content: piece.content, compact: false }, context, true)
  // UAT 3: el aviso no tiene selector ni foto; compone con el último fondo que eligió el alumno.
  const blob = await composePieceCard(pieceCardOf(spec), spec.invite, { photo: null, relief })
  return { blob, auraOffer: context.auraOffer ?? 0 }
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

/** El aviso de la hazaña `ref`; rechaza si ya no está para compartir (no se muestra). */
async function loadAchievementNotice(ref: number): Promise<AchievementNotice> {
  const result = await withTimeout(achievementsStore.load(), PREPARE_TIMEOUT_MS)
  const data = achievementsStore.data
  if (result !== 'ok' || data === null) throw new Error('No se pudieron cargar las hazañas')
  const notice = achievementNoticeOf(ref, data)
  if (notice === null) throw new Error('La hazaña ya no está para compartir')
  return notice
}

async function prepare(piece: SplashPiece): Promise<void> {
  const key: PieceKey = { kind: piece.kind, ref: piece.ref }
  const id = pieceId(key)
  if (handledId === id) return
  handledId = id
  const myTurn = ++turn
  try {
    if (piece.kind === 'year') {
      const count = await withTimeout(loadYearCardCount(), PREPARE_TIMEOUT_MS)
      if (disposed || myTurn !== turn) return
      active.value = piece
      cardCount.value = count
      auraOffer.value = 0
    } else if (piece.kind === 'achievement') {
      const notice = await loadAchievementNotice(piece.ref)
      if (disposed || myTurn !== turn) return
      active.value = piece
      achievementNotice.value = notice
      auraOffer.value = 0
    } else {
      const built = await withTimeout(buildImage(piece), PREPARE_TIMEOUT_MS)
      if (disposed || myTurn !== turn) return
      active.value = piece
      auraOffer.value = built.auraOffer
      imageUrl.value = URL.createObjectURL(built.blob)
    }
    show.value = true
    // Al MOSTRAR, sin esperar la respuesta.
    markPresented(key)
  } catch (err: unknown) {
    if (disposed || myTurn !== turn) return
    omit(key, err)
  }
}

watch(
  () => avisosStore.sharePiece,
  (piece) => {
    if (piece) void prepare(piece)
  },
  { immediate: true },
)

function onShare(): void {
  const piece = active.value
  if (!piece) return
  pieceStore.open({
    key: { kind: piece.kind, ref: piece.ref },
    content: piece.content,
    compact: false,
  })
  show.value = false
  void router.push({ name: 'compartir' })
}

/** «Compartir» del aviso de hazaña: abre la pantalla de compartir con esa hazaña. */
function onShareAchievement(): void {
  const piece = active.value
  const data = achievementsStore.data
  const pending = piece && data ? achievementPendingPiece(piece.ref, data) : null
  if (pending === null) {
    show.value = false
    return
  }
  pieceStore.open(pending)
  show.value = false
  void router.push({ name: 'compartir' })
}

/** «Ver mi 2026»: cierra el aviso y entra a la primera tarjeta (la presentación ya se vio). */
function onOpenYear(): void {
  show.value = false
  void router.push({ name: 'mi-2026', query: { paso: '1' } })
}

function onDismiss(): void {
  show.value = false
}

/** Se dispara siempre que el diálogo se cierra (botón, atrás o ir a Compartir). */
function onHide(): void {
  releaseImage()
  achievementNotice.value = null
}

onBeforeUnmount(() => {
  disposed = true
  turn++
  releaseImage()
  // Cerrar sesión o salir del layout: no deja una pieza ofrecida para el próximo alumno. Solo baja
  // este pop-up: si hay otro (vencimiento, aviso del staff), no se toca.
  if (avisosStore.isSharePiece) avisosStore.clearPrompt()
})
</script>

<style scoped lang="scss">
$bg: #14100d;
$cream: #fbf3e6;
$terracotta: #7e4529;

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

  // La pieza ocupa lo que sobra; su tamaño lo resuelve solo CSS (flex + aspect-ratio).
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

  &__stage {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 14px 24px 12px;
  }

  &__frame {
    position: relative;
    height: 100%;
    max-height: 62vh;
    max-width: 100%;
    aspect-ratio: 9 / 16;
    border-radius: 14px;
    overflow: hidden;
    background: rgba(255, 255, 255, 0.05);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55);
  }

  &__img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  &__copy {
    flex: none;
    padding: 0 22px 22px;
    text-align: center;
  }

  &__title {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 20px;
    line-height: 1.2;
    color: #fff;
  }

  &__sub {
    margin: 5px 0 18px;
    font-size: 13.5px;
    line-height: 1.4;
    color: rgba(255, 255, 255, 0.8);
  }

  &__go-wrap {
    position: relative;
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
  }

  &__go {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 50px;
    border: 0;
    border-radius: 12px;
    background: $cream;
    color: $terracotta;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 16px;
    cursor: pointer;
  }

  &__pickup {
    position: absolute;
    top: -13px;
    right: 14px;
  }

  &__no {
    margin-top: 10px;
    min-height: 40px;
    padding: 0 16px;
    border: 0;
    background: none;
    color: rgba(255, 255, 255, 0.8);
    font-family: 'Geologica', sans-serif;
    font-size: 14px;
    cursor: pointer;
  }
}
</style>
