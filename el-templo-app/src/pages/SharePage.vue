<template>
  <div class="share" role="dialog" aria-modal="true" :aria-label="SHARE_COPY.title">
    <!-- La pieza que se ve, desenfocada y oscura, detrás de todo. -->
    <div class="share__bg" :style="backdrop" aria-hidden="true"></div>

    <div class="share__stage">
      <button
        class="share__x"
        type="button"
        :aria-label="SHARE_COPY.close"
        data-testid="share-close"
        @click="leave"
      >
        <q-icon name="close" size="24px" />
      </button>

      <!-- Preparando el contexto (o saliendo, si el alumno no puede compartir). -->
      <div v-if="phase === 'loading'" class="share__center" role="status">
        <q-spinner color="white" size="36px" />
      </div>

      <!-- Sin conexión o el servidor no respondió: se puede reintentar sin salir. -->
      <ShareNoticeCard
        v-else-if="phase === 'error'"
        :text="SHARE_COPY.contextError"
        can-retry
        @retry="loadContext"
      />

      <!-- La pieza, tal como va a salir. Lo que va encima no la achica ni corre nada de lugar. -->
      <PieceRail
        v-else
        :slides="railSlides"
        :index="slides.index.value"
        :busy="slides.composing.value"
        :duration="videoState.video.value ? videoDuration : null"
        :code-toggle="!!context?.code"
        :code-visible="withCode"
        :dim="!ownActive && !isAchievement"
        :locked="busy"
        @step="onStep"
        @code="codeOpen = !codeOpen"
      >
        <ShareMediaButton
          v-if="!card"
          ref="mediaButton"
          :mode="allowsVideoHere ? 'media' : 'photo'"
          :camera="isNative"
          :video="allowsVideoHere"
          :legacy="legacy"
          :top="isAchievement"
          :disabled="busy"
          :intro="intro"
          :change="ownActive"
          @library="pickFromLibrary"
          @take-photo="pickPhoto('camera')"
          @record="pickVideo('camera')"
          @old-photo="pickPhoto('gallery')"
          @old-video="pickVideo('gallery')"
        />

        <template v-if="codeOpen && !card">
          <div class="share__veil" @click="codeOpen = false"></div>
          <div class="share__pop">
            <button
              class="share__pop-item"
              type="button"
              role="switch"
              :aria-checked="withCode"
              :disabled="sharing"
              data-testid="share-code-switch"
              @click="toggleCode"
            >
              <q-icon :name="withCode ? 'visibility_off' : 'visibility'" size="22px" />
              {{ withCode ? SHARE_COPY.hideCode : SHARE_COPY.showCode }}
            </button>
          </div>
        </template>

        <!-- Lo que falló o se está armando: una tarjeta sobre la pieza, sin diálogos. -->
        <ShareNoticeCard
          v-if="card"
          :text="card.text"
          :building="card.building"
          :can-retry="!!card.retry"
          :can-choose-other="card.other"
          :share-link="card.linkOnly && !!context?.shareUrl"
          :link-busy="sharing"
          @cancel="videoState.cancelBuild()"
          @retry="card.retry?.()"
          @other="pickFromLibrary"
          @link="onShareLink"
        />
      </PieceRail>
    </div>

    <!-- El pie mide siempre lo mismo: los avisos flotan encima, no lo estiran. -->
    <div v-if="phase === 'ready'" class="share__foot">
      <!-- Avisos de una línea. Van acá y no en un toast: esta pantalla va por encima. -->
      <p
        v-if="flash"
        class="share__flash"
        :class="{ 'share__flash--err': flash.tone === 'error' }"
        :role="flash.tone === 'error' ? 'alert' : 'status'"
      >
        {{ flash.text }}
      </p>

      <div class="share__guide">
        <span
          v-for="id in slides.slides.value"
          :key="id"
          class="share__dot"
          :class="{ 'share__dot--on': id === slides.current.value }"
          aria-hidden="true"
        ></span>
        <span class="share__guide-text">{{ currentName }} · {{ SHARE_COPY.slideHint }}</span>
      </div>

      <div v-if="tagHandleOf || media.features.value.saveImage" class="share__row">
        <!-- Sketch 062: «Etiquetá o mencioná a @cuenta», fijo y sin paso extra antes del menú. -->
        <ShareTagBand v-if="tagHandleOf" :handle="tagHandleOf" compact :disabled="sharing" />
        <button
          v-if="media.features.value.saveImage"
          class="share__sticker"
          type="button"
          :aria-label="SHARE_COPY.stickerLabel"
          :disabled="sharing || stickerBusy || media.saving.value"
          :aria-busy="stickerBusy"
          data-testid="share-sticker"
          @click="onSticker"
        >
          <q-spinner v-if="stickerBusy" size="25px" />
          <q-icon v-else name="file_download" size="25px" />
          {{ SHARE_COPY.sticker }}
        </button>
      </div>

      <button
        class="share__go"
        :class="{
          'share__go--own': ownActive,
          'share__go--got': auraGot,
          'share__go--building': videoState.building.value,
          'share__go--beat': beat,
        }"
        type="button"
        :disabled="!slides.blob.value || slides.composing.value || busy"
        :aria-busy="sharing"
        data-testid="share-go"
        @click="onShare"
      >
        <span
          v-if="videoState.building.value"
          class="share__fill"
          :style="{ width: videoState.percent.value + '%' }"
          aria-hidden="true"
        ></span>
        <span class="share__go-label">
          <template v-if="videoState.building.value">
            {{ SHARE_COPY.buildingShort }} {{ videoState.percent.value }}%
          </template>
          <template v-else>
            <q-spinner v-if="sharing" size="27px" />
            <q-icon v-else name="ios_share" size="27px" />
            {{ SHARE_COPY.button }}
          </template>
        </span>
        <span v-if="showPickup" class="share__pickup">
          <AuraPickup :amount="pickupAmount" :got="auraGot" />
        </span>
      </button>
    </div>

    <input
      v-if="!isNative"
      ref="fileInput"
      class="share__file"
      type="file"
      accept="image/*"
      tabindex="-1"
      aria-hidden="true"
      @change="onFileChange"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { copyWithFallback } from 'src/utils/clipboard'
