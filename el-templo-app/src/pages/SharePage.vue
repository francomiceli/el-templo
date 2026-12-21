<template>
  <div class="share" role="dialog" aria-modal="true" :aria-label="SHARE_COPY.title">
    <header class="share__bar">
      <button
        class="share__x"
        type="button"
        :aria-label="SHARE_COPY.close"
        data-testid="share-close"
        @click="leave"
      >
        <q-icon name="close" size="24px" />
      </button>
      <h1 class="share__title">{{ SHARE_COPY.title }}</h1>
    </header>

    <!-- Preparando el contexto (o saliendo, si el alumno no puede compartir). -->
    <div v-if="phase === 'loading'" class="share__center" role="status">
      <q-spinner color="white" size="36px" />
    </div>

    <!-- Sin conexión o el servidor no respondió: se puede reintentar sin salir. -->
    <div v-else-if="phase === 'error'" class="share__center" role="alert">
      <p class="share__msg">{{ SHARE_COPY.contextError }}</p>
      <button class="share__plain" type="button" @click="loadContext">
        {{ SHARE_COPY.retry }}
      </button>
    </div>

    <template v-else>
      <!-- La pieza, tal como va a salir. El tamaño sale solo de CSS (nada de medir el layout). -->
      <div class="share__stage">
        <div class="share__frame">
          <img
            v-if="imageUrl"
            class="share__img"
            :class="{ 'share__img--stale': composing }"
            :src="imageUrl"
            :alt="SHARE_COPY.pieceAlt"
          />
          <div v-if="composing" class="share__spin" role="status" aria-live="polite">
            <q-spinner color="white" size="34px" />
          </div>
          <div v-else-if="composeFailed" class="share__spin" role="alert">
            <p class="share__msg">{{ SHARE_COPY.composeError }}</p>
            <button class="share__plain" type="button" @click="rebuild">
              {{ SHARE_COPY.retry }}
            </button>
            <!-- Sin imagen no se pierde la invitación: el texto con el link sale igual. -->
            <button
              v-if="context?.shareUrl"
              class="share__plain"
              type="button"
              :disabled="sharing"
              data-testid="share-link-only"
              @click="onShareLink"
            >
              {{ SHARE_COPY.shareLinkOnly }}
            </button>
          </div>
          <!-- Marca de que la pieza lleva video: ícono y duración (tope 0:30). Solo decora. -->
          <div
            v-if="videoState.video.value"
            class="share__badge"
            aria-hidden="true"
            data-testid="share-video-badge"
          >
            <q-icon name="play_arrow" size="16px" />
            {{ videoDuration }}
          </div>
        </div>
      </div>

      <div class="share__tray">
        <div class="share__chips">
          <button
            v-if="allowsPhoto"
            class="share__chip"
            type="button"
            :disabled="photoState.picking.value || sharing"
            :aria-expanded="photoState.isNative ? pickerOpen : undefined"
            data-testid="share-photo"
            @click="onPhotoChip"
          >
            <q-icon name="photo_camera" size="16px" />
            {{ photoState.photo.value ? SHARE_COPY.changePhoto : SHARE_COPY.addPhoto }}
          </button>
          <button
            v-if="allowsPhoto && photoState.photo.value"
            class="share__chip"
            type="button"
            :disabled="photoState.picking.value || sharing"
            data-testid="share-remove-photo"
            @click="photoState.clear()"
          >
            <q-icon name="close" size="16px" />
            {{ SHARE_COPY.removePhoto }}
          </button>
          <button
            v-if="allowsVideoHere"
            class="share__chip"
            type="button"
            :disabled="videoBusy"
            :aria-expanded="videoPickerOpen"
            data-testid="share-video"
            @click="onVideoChip"
          >
            <q-icon name="videocam" size="16px" />
            {{ videoState.video.value ? SHARE_COPY.changeVideo : SHARE_COPY.addVideo }}
          </button>
          <button
            v-if="allowsVideoHere && videoState.video.value"
            class="share__chip"
            type="button"
            :disabled="videoBusy"
            data-testid="share-remove-video"
            @click="videoState.clear()"
          >
            <q-icon name="close" size="16px" />
            {{ SHARE_COPY.removeVideo }}
          </button>
          <button
            v-if="context?.code"
            class="share__chip"
            type="button"
            role="switch"
            :aria-checked="withCode"
            :disabled="sharing"
            data-testid="share-code-switch"
            @click="withCode = !withCode"
          >
            {{ SHARE_COPY.showCode }}
            <span
              class="share__sw"
              :class="{ 'share__sw--on': withCode }"
              aria-hidden="true"
            ></span>
          </button>
        </div>

        <!-- Sin foto, el fondo es un relieve a elegir. Con foto la foto ocupa toda la pieza: no se muestra. -->
        <div
          v-if="!photoState.photo.value"
          v-show="!videoState.video.value"
          class="share__chips"
          role="group"
          :aria-label="SHARE_COPY.reliefGroup"
        >
          <button
            v-for="id in PIECE_RELIEF_IDS"
            :key="id"
            class="share__chip"
            :class="{ 'share__chip--on': relief === id }"
            type="button"
            :aria-pressed="relief === id"
            :disabled="sharing"
            :data-testid="'share-relief-' + id"
            @click="chooseRelief(id)"
          >
            {{ PIECE_RELIEFS[id].label }}
          </button>
        </div>

        <!-- Nativo: la cámara o la galería, sin menús flotantes (quedarían detrás de esta pantalla). -->
        <div
          v-if="allowsPhoto && pickerOpen && photoState.isNative"
          class="share__chips"
          role="group"
        >
          <button class="share__chip" type="button" @click="pickPhoto('camera')">
            <q-icon name="photo_camera" size="16px" />
            {{ SHARE_COPY.fromCamera }}
          </button>
          <button class="share__chip" type="button" @click="pickPhoto('gallery')">
            <q-icon name="photo_library" size="16px" />
            {{ SHARE_COPY.fromGallery }}
          </button>
        </div>
        <input
          v-if="allowsPhoto && !photoState.isNative"
          ref="fileInput"
          class="share__file"
          type="file"
          accept="image/*"
          tabindex="-1"
          aria-hidden="true"
          @change="onFileChange"
        />

        <!-- Video (solo en la app instalada): grabar o elegir de la galería, sin menús flotantes. -->
        <template v-if="allowsVideoHere && videoPickerOpen">
          <div class="share__chips" role="group">
            <button
              class="share__chip"
              type="button"
              data-testid="share-video-record"
              @click="pickVideo('camera')"
            >
              <q-icon name="videocam" size="16px" />
              {{ SHARE_COPY.videoRecord }}
            </button>
            <button
              class="share__chip"
              type="button"
              data-testid="share-video-gallery"
              @click="pickVideo('gallery')"
            >
              <q-icon name="video_library" size="16px" />
              {{ SHARE_COPY.videoGallery }}
            </button>
          </div>
          <p class="share__small">{{ SHARE_COPY.videoHint }}</p>
        </template>

        <p v-if="photoState.error.value" class="share__small share__small--err" role="alert">
          {{ photoState.error.value }}
        </p>

        <!-- Sketch 062: «Etiquetá o mencioná a @cuenta», fijo y sin paso extra antes del menú. -->
        <ShareTagBand v-if="tagHandleOf" :handle="tagHandleOf" :disabled="sharing" />

        <!-- Mientras se arma el video: avance y salida. Es un panel de la página, no un diálogo. -->
        <div
          v-if="videoState.building.value"
          class="share__building"
          role="status"
          aria-live="polite"
          data-testid="share-video-building"
        >
          <p class="share__msg">{{ SHARE_COPY.videoBuilding }} {{ videoState.percent.value }}%</p>
          <div class="share__bar-track" aria-hidden="true">
            <div class="share__bar-fill" :style="{ width: videoState.percent.value + '%' }"></div>
          </div>
          <p class="share__small">{{ SHARE_COPY.videoBuildingHint }}</p>
          <button
            class="share__plain"
            type="button"
            data-testid="share-video-cancel"
            @click="videoState.cancelBuild()"
          >
            {{ SHARE_COPY.videoCancel }}
          </button>
        </div>

        <!-- Avisos de lo que pasó al compartir. Van acá y no en un toast: este panel va por encima. -->
        <p
          v-if="notice"
          class="share__small"
          :class="{ 'share__small--err': notice.tone === 'error' }"
          :role="notice.tone === 'error' ? 'alert' : 'status'"
        >
          {{ notice.text }}
          <button
            v-if="notice.tone === 'error' && notice.retry !== false"
            class="share__inline"
            type="button"
            @click="onShare"
          >
            {{ SHARE_COPY.retry }}
          </button>
        </p>

        <div class="share__go-wrap">
          <button
            class="share__go"
            type="button"
            :disabled="!imageBlob || composing || sharing || videoBusy"
            :aria-busy="sharing"
            data-testid="share-go"
            @click="onShare"
          >
            <q-spinner v-if="sharing" size="18px" />
            <q-icon v-else name="ios_share" size="20px" />
            {{ SHARE_COPY.button }}
          </button>
          <AuraPickup
            v-if="showPickup"
            class="share__pickup"
            :amount="pickupAmount"
            :got="auraGot"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { copyWithFallback } from 'src/utils/clipboard'
