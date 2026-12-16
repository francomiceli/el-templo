import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { api } from 'src/boot/axios'
import { createLogger } from 'src/utils/logger'
import type { SplashPiece } from 'src/modules/share/types'
import { caminoChapter } from 'src/modules/camino/camino-content'

const log = createLogger('useAvisosStore')

export type PromptDestinationType = 'app_section' | 'whatsapp_sales'

export interface PromptDestination {
  type: PromptDestinationType
  section: string | null
  route: string
  whatsappText: string | null
}

export interface PromptAviso {
  id: number
  /** `code` de sistema (ej. `card_improvement`) o `null` para un aviso libre (`kind: 'custom'`). */
  code: string | null
  title: string
  body: string
  buttonText: string
  destination: PromptDestination
  whatsappNumber?: string | null
}

/** La clase pendiente de puntuar (D-A3): sin identidad del profe. */
export interface PendingRatingPrompt {
  sessionDate: string
  branchId: number
  scheduleId: number
  activityName: string
  dayOfWeek: number
}

/** Unión discriminada por `kind` — a lo sumo UN pop-up por apertura (D-06/D-07). */
export type PromptResult =
  | { kind: 'plan_expiry'; aviso: PromptAviso; daysRemaining: number }
  | { kind: 'aviso'; aviso: PromptAviso }
  | { kind: 'rating'; aviso: PromptAviso; pending: PendingRatingPrompt }
  | { kind: 'improvement'; aviso: PromptAviso }
  // Fase 223 (D-09): pieza lista para compartir. NO trae `aviso`: no se reporta con `reportEvent`.
  // Fase 227 (D-05, A3): `pieces` es la tanda completa; un servidor viejo solo manda `piece`.
  | { kind: 'share_piece'; piece: SplashPiece; pieces?: SplashPiece[] }
  // Fase 228 (T-11): un ping pong de Tu camino (II a VII). NO trae `aviso`: no se reporta con `reportEvent`;
  // el servidor ya lo marcó como ofrecido al devolverlo. Solo llega si el pedido manda `camino: 2`.
  | { kind: 'camino_step'; step: number }
  | null

/** Lo que llega del servidor: puede traer un `kind` que esta versión de la app no conoce. */
interface PromptResponse {
  prompt: PromptResult | { kind: string } | null
}

const KNOWN_PROMPT_KINDS: readonly string[] = [
  'plan_expiry',
  'aviso',
  'rating',
  'improvement',
  'share_piece',
  'camino_step',
]

/** Un tipo de pop-up desconocido (servidor más nuevo que la app) se trata como "sin pop-up". */
function isKnownPrompt(value: PromptResponse['prompt']): value is NonNullable<PromptResult> {
  return value !== null && typeof value === 'object' && KNOWN_PROMPT_KINDS.includes(value.kind)
}

/** Fase 228 (F9): un `camino_step` solo vale con un paso entero de 2 a 7 que tiene capítulo. */
function isValidCaminoStep(value: unknown): boolean {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 2 &&
    value <= 7 &&
    caminoChapter(value) !== null
  )
}

interface TarjetasResponse {
  tarjetas: PromptAviso[]
}

type AvisoEventType = 'shown' | 'dismissed' | 'clicked'

/**
 * Fase 193 (D-06/D-07/D-11): store del pop-up por apertura. La app deja de
 * arbitrar — `evaluate()` pide a `GET /communications/me/prompt` el ÚNICO
 * aviso que corresponde mostrar hoy (ya arbitrado server-side por prioridad,
 * frecuencia, alcance y vigencia) y los diálogos globales de `MainLayout`
 * se alimentan de acá vía los getters `isPlanExpiry`/`isAviso`/`isRating`/
 * `isImprovement` (más `isSharePiece`, la pieza para compartir de la fase 223,
 * D-09, que no tiene `aviso` y no usa `reportEvent`: la app manda el evento
 * `presented` de compartir al mostrarla). Un fallo de red nunca puede romper la pantalla: se traga
 * y se loguea, sin pop-up para esta apertura.
 */