import { useUserStore } from 'src/stores/useUserStore'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import {
  composePieceCard,
  composePieceCutout,
  composePieceSticker,
} from 'src/modules/share/compose-piece-card'
import {
  DEFAULT_PIECE_RELIEF,
  PIECE_RELIEFS,
  type PieceRelief,
} from 'src/modules/share/piece-card-layout'
import { pieceCardOf } from 'src/modules/share/piece-copy'
import { buildPieceSpec } from 'src/modules/share/piece-spec'
import { fetchShareContext, postShareEvent } from 'src/modules/share/share-api'
import type { ShareLook } from 'src/modules/share/share-api'
import { runShare, runShareLink, runShareVideo } from 'src/modules/share/share-flow'
import { SHARE_COPY, shareText, tagHandle } from 'src/modules/share/share-copy'
import ShareTagBand from 'src/modules/share/components/ShareTagBand.vue'
import PieceRail from 'src/modules/share/components/PieceRail.vue'
import ShareMediaButton from 'src/modules/share/components/ShareMediaButton.vue'
import ShareNoticeCard from 'src/modules/share/components/ShareNoticeCard.vue'
import AuraPickup from 'src/modules/share/components/AuraPickup.vue'
import { useSharePhoto } from 'src/modules/share/useSharePhoto'
import { useShareVideo } from 'src/modules/share/useShareVideo'
import { useShareMedia } from 'src/modules/share/useShareMedia'
import type { StickerResult } from 'src/modules/share/useShareMedia'
import { usePieceSlides } from 'src/modules/share/usePieceSlides'
import type { SlideId } from 'src/modules/share/usePieceSlides'
import { allowsVideo } from 'src/modules/share/video-types'
import {
  claimRestoredMedia,
  claimRestoredPhoto,
  claimRestoredVideo,
  clearResumePoint,
  saveResumePoint,
} from 'src/modules/share/share-resume'
import { useShareReliefStorage } from 'src/composables/useShareReliefStorage'
import type { ShareContext } from 'src/modules/share/types'

// Fase 223 (plan 12, D-29, D-31, D-33, D-35): la pantalla de compartir, una sola para cualquier
// pieza. Llega con una pieza cargada en `useSharePieceStore` (ruta `compartir`). Un único botón
// "Compartir" abre el menú del teléfono; no hay botones por canal ni se abre ninguna red social
// directo.
// Fase 232: poner una foto, un video o un fondo es una sola decisión. Los fondos (y la pieza propia)
// se deslizan, y lo que se comparte es SIEMPRE la pieza que se ve, aunque haya una foto cargada.
// Abre con el último fondo que eligió el alumno en ese teléfono (D-03 de la 225.1).