import { useUserStore } from 'src/stores/useUserStore'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import { composePieceCard, composePieceSticker } from 'src/modules/share/compose-piece-card'
import {
  DEFAULT_PIECE_RELIEF,
  PIECE_RELIEF_IDS,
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
import { useSharePhoto } from 'src/modules/share/useSharePhoto'
import { useShareVideo } from 'src/modules/share/useShareVideo'
import { allowsVideo } from 'src/modules/share/video-types'
import {
  claimRestoredPhoto,
  claimRestoredVideo,
  clearResumePoint,
  saveResumePoint,
} from 'src/modules/share/share-resume'
import { useShareReliefStorage } from 'src/composables/useShareReliefStorage'
import type { ShareContext } from 'src/modules/share/types'
import AuraPickup from 'src/modules/share/components/AuraPickup.vue'

// Fase 223 (plan 12, D-29, D-31, D-33, D-35): la pantalla de compartir, una sola para cualquier
// pieza. Llega con una pieza cargada en `useSharePieceStore` (ruta `compartir`). Un único botón
// "Compartir" abre el menú del teléfono; no hay botones por canal ni se abre ninguna red social
// directo. La imagen se arma una vez por cambio real (foto, interruptor del código o relieve).
// Fase 225.1: la imagen sale del generador nuevo (el formato del resumen del año), no del de la 223.
// Con foto, la foto ocupa toda la pieza; sin foto, el fondo es un relieve a elegir (D-02). Abre con
// el último que eligió el alumno en ese teléfono, o con el primero de la lista (D-03).

const log = createLogger('SharePage')
const router = useRouter()
const userStore = useUserStore()
const pieceStore = useSharePieceStore()
const photoState = useSharePhoto()
const videoState = useShareVideo()
const reliefStorage = useShareReliefStorage()

/** La pieza se toma una sola vez: `pending` se limpia al salir, la pantalla no depende de él. */
const piece = pieceStore.pending

interface Notice {
  tone: 'info' | 'error'
  text: string
  /** `false` oculta «Reintentar» (un aviso del selector de video no tiene nada que reintentar al compartir). */
  retry?: boolean
}

const phase = ref<'loading' | 'ready' | 'error'>('loading')
const context = ref<ShareContext | null>(null)
const withCode = ref(true) // D-14: prendido por defecto, no se guarda en ningún lado
const relief = ref<PieceRelief>(DEFAULT_PIECE_RELIEF) // D-03: se carga del teléfono antes del primer armado
const imageBlob = shallowRef<Blob | null>(null)
const imageUrl = ref<string | null>(null)
const composing = ref(false)
const composeFailed = ref(false)
const sharing = ref(false)
const notice = ref<Notice | null>(null)
const pickerOpen = ref(false)
const videoPickerOpen = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
/** El Aura de la pieza se consume con el primer compartido de verdad (reemplaza D-31, 2026-12-12). */
const auraTapped = ref(false)
const auraGot = ref(false)

/** Descarta el resultado de un armado viejo que termina después de uno nuevo. */
let turn = 0
/** Pasó `onBeforeUnmount`: nada que llegue tarde escribe estado. */
let disposed = false
let openedSent = false

// Fase 226: la hazaña no lleva foto, la moneda es la protagonista (decisión del planificador, a
// confirmar en el UAT). Sin foto no hay chips de foto ni selector: quedan el relieve y el código.
const allowsPhoto = computed(() => piece?.key.kind !== 'achievement')
// Fase 229: video solo en la app instalada y en invitación, semana o mes (no hazañas ni el año).
const allowsVideoHere = computed(
  () => videoState.supported && piece !== null && allowsVideo(piece.key.kind),
)
const videoBusy = computed(
  () => videoState.picking.value || videoState.building.value || sharing.value,
)
const videoDuration = computed(() => {
  const total = Math.floor(Math.min(videoState.video.value?.durationMs ?? 0, 30000) / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
})
const tagHandleOf = computed(() => tagHandle(context.value?.instagramHandle ?? null))
const offer = computed(() => context.value?.auraOffer ?? null)
const showPickup = computed(() => auraGot.value || ((offer.value ?? 0) > 0 && !auraTapped.value))
const pickupAmount = computed(() => offer.value ?? 0)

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

// ── La imagen ────────────────────────────────────────────────────────────────

/** Suelta la URL de objeto actual (revokeObjectURL) para no dejar la imagen viva en memoria. */
function releaseImageUrl(): void {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value)
  imageUrl.value = null
}

function setImage(next: Blob | null): void {
  releaseImageUrl()
  imageBlob.value = next
  imageUrl.value = next ? URL.createObjectURL(next) : null
}

async function rebuild(): Promise<void> {
  const ctx = context.value
  if (!piece || !ctx || disposed) return
  const myTurn = ++turn
  composing.value = true
  composeFailed.value = false
  try {
    const spec = buildPieceSpec(piece, ctx, withCode.value)
    const blob = await composePieceCard(pieceCardOf(spec), spec.invite, {
      photo: photoState.photo.value ?? videoState.poster.value,
      relief: relief.value,
    })
    if (disposed || myTurn !== turn) return
    setImage(blob)
  } catch (err: unknown) {
    if (disposed || myTurn !== turn) return
    log.error('No se pudo armar la pieza', { message: err instanceof Error ? err.message : '' })
    // La imagen vieja ya no coincide con lo que el alumno pidió: no se puede compartir.
    setImage(null)
    composeFailed.value = true
  } finally {
    if (!disposed && myTurn === turn) composing.value = false
  }
}

// Una sola vez por cambio real: foto nueva, interruptor del código o relieve.
watch([photoState.photo, withCode, relief], () => {
  void rebuild()
})
// El cuadro del video también es la pieza: al cambiar, se vuelve a armar.
watch(videoState.poster, () => {
  void rebuild()
})

// Foto y video son excluyentes: el último que se elige deja al otro afuera.
watch(videoState.video, (picked) => {
  if (picked === null) return
  notice.value = null
  photoState.clear()
})
watch(photoState.photo, (photo) => {
  if (photo !== null) videoState.clear()
})
// Los avisos del video salen en la misma caja que los del resto de la pantalla.
watch(videoState.notice, (next) => {
  if (next) notice.value = { ...next, retry: videoState.video.value !== null }
})

/** Elegir el fondo que ya está puesto no recompone nada; el elegido queda guardado en el teléfono. */
function chooseRelief(id: PieceRelief): void {
  if (id === relief.value || sharing.value) return
  relief.value = id
  void reliefStorage.save(id)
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
    const [loaded, savedRelief] = await Promise.all([
      fetchShareContext(piece.key),
      reliefStorage.load(),
    ])
    if (disposed) return
    if (!loaded.eligible) {
      // Menores: no llegan a esta pantalla; si entran por un link directo, se los saca sin mostrar nada.
      leave()
      return
    }
    // El watch corre al cambiar `relief`: se asigna mientras todavía no hay contexto (`rebuild` no
    // arma sin él) y se espera a que ese aviso pase, así el primer armado es el explícito de abajo
    // y no hay uno extra con el relieve por defecto ni otro con el guardado.
    relief.value = savedRelief
    await nextTick()
    if (disposed) return
    context.value = loaded
    phase.value = 'ready'
    sendOpened()
    await rebuild()
  } catch (err: unknown) {
    if (disposed) return
    log.warn('No se pudo pedir el contexto de compartir', {
      message: err instanceof Error ? err.message : String(err),
    })
    phase.value = 'error'
  }
}