// Deploy 2026-09-04: el build de la app de la 193 quedó sin publicar por un
// test roto en la API (paths-filter usa event.before), este toque lo fuerza.
export const useAvisosStore = defineStore('avisos', () => {
  const prompt = ref<PromptResult>(null)
  const evaluated = ref(false)
  const loading = ref(false)

  // D-15b: tarjetas del carrusel de Mi Templo — las 4 fijas (code de
  // sistema) más las libres del admin, ya ordenadas por sortOrder,id por
  // el server. `tarjetasLoaded` sigue el mismo criterio que `evaluated`
  // (una sola llamada por apertura, marcado ANTES del primer await).
  const tarjetas = ref<PromptAviso[]>([])
  const tarjetasLoaded = ref(false)
  // Fase 203 (D-02/D-07): `tarjetasLoaded` es "pedido" (se prende ANTES del
  // await). `tarjetasSettled` es "respondió" (2xx o error fail-open) y
  // `tarjetasOk` distingue vacío (true) de falló (false). Ambos se bajan en
  // `reset()` y una respuesta de antes de un `reset()` no los toca.
  const tarjetasSettled = ref(false)
  const tarjetasOk = ref<boolean | null>(null)
  let tarjetasGeneration = 0

  const isPlanExpiry = computed(() => prompt.value?.kind === 'plan_expiry')
  const isAviso = computed(() => prompt.value?.kind === 'aviso')
  const isRating = computed(() => prompt.value?.kind === 'rating')
  const isImprovement = computed(() => prompt.value?.kind === 'improvement')
  const isSharePiece = computed(() => prompt.value?.kind === 'share_piece')
  const sharePiece = computed<SplashPiece | null>(() =>
    prompt.value?.kind === 'share_piece' ? prompt.value.piece : null,
  )
  // Fase 227 (D-05, A3): la tanda de avisos. Lee `pieces ?? [piece]`: una API vieja no manda `pieces`
  // (o la manda vacía) y la tanda es de una sola pieza. Cualquier otro aviso no tiene tanda.
  const sharePieces = computed<SplashPiece[]>(() => {
    const current = prompt.value
    if (current?.kind !== 'share_piece') return []
    const pieces = current.pieces
    return Array.isArray(pieces) && pieces.length > 0 ? pieces : [current.piece]
  })

  /** Las 4 tarjetas fijas se identifican por su `code` de sistema (`card_*`). */
  function tarjetaByCode(code: string): PromptAviso | null {
    return tarjetas.value.find((t) => t.code === code) ?? null
  }

  /** Tarjetas libres del admin (`code: null`), en el orden que ya viene del server. */
  const tarjetasLibres = computed(() => tarjetas.value.filter((t) => t.code === null))

  /**
   * Pide el pop-up que toca hoy. Solo llama al endpoint UNA vez por apertura
   * (marca `evaluated` de forma síncrona antes del primer `await`, así
   * llamadas concurrentes/repetidas dentro de la misma apertura no duplican
   * el fetch). Si vino un aviso, reporta `shown` de inmediato (L3: la
   * frecuencia `once`/`every_n_days` depende de que ese evento quede
   * registrado apenas se muestra, no al cerrarlo).
   */
  async function evaluate(): Promise<void> {
    if (evaluated.value) return
    evaluated.value = true
    loading.value = true
    try {
      // `pieces: 1` le dice al servidor que esta app sabe presentar una pieza lista (D-09).
      // `camino: 2` = esta app sabe abrir un ping pong, fase 228 T-03; una API vieja descarta el parámetro.
      const { data } = await api.get<PromptResponse>('/communications/me/prompt', {
        params: { pieces: 1, camino: 2 },
      })
      const received = data.prompt
      if (!isKnownPrompt(received)) {
        prompt.value = null
        if (received) log.warn('Unknown prompt kind ignored', { kind: received.kind })
        return
      }
      // Fase 228 (F9): un ping pong con un paso raro se trata como un kind desconocido: sin pop-up.
      if (received.kind === 'camino_step' && !isValidCaminoStep(received.step)) {
        prompt.value = null
        log.warn('Invalid camino_step ignored', { step: received.step })
        return
      }
      prompt.value = received
      // La pieza para compartir y el ping pong no tienen aviso: no se reportan con `reportEvent`.
      if (received.kind !== 'share_piece' && received.kind !== 'camino_step') {
        await reportEvent(received.aviso.id, 'shown')
      }
    } catch (err: unknown) {
      prompt.value = null
      log.error('Failed to evaluate prompt', {
        error: err instanceof Error ? err.message : String(err),
      })
    } finally {
      loading.value = false
    }
  }

  /**
   * Pide las tarjetas del carrusel (D-15b). Sin frecuencia por socio: el
   * carrusel se ve en cada apertura, así que a diferencia de `evaluate()`
   * NO reporta `shown` (D-19: las tarjetas miden solo clics). Fail-open: un
   * error de red deja `tarjetas` vacío — las 4 fijas siguen visibles en el
   * carrusel con su copy hardcodeado de fallback (MiTemplo.vue/los 4
   * componentes), nunca un carrusel roto.
   */
  async function loadTarjetas(): Promise<void> {
    if (tarjetasLoaded.value) return
    tarjetasLoaded.value = true
    const mine = tarjetasGeneration
    let ok = false
    try {
      const { data } = await api.get<TarjetasResponse>('/communications/me/tarjetas')
      // Tras un reset() (logout) la respuesta del socio anterior no escribe nada: ni tarjetas, ni flags.
      if (mine !== tarjetasGeneration) return
      tarjetas.value = data.tarjetas
      ok = true
    } catch (err: unknown) {
      log.error('Failed to load tarjetas', {
        error: err instanceof Error ? err.message : String(err),
      })
      if (mine !== tarjetasGeneration) return
      tarjetas.value = []
    }
    if (mine !== tarjetasGeneration) return
    tarjetasOk.value = ok
    tarjetasSettled.value = true
  }

  async function reportEvent(avisoId: number, type: AvisoEventType): Promise<void> {
    try {
      await api.post(`/communications/me/avisos/${avisoId}/event`, { type })
    } catch (err: unknown) {
      log.error('Failed to report aviso event', {
        avisoId,
        type,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  function reportDismissed(avisoId: number): Promise<void> {
    return reportEvent(avisoId, 'dismissed')
  }

  function reportClicked(avisoId: number): Promise<void> {
    return reportEvent(avisoId, 'clicked')
  }

  /**
   * Cierra el pop-up actual SIN tocar nada más: no baja `evaluated` (no hay un segundo pedido en
   * esta apertura) ni borra las tarjetas del carrusel. `reset()` es del cierre de sesión.
   */
  function clearPrompt(): void {
    prompt.value = null
  }

  /** Al desloguear: limpia todo para que la próxima sesión evalúe de cero. */
  function reset(): void {
    prompt.value = null
    evaluated.value = false
    loading.value = false
    tarjetas.value = []
    tarjetasLoaded.value = false
    tarjetasGeneration++
    tarjetasSettled.value = false
    tarjetasOk.value = null
  }

  return {
    prompt,
    evaluated,
    loading,
    tarjetas,
    tarjetasLoaded,
    tarjetasSettled,
    tarjetasOk,
    isPlanExpiry,
    isAviso,
    isRating,
    isImprovement,
    isSharePiece,
    sharePiece,
    sharePieces,
    tarjetasLibres,
    evaluate,
    loadTarjetas,
    tarjetaByCode,
    reportDismissed,
    reportClicked,
    clearPrompt,
    reset,
  }
})