const log = createLogger('SharePage')
const router = useRouter()
const userStore = useUserStore()
const pieceStore = useSharePieceStore()
const photoState = useSharePhoto()
const videoState = useShareVideo()
const media = useShareMedia({ photo: photoState, video: videoState })
const slides = usePieceSlides({
  compose: composeSlide,
  createUrl: (blob) => URL.createObjectURL(blob),
  revokeUrl: (url) => URL.revokeObjectURL(url),
})
const reliefStorage = useShareReliefStorage()

/** La pieza se toma una sola vez: `pending` se limpia al salir, la pantalla no depende de él. */
const piece = pieceStore.pending
const isAchievement = piece?.key.kind === 'achievement'
const isNative = photoState.isNative

interface Notice {
  tone: 'info' | 'error'
  text: string
}

/** La tarjeta sobre la pieza: lo que falló o se está armando, con sus salidas. */
interface Card {
  text: string
  building?: boolean
  retry?: () => void
  /** «Elegir otro». */
  other?: boolean
  linkOnly?: boolean
}

const FLASH_MS = 3200
/** Los avisos largos (la descarga, el permiso) necesitan más tiempo para leerse. */
const FLASH_LONG_MS = 6000

const STICKER_NOTICES: Record<StickerResult, Notice> = {
  saved: { tone: 'info', text: SHARE_COPY.stickerSaved },
  permission: { tone: 'error', text: SHARE_COPY.stickerPermission },
  failed: { tone: 'error', text: SHARE_COPY.stickerFailed },
}

const phase = ref<'loading' | 'ready' | 'error'>('loading')
const context = ref<ShareContext | null>(null)
const withCode = ref(true) // D-14: prendido por defecto, no se guarda en ningún lado
const sharing = ref(false)
/** Algo se está eligiendo: se prende antes de la primera espera. */
const opening = ref(false)
const stickerBusy = ref(false)
const codeOpen = ref(false)
/** Ya se sabe qué puede este teléfono: antes, una app nueva parecería vieja. */
const mediaReady = ref(false)
const flash = ref<Notice | null>(null)
/** Falló el compartir (la imagen, el sticker del video o el menú). */
const shareError = ref<string | null>(null)
/** El aviso del video es del armado: ahí «Reintentar» tiene sentido. */
const buildFailed = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const mediaButton = ref<InstanceType<typeof ShareMediaButton> | null>(null)
/** El Aura de la pieza se consume con el primer compartido de verdad (reemplaza D-31, 2026-12-12). */
const auraTapped = ref(false)
const auraGot = ref(false)
/** La entrada del botón de la foto, solo la primera vez que se ve. */
const intro = ref(true)
/** Un latido de «Compartir» cuando queda lista la primera foto o video. */
const beat = ref(false)

let flashTimer: ReturnType<typeof setTimeout> | null = null
/** Pasó `onBeforeUnmount`: nada que llegue tarde escribe estado. */
let disposed = false
let openedSent = false

void media.ready.then(() => {
  if (!disposed) mediaReady.value = true
})