// ── La foto ──────────────────────────────────────────────────────────────────

function onPhotoChip(): void {
  if (photoState.isNative) {
    videoPickerOpen.value = false
    pickerOpen.value = !pickerOpen.value
    return
  }
  fileInput.value?.click()
}

/** Un segundo toque mientras se abre la cámara no entra: borraría lo anotado para volver. */
let choosingPhoto = false

/**
 * El teléfono puede cerrar la app mientras la cámara o la galería están abiertas y abrirla de cero
 * al terminar. Antes de salir se anota qué pieza está en pantalla (nunca la foto) para volver acá;
 * si la foto vuelve normalmente, lo anotado se borra.
 */
async function pickPhoto(source: 'camera' | 'gallery'): Promise<void> {
  pickerOpen.value = false
  if (!piece || choosingPhoto) return
  choosingPhoto = true
  try {
    await saveResumePoint(piece, source === 'camera' ? 'camera' : 'photos')
    if (source === 'camera') await photoState.pickFromCamera()
    else await photoState.pickFromGallery()
  } finally {
    choosingPhoto = false
    await clearResumePoint()
  }
}

// ── El video ─────────────────────────────────────────────────────────────────

function onVideoChip(): void {
  pickerOpen.value = false
  videoPickerOpen.value = !videoPickerOpen.value
}

/** Un segundo toque mientras se abre la cámara o la galería no entra. */
let choosingVideo = false

/** Punto de retorno por si el teléfono cierra la app con la cámara o la galería abiertas. */
async function rememberVideo(source: 'camera' | 'gallery'): Promise<void> {
  if (piece) await saveResumePoint(piece, source === 'camera' ? 'video-camera' : 'video-gallery')
}

async function pickVideo(source: 'camera' | 'gallery'): Promise<void> {
  videoPickerOpen.value = false
  if (!piece || choosingVideo) return
  choosingVideo = true
  try {
    await rememberVideo(source)
    if (source === 'camera') await videoState.record()
    else await videoState.pickFromGallery()
  } finally {
    choosingVideo = false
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

function onFileChange(ev: Event): void {
  const input = ev.target
  if (!(input instanceof HTMLInputElement)) return
  const file = input.files?.[0]
  // Para poder elegir la misma foto otra vez.
  input.value = ''
  if (file) void photoState.pickFromFile(file)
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
  const blob = imageBlob.value
  const ctx = context.value
  // `sharing` se pone antes de cualquier espera: un doble toque no abre dos menús ni manda dos eventos.
  if (!piece || !ctx || !blob || sharing.value || composing.value) return
  sharing.value = true
  notice.value = null
  const text = shareText(piece.content.messageLead, ctx.shareUrl, inviteForText(ctx))
  try {
    if (videoState.video.value !== null) {
      await shareVideoPiece(ctx, text)
      return
    }
    // Con qué sale la pieza, para los informes: la foto propia o el fondo elegido (la imagen no viaja).
    const withPhoto = allowsPhoto.value && photoState.photo.value !== null
    const look: ShareLook = withPhoto
      ? { media: 'photo' }
      : { media: 'none', background: relief.value }
    const { outcome, auraAwarded, rejected } = await runShare({ key: piece.key, blob, text, look })
    if (disposed) return
    // Cerrar el menú sin elegir nada, la descarga o el fallo no cuentan como compartido.
    if (outcome.kind === 'shared') applyShareResult(auraAwarded)
    notice.value = periodClosedNotice(rejected)
    if (outcome.kind === 'downloaded') {
      // Último respaldo: el menú no se pudo abrir. El link no se pierde: queda copiado.
      const copied = await copyWithFallback(text)
      if (disposed) return
      notice.value = {
        tone: 'info',
        text: copied ? SHARE_COPY.downloaded : SHARE_COPY.downloadedNoLink,
      }
    } else if (outcome.kind === 'failed') {
      notice.value = { tone: 'error', text: SHARE_COPY.shareFailed }
    }
    // `canceled` y `shared` (con o sin imagen): no se muestra nada.
  } catch (err: unknown) {
    // `runShare` no lanza; esto es solo una red de seguridad para no dejar la pantalla colgada.
    log.error('Falló el flujo de compartir', { message: err instanceof Error ? err.message : '' })
    if (!disposed) notice.value = { tone: 'error', text: SHARE_COPY.shareFailed }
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
    if (!disposed) notice.value = { tone: 'error', text: SHARE_COPY.videoFailed }
    return
  }
  if (disposed) return
  // Si el teléfono cierra la app en medio del armado, al reabrir se avisa y se vuelve acá.
  await saveResumePoint(piece, 'video-export')
  const built = await videoState.build(sticker)
  await clearResumePoint()
  if (disposed || built === null) return
  const sent = await runShareVideo({ key: piece.key, uri: built.uri, text })
  if (disposed) return
  if (sent.outcome.kind === 'shared') applyShareResult(sent.auraAwarded)
  notice.value = periodClosedNotice(sent.rejected)
  if (sent.outcome.kind === 'failed') {
    notice.value = { tone: 'error', text: SHARE_COPY.videoShareFailed }
  }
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
  notice.value = null
  const text = shareText(piece.content.messageLead, ctx.shareUrl, inviteForText(ctx))
  try {
    const { outcome, auraAwarded, rejected } = await runShareLink({ key: piece.key, text })
    if (disposed) return
    // Cerrar el menú sin elegir nada, la descarga o el fallo no cuentan como compartido.
    if (outcome.kind === 'shared') applyShareResult(auraAwarded)
    notice.value = periodClosedNotice(rejected)
    if (outcome.kind === 'failed') {
      const copied = await copyWithFallback(text)
      if (disposed) return
      notice.value = {
        tone: 'info',
        text: copied ? SHARE_COPY.linkCopied : SHARE_COPY.linkShareFailed,
      }
    }
  } catch (err: unknown) {
    log.error('Falló el compartir solo el link', {
      message: err instanceof Error ? err.message : '',
    })
    if (!disposed) notice.value = { tone: 'info', text: SHARE_COPY.linkShareFailed }
  } finally {
    if (!disposed) sharing.value = false
  }
}

// ── Ciclo de vida ────────────────────────────────────────────────────────────

onMounted(() => {
  if (!piece) {
    void router.replace('/')
    return
  }
  void loadContext()
})

onBeforeUnmount(() => {
  disposed = true
  turn++
  stopRestoredPhoto()
  stopRestoredVideo()
  releaseImageUrl()
  photoState.cleanup()
  videoState.cleanup()
  pieceStore.clear()
  // Al salir de la pantalla no queda nada anotado para volver.
  void clearResumePoint()
})
</script>

<style scoped lang="scss">
$bg: #14100d;
$cream: #fbf3e6;
$terracotta: #7e4529;

.share {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  background: $bg;
  color: #fff;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  font-family: 'Geologica', sans-serif;

  &__bar {
    position: relative;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 54px;
  }

  &__x {
    position: absolute;
    left: 4px;
    top: 5px;
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: none;
    color: #fff;
    cursor: pointer;
  }

  &__title {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 15px;
    line-height: 1;
    color: #fff;
  }

  &__center {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 0 24px;
    text-align: center;
  }

  &__msg {
    margin: 0;
    font-size: 14px;
    line-height: 1.4;
    color: rgba(255, 255, 255, 0.85);
  }

  &__plain {
    min-height: 44px;
    padding: 0 16px;
    border: 0;
    background: none;
    color: $cream;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 14px;
    text-decoration: underline;
    cursor: pointer;
  }

  // La pieza ocupa lo que sobra; su tamaño lo resuelve solo CSS (flex + aspect-ratio).
  &__stage {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4px 24px 10px;
  }

  &__frame {
    position: relative;
    height: 100%;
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

    &--stale {
      opacity: 0.45;
    }
  }

  &__spin {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 0 20px;
    text-align: center;
  }

  &__tray {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 0 16px 16px;
  }

  &__chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  &__chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 14px;
    border-radius: 17px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
    font-family: 'Geologica', sans-serif;
    font-weight: 500;
    font-size: 12.5px;
    cursor: pointer;

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }

    &:focus-visible {
      outline: 2px solid $cream;
      outline-offset: 2px;
    }

    // El fondo elegido: la misma familia del interruptor prendido.
    &--on {
      background: $cream;
      border-color: $cream;
      color: $terracotta;
      font-weight: 700;
    }
  }

  &__sw {
    position: relative;
    width: 28px;
    height: 16px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.28);

    &::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #fff;
    }

    &--on {
      background: $cream;

      &::after {
        left: 14px;
        background: $terracotta;
      }
    }
  }

  &__file {
    display: none;
  }

  &__small {
    margin: 0;
    max-width: 360px;
    font-size: 12.5px;
    line-height: 1.4;
    text-align: center;
    color: rgba(255, 255, 255, 0.72);

    &--err {
      color: #f1b9a6;
    }
  }

  &__inline {
    border: 0;
    background: none;
    padding: 0 2px;
    color: $cream;
    font-weight: 700;
    font-size: 12.5px;
    text-decoration: underline;
    cursor: pointer;
  }

  &__go-wrap {
    position: relative;
    width: 100%;
    max-width: 480px;
  }

  &__go {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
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

    &:disabled {
      opacity: 0.55;
      cursor: default;
    }
  }

  &__badge {
    position: absolute;
    top: 10px;
    right: 10px;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 3px 9px 3px 5px;
    border-radius: 12px;
    background: rgba(20, 16, 13, 0.7);
    color: $cream;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 12px;
  }

  &__building {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 100%;
    max-width: 360px;
  }

  &__bar-track {
    width: 100%;
    height: 6px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.18);
    overflow: hidden;
  }

  &__bar-fill {
    height: 100%;
    border-radius: 3px;
    background: $cream;
    transition: width 0.25s ease;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  &__pickup {
    position: absolute;
    top: -13px;
    right: 14px;
  }
}
</style>