/** La foto o el cuadro del video: lo que lleva la pieza propia. */
const ownImage = computed(() => photoState.photo.value ?? videoState.poster.value)
const ownActive = computed(() => slides.current.value === 'own')
// Fase 229 y D-08 de la 232: video solo en la app instalada y en las piezas que lo admiten.
const allowsVideoHere = computed(
  () => videoState.supported && piece !== null && allowsVideo(piece.key.kind),
)
const legacy = computed(() => isNative && mediaReady.value && !media.features.value.pickMedia)
const picking = computed(
  () =>
    opening.value || media.picking.value || photoState.picking.value || videoState.picking.value,
)
const busy = computed(() => picking.value || sharing.value || videoState.building.value)
const videoDuration = computed(() => {
  const total = Math.floor(Math.min(videoState.video.value?.durationMs ?? 0, 30000) / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
})
const tagHandleOf = computed(() => tagHandle(context.value?.instagramHandle ?? null))
const offer = computed(() => context.value?.auraOffer ?? null)
const showPickup = computed(() => auraGot.value || ((offer.value ?? 0) > 0 && !auraTapped.value))
const pickupAmount = computed(() => offer.value ?? 0)

function nameOf(id: SlideId): string {
  if (id !== 'own') return PIECE_RELIEFS[id].short
  return videoState.video.value !== null ? SHARE_COPY.ownVideo : SHARE_COPY.ownPhoto
}

const currentName = computed(() => nameOf(slides.current.value))
const railSlides = computed(() =>
  slides.slides.value.map((id) => ({ id, url: slides.urlOf(id), name: nameOf(id) })),
)
const backdrop = computed(() => {
  const url = slides.urlOf(slides.current.value)
  return url ? { backgroundImage: `url("${url}")` } : {}
})

const card = computed<Card | null>(() => {
  if (videoState.building.value) {
    return {
      text: `${SHARE_COPY.videoBuilding} ${SHARE_COPY.videoBuildingHint}`,
      building: true,
    }
  }
  if (slides.failed.value) {
    return { text: SHARE_COPY.composeError, retry: retryCompose, linkOnly: true }
  }
  if (media.failed.value) return { text: SHARE_COPY.mediaFailed, other: true }
  if (media.lost.value) return { text: SHARE_COPY.mediaLost, other: true }
  if (photoState.error.value) return { text: photoState.error.value, other: true }
  const video = videoState.notice.value
  if (video) {
    return { text: video.text, other: true, retry: buildFailed.value ? onShare : undefined }
  }
  if (shareError.value) return { text: shareError.value, retry: onShare, other: ownActive.value }
  return null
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
  else void router.replace('/')
}

// ── Las piezas ───────────────────────────────────────────────────────────────

async function composeSlide(id: SlideId): Promise<Blob> {
  const ctx = context.value
  if (!piece || !ctx) throw new Error('Todavía no hay datos de la pieza')
  const spec = buildPieceSpec(piece, ctx, withCode.value)
  return composePieceCard(pieceCardOf(spec), spec.invite, {
    photo: id === 'own' ? ownImage.value : null,
    // Con foto el relieve no se usa.
    relief: id === 'own' ? DEFAULT_PIECE_RELIEF : id,
  })
}

function retryCompose(): void {
  void slides.refresh([slides.current.value])
}

// La pieza propia sigue a la foto o al cuadro, solo cuando de verdad cambian.
watch(ownImage, (image) => {
  shareError.value = null
  slides.setOwn(image !== null)
  if (image !== null) void slides.refresh(['own'])
})
watch(withCode, () => {
  void slides.refresh()
})
watch(
  () => ownActive.value && slides.blob.value !== null,
  (ready) => {
    if (ready) beat.value = true
  },
)
// El botón grande ya se vio y se fue: al volver no entra de nuevo.
watch(
  () => !card.value && !ownActive.value,
  (shown) => {
    if (!shown) intro.value = false
  },
)

// Foto y video son excluyentes: el último que se elige deja al otro afuera.
watch(videoState.video, (picked) => {
  if (picked === null) return
  photoState.clear()
})
watch(photoState.photo, (photo) => {
  if (photo !== null) videoState.clear()
})

/** Lo que se ve es de un intento anterior: se apaga al empezar otro o al cambiar de pieza. */
function dismissCards(): void {
  media.failed.value = false
  media.lost.value = false
  photoState.error.value = null
  videoState.notice.value = null
  shareError.value = null
  buildFailed.value = false
  codeOpen.value = false
}

/** Pasar de pieza; el fondo elegido queda guardado en el teléfono. */
function onStep(delta: 1 | -1): void {
  if (sharing.value || !slides.step(delta)) return
  dismissCards()
  const id: SlideId = slides.current.value
  if (id !== 'own') void reliefStorage.save(id)
}

function showFlash(next: Notice | null): void {
  if (flashTimer !== null) clearTimeout(flashTimer)
  flashTimer = null
  flash.value = next
  if (next === null) return
  flashTimer = setTimeout(
    () => {
      flash.value = null
      flashTimer = null
    },
    next.text.length > 60 ? FLASH_LONG_MS : FLASH_MS,
  )
}

function toggleCode(): void {
  withCode.value = !withCode.value
  codeOpen.value = false
  showFlash({ tone: 'info', text: withCode.value ? SHARE_COPY.codeShown : SHARE_COPY.codeHidden })
}

// ── Contexto del servidor ────────────────────────────────────────────────────

function sendOpened(): void {
  if (!piece || openedSent) return
  openedSent = true
  postShareEvent(piece.key, 'opened').catch((err: unknown) => {
    log.warn('No se pudo registrar la apertura', {
      message: err instanceof Error ? err.message : String(err),
    })
  })
}

async function loadContext(): Promise<void> {
  if (!piece) return
  phase.value = 'loading'
  try {
    // El relieve guardado se pide junto con el contexto: el primer armado espera a los dos.
    const [loaded, savedRelief]: [ShareContext, PieceRelief] = await Promise.all([
      fetchShareContext(piece.key),
      reliefStorage.load(),
    ])
    if (disposed) return
    if (!loaded.eligible) {
      // Menores: no llegan a esta pantalla; si entran por un link directo, se los saca sin mostrar nada.
      leave()
      return
    }
    context.value = loaded
    phase.value = 'ready'
    sendOpened()
    await slides.start(savedRelief)
  } catch (err: unknown) {
    if (disposed) return
    log.warn('No se pudo pedir el contexto de compartir', {
      message: err instanceof Error ? err.message : String(err),
    })
    phase.value = 'error'
  }
}

// ── La foto y el video ───────────────────────────────────────────────────────

/**
 * El botón grande, «Cambiar» y «Elegir otro»: la galería única de fotos y videos (D-09). En la web,
 * el selector de archivos; donde no se puede usar video, la galería de fotos de siempre.
 */
async function pickFromLibrary(): Promise<void> {
  if (!piece || sharing.value || opening.value) return
  dismissCards()
  if (!isNative) {
    // El navegador solo abre el selector dentro del mismo toque: nada de esperas antes.
    fileInput.value?.click()
    return
  }
  if (!allowsVideoHere.value) {
    await pickPhoto('gallery')
    return
  }
  opening.value = true
  try {
    await saveResumePoint(piece, 'media')
    const result = await media.pick()
    // App sin la galería única: recién acá se sabe si el toque llegó muy temprano.
    if (result === 'unsupported') mediaButton.value?.openOld()
    // Volver a elegir la misma foto también lleva a la pieza propia.
    else if (result !== 'none') slides.show('own')
  } finally {
    opening.value = false
    await clearResumePoint()
  }
}

/** Un segundo toque mientras se abre la cámara no entra: borraría lo anotado para volver. */
let choosingPhoto = false

/**
 * El teléfono puede cerrar la app mientras la cámara o la galería están abiertas y abrirla de cero
 * al terminar. Antes de salir se anota qué pieza está en pantalla (nunca la foto) para volver acá;
 * si la foto vuelve normalmente, lo anotado se borra.
 */
async function pickPhoto(source: 'camera' | 'gallery'): Promise<void> {
  if (!piece || choosingPhoto) return
  choosingPhoto = true
  opening.value = true
  dismissCards()
  try {
    await saveResumePoint(piece, source === 'camera' ? 'camera' : 'photos')
    const picked = await (source === 'camera'
      ? photoState.pickFromCamera()
      : photoState.pickFromGallery())
    if (picked) slides.show('own')
  } finally {
    choosingPhoto = false
    opening.value = false
    await clearResumePoint()
  }
}

/** Un segundo toque mientras se abre la cámara o la galería no entra. */
let choosingVideo = false

/** Punto de retorno por si el teléfono cierra la app con la cámara o la galería abiertas. */
async function rememberVideo(source: 'camera' | 'gallery'): Promise<void> {
  if (piece) await saveResumePoint(piece, source === 'camera' ? 'video-camera' : 'video-gallery')
}

async function pickVideo(source: 'camera' | 'gallery'): Promise<void> {
  if (!piece || choosingVideo) return
  choosingVideo = true
  opening.value = true
  dismissCards()
  try {
    await rememberVideo(source)
    const picked = await (source === 'camera' ? videoState.record() : videoState.pickFromGallery())
    if (picked) slides.show('own')
  } finally {
    choosingVideo = false
    opening.value = false
    await clearResumePoint()
  }
}

// Si esta apertura arrancó volviendo de la cámara (`boot/share-resume`), la foto recuperada llega
// acá, antes o después de montar la pantalla. El watch de la foto arma la pieza de nuevo.
const stopRestoredPhoto = claimRestoredPhoto((restored) => photoState.adopt(restored))

// Lo mismo para el video: llega de la cámara o la galería, o un aviso de lo que se perdió.
const stopRestoredVideo = claimRestoredVideo((restored) => {
  if (restored.kind === 'video') void videoState.adopt(restored.picked)
  else if (restored.kind === 'lost') videoState.lost()
  else if (restored.kind === 'export-failed') videoState.fail('FAILED')
})

// Y para la galería única, que puede devolver cualquiera de los dos.
const stopRestoredMedia = claimRestoredMedia((restored) => void media.adoptRestored(restored))

function onFileChange(ev: Event): void {
  const input = ev.target
  if (!(input instanceof HTMLInputElement)) return
  const file = input.files?.[0]
  // Para poder elegir la misma foto otra vez.
  input.value = ''
  if (!file) return
  void photoState.pickFromFile(file).then((picked) => {
    if (picked) slides.show('own')
  })
}

// ── Compartir ────────────────────────────────────────────────────────────────

/**
 * Fase 227 (A11): si el servidor rechazó el `shared` de una semana o un mes (ya no es el último
 * cerrado), el alumno igual compartió pero no suma Aura. `null` si no corresponde avisar.
 */
function periodClosedNotice(rejected: boolean): Notice | null {
  if (!rejected || !piece) return null
  if (piece.key.kind === 'week') return { tone: 'info', text: SHARE_COPY.periodClosedWeek }
  if (piece.key.kind === 'month') return { tone: 'info', text: SHARE_COPY.periodClosedMonth }
  return null
}

/** Lo que el alumno ve después de compartir de verdad (con imagen o solo el link). */
function applyShareResult(auraAwarded: number): void {
  auraTapped.value = true
  // Fase 227 (D-08): la tanda de avisos muestra «ya compartido» al volver.
  if (piece) pieceStore.markShared(piece.key)
  if (auraAwarded > 0) {
    auraGot.value = true
    void userStore.refreshProfile()
  }
}

/** Lo que el texto dice de la invitación: sin código si el alumno lo ocultó en la pieza. */
function inviteForText(ctx: ShareContext): { code: string | null; accesses: number | null } {
  return { code: withCode.value ? ctx.code : null, accesses: ctx.accessesPerInvitation }
}

async function onShare(): Promise<void> {
  const blob = slides.blob.value
  const ctx = context.value
  // `sharing` se pone antes de cualquier espera: un doble toque no abre dos menús ni manda dos eventos.
  if (!piece || !ctx || !blob || sharing.value || slides.composing.value) return
  sharing.value = true
  dismissCards()
  showFlash(null)
  const text = shareText(piece.content.messageLead, ctx.shareUrl, inviteForText(ctx))
  try {
    if (ownActive.value && videoState.video.value !== null) {
      await shareVideoPiece(ctx, text)
      return
    }
    // Con qué sale, para los informes: lo que se ve (la imagen no viaja). Con una foto cargada pero
    // mirando un fondo, sale el fondo.
    const current: SlideId = slides.current.value
    const look: ShareLook =
      current === 'own' ? { media: 'photo' } : { media: 'none', background: current }
    const { outcome, auraAwarded, rejected } = await runShare({ key: piece.key, blob, text, look })
    if (disposed) return
    // Cerrar el menú sin elegir nada, la descarga o el fallo no cuentan como compartido.
    if (outcome.kind === 'shared') applyShareResult(auraAwarded)
    showFlash(periodClosedNotice(rejected))
    if (outcome.kind === 'downloaded') {
      // Último respaldo: el menú no se pudo abrir. El link no se pierde: queda copiado.
      const copied = await copyWithFallback(text)
      if (disposed) return
      showFlash({
        tone: 'info',
        text: copied ? SHARE_COPY.downloaded : SHARE_COPY.downloadedNoLink,
      })
    } else if (outcome.kind === 'failed') {
      shareError.value = SHARE_COPY.shareFailed
    }
    // `canceled` y `shared` (con o sin imagen): no se muestra nada.
  } catch (err: unknown) {
    // `runShare` no lanza; esto es solo una red de seguridad para no dejar la pantalla colgada.
    log.error('Falló el flujo de compartir', { message: err instanceof Error ? err.message : '' })
    if (!disposed) shareError.value = SHARE_COPY.shareFailed
  } finally {
    if (!disposed) sharing.value = false
  }
}

/**
 * Compartir con video: el sticker, el armado (con espera cancelable) y el menú con el MP4. Cualquier
 * falla deja un aviso y el alumno sigue con foto o fondo; el video elegido queda para reintentar.
 */
async function shareVideoPiece(ctx: ShareContext, text: string): Promise<void> {
  if (!piece) return
  let sticker: Blob
  try {
    const spec = buildPieceSpec(piece, ctx, withCode.value)
    sticker = await composePieceSticker(pieceCardOf(spec), spec.invite)
  } catch (err: unknown) {
    log.error('No se pudo armar el sticker', { message: err instanceof Error ? err.message : '' })
    if (!disposed) shareError.value = SHARE_COPY.videoFailed
    return
  }
  if (disposed) return
  // Si el teléfono cierra la app en medio del armado, al reabrir se avisa y se vuelve acá.
  await saveResumePoint(piece, 'video-export')
  const built = await videoState.build(sticker)
  await clearResumePoint()
  if (disposed) return
  if (built === null) {
    // Cancelar no deja aviso; cualquier otra cosa sí, y se puede reintentar.
    buildFailed.value = videoState.notice.value !== null
    return
  }
  const sent = await runShareVideo({ key: piece.key, uri: built.uri, text })
  if (disposed) return
  if (sent.outcome.kind === 'shared') applyShareResult(sent.auraAwarded)
  showFlash(periodClosedNotice(sent.rejected))
  if (sent.outcome.kind === 'failed') shareError.value = SHARE_COPY.videoShareFailed
}

/**
 * Respaldo cuando la imagen no se pudo armar: comparte solo el texto con el link (el mismo camino
 * de solo texto de `sendImage`) y registra el evento igual que el botón normal. Si el teléfono no
 * tiene menú de texto, el link queda copiado.
 */
async function onShareLink(): Promise<void> {
  const ctx = context.value
  if (!piece || !ctx?.shareUrl || sharing.value) return
  sharing.value = true
  showFlash(null)
  const text = shareText(piece.content.messageLead, ctx.shareUrl, inviteForText(ctx))
  try {
    const { outcome, auraAwarded, rejected } = await runShareLink({ key: piece.key, text })
    if (disposed) return
    // Cerrar el menú sin elegir nada, la descarga o el fallo no cuentan como compartido.
    if (outcome.kind === 'shared') applyShareResult(auraAwarded)
    showFlash(periodClosedNotice(rejected))
    if (outcome.kind === 'failed') {
      const copied = await copyWithFallback(text)
      if (disposed) return
      showFlash({
        tone: 'info',
        text: copied ? SHARE_COPY.linkCopied : SHARE_COPY.linkShareFailed,
      })
    }
  } catch (err: unknown) {
    log.error('Falló el compartir solo el link', {
      message: err instanceof Error ? err.message : '',
    })
    if (!disposed) showFlash({ tone: 'info', text: SHARE_COPY.linkShareFailed })
  } finally {
    if (!disposed) sharing.value = false
  }
}

/** «Sticker» (D-05): la placa con los datos a las fotos. No es un compartido: ni registro ni Aura. */
async function onSticker(): Promise<void> {
  const ctx = context.value
  // Con `saving` prendido un segundo pedido recibiría el mismo resultado y avisaría dos veces.
  if (!piece || !ctx || stickerBusy.value || media.saving.value) return
  stickerBusy.value = true
  showFlash(null)
  try {
    const spec = buildPieceSpec(piece, ctx, withCode.value)
    const cutout = await composePieceCutout(pieceCardOf(spec), spec.invite)
    if (disposed) return
    const result = await media.saveSticker(cutout)
    if (!disposed) showFlash(STICKER_NOTICES[result])
  } catch (err: unknown) {
    log.error('No se pudo armar el sticker suelto', {
      message: err instanceof Error ? err.message : '',
    })
    if (!disposed) showFlash(STICKER_NOTICES.failed)
  } finally {
    if (!disposed) stickerBusy.value = false
  }
}

// ── Ciclo de vida ────────────────────────────────────────────────────────────

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') codeOpen.value = false
}

onMounted(() => {
  if (!piece) {
    void router.replace('/')
    return
  }
  window.addEventListener('keydown', onKeydown)
  void loadContext()
})

onBeforeUnmount(() => {
  disposed = true
  window.removeEventListener('keydown', onKeydown)
  showFlash(null)
  stopRestoredPhoto()
  stopRestoredVideo()
  stopRestoredMedia()
  slides.cleanup()
  media.cleanup()
  photoState.cleanup()
  videoState.cleanup()
  pieceStore.clear()
  // Al salir de la pantalla no queda nada anotado para volver.
  void clearResumePoint()
})
</script>

<style scoped lang="scss">
$night: #14100d;
$cream: #fbf3e6;
$terracotta: #7e4529;
$cta: #a8481f;
$cta-deep: #7c3214;

.share {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: $night;
  color: #fff;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  font-family: 'Geologica', sans-serif;

  button {
    cursor: pointer;

    &:disabled {
      cursor: default;
    }
  }

  &__bg {
    position: absolute;
    inset: -60px;
    background-position: center;
    background-size: cover;
    filter: blur(34px) brightness(0.36) saturate(0.9);
  }

  &__stage {
    position: relative;
    z-index: 1;
    flex: 1;
    min-height: 0;
    margin-top: 8px;
  }

  &__x {
    position: absolute;
    top: 8px;
    left: 8px;
    z-index: 9;
    width: 48px;
    height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: $night;
    box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.25);
    color: #fff;
  }

  &__center {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  &__veil {
    position: absolute;
    inset: 0;
    z-index: 5;
  }

  &__pop {
    position: absolute;
    left: 50%;
    bottom: 17%;
    z-index: 7;
    transform: translateX(-50%);
    overflow: hidden;
    border-radius: 16px;
    background: $cream;
    box-shadow: 0 10px 34px rgba(0, 0, 0, 0.65);
  }

  & &__pop-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: max-content;
    min-height: 52px;
    padding: 0 18px 0 14px;
    border: 0;
    background: none;
    color: $terracotta;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 14px;

    &:focus-visible {
      outline: 3px solid $terracotta;
      outline-offset: -4px;
    }
  }

  &__foot {
    position: relative;
    z-index: 3;
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    max-width: 480px;
    margin: 0 auto;
    padding: 8px 16px 14px;
  }

  &__flash {
    position: absolute;
    left: 16px;
    right: 16px;
    bottom: calc(100% + 6px);
    width: fit-content;
    max-width: calc(100% - 32px);
    margin: 0 auto;
    padding: 10px 16px;
    border-radius: 22px;
    background: #2f4a2a;
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.55);
    color: #eef5e6;
    font-size: 13px;
    line-height: 1.3;
    text-align: center;
    pointer-events: none;

    &--err {
      background: #5a2a1e;
      color: #f6d9cf;
    }
  }

  &__guide {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    height: 20px;
    margin-bottom: -2px;
    font-size: 12.5px;
    white-space: nowrap;
  }

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.4);

    &--on {
      width: 18px;
      background: #fff;
    }
  }

  &__guide-text {
    margin-left: 5px;
  }

  // La cinta toma lo que «Sticker» le deja; sin cuenta de sede, «Sticker» queda solo y centrado.
  &__row {
    display: flex;
    align-items: stretch;
    justify-content: center;
    gap: 8px;
  }

  & &__sticker {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-height: 56px;
    padding: 0 11px;
    border: 0;
    border-radius: 12px;
    background: $cream;
    box-shadow: 0 0 0 1px rgba($terracotta, 0.33);
    color: $terracotta;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 17px;

    &:disabled {
      opacity: 0.6;
    }

    &:focus-visible {
      outline: 3px solid #fff;
      outline-offset: 2px;
    }
  }

  // Sin foto ni video está disponible pero no compite; con ellos es el protagonista.
  & &__go {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 66px;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: 16px;
    background: #14100dcc;
    box-shadow: inset 0 0 0 1.5px #ffffffa6;
    color: #fff;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 20px;

    &--own {
      background: $cta;
      box-shadow: none;
    }

    &:disabled {
      opacity: 0.55;
    }

    // Mientras arma el video no se apaga: muestra el avance. Con `!important` porque Quasar apaga
    // así todo lo deshabilitado.
    &--building:disabled {
      opacity: 1 !important;
    }

    &:focus-visible {
      outline: 3px solid #fff;
      outline-offset: 2px;
    }
  }

  &__fill {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    background: $cta-deep;
  }

  &__go-label {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  &__pickup {
    position: absolute;
    top: 50%;
    right: 12px;
    display: flex;
    transform: translateY(-50%);
  }

  &__file {
    display: none;
  }
}

// En los teléfonos más angostos «Sticker» pone el ícono arriba: así la cuenta entra en un renglón.
@media (max-width: 340px) {
  .share .share__row {
    gap: 6px;
  }

  .share .share__sticker {
    flex-direction: column;
    gap: 2px;
    padding: 0 7px;
  }
}

// «✓ sumado» es más ancho que «✦ +2»: en pantalla angosta tapaba el final de «Compartir».
@media (max-width: 374px) {
  .share .share__go--got .share__go-label {
    margin-right: 60px;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .share__fill {
    transition: width 0.25s ease;
  }

  .share .share__go--beat {
    animation: share-beat 0.5s ease-out;
  }

  @keyframes share-beat {
    40% {
      scale: 1.035;
    }
  }
}
</style>
