<!-- Sketch 047 (hallazgo H5 del UAT de Comunidad 2): botón de anotarse a un encuentro, "la ficha que te
     llevás". Un solo elemento que es el botón en reposo y la pastilla salvia al confirmar (por eso no
     cambia de ancho). Lo usan la tarjeta (Mi Templo y Ágora) y la barra de la página para los estados
     `asisto` y `vas`. Presentacional: recibe el estado y avisa con `attend`; NO habla con la API.
     Sin estado de espera: al soltar, la ficha sale y baja la cortina "Sumaste" sin esperar al servidor;
     si el servidor falla (`busy` vuelve a falso y `going` sigue falso) la cortina sube y la ficha vuelve.
     Las fases salen de `nextCtaPhase` (función pura con su tabla de tests). Las animaciones usan solo
     `transform` y `opacity`, y viven dentro de `prefers-reduced-motion: no-preference`: sin movimiento
     quedan las poses (al tocar, el botón pasa directo a "Sumaste ✦N"). Todas las capas decorativas van
     `aria-hidden`: el nombre accesible es `ariaLabel`.
     2026-12-04: con `link` (el admin eligió reemplazar "Voy" por el botón del enlace) el botón se viste como
     el del enlace, claro u oscuro según `link.premium`, con su texto (`label`) y la MISMA ficha de Aura; al
     tocarlo abre el enlace en ese mismo gesto y anota igual que "Voy". -->
<template>
  <button
    ref="root"
    type="button"
    class="enc-cta"
    :class="[
      `enc-cta--${phase}`,
      {
        'enc-cta--wide': wide,
        'enc-cta--aura': hasAura,
        'enc-cta--plain': !hasAura,
        'enc-cta--invite': phase === 'rest' && inviting,
        'enc-cta--link': shownLink !== null,
        'enc-cta--link-light': shownLink !== null && !shownLink.premium,
        'enc-cta--link-premium': shownLink !== null && shownLink.premium,
      },
    ]"
    :style="auraVars"
    :aria-label="ariaLabel"
    :aria-disabled="going ? 'true' : undefined"
    @click.stop="onClick"
  >
    <span class="enc-cta__sq">
      <span class="enc-cta__shadow" aria-hidden="true"></span>
      <span v-if="hasAura" class="enc-cta__ring" aria-hidden="true"></span>
      <span class="enc-cta__body">
        <span class="enc-cta__mat" aria-hidden="true"></span>
        <span class="enc-cta__face" aria-hidden="true">
          <span class="enc-cta__lbl">
            <span class="enc-cta__lbl-text">{{ label }}</span>
            <q-icon v-if="shownLink" class="enc-cta__ext" name="open_in_new" aria-hidden="true" />
          </span>
          <!-- Copia invisible de la ficha: reserva el lugar donde se posa la verdadera. -->
          <span v-if="hasAura" class="enc-cta__slot">
            <span class="enc-cta__tok enc-cta__tok--ghost"
              >+{{ shownAura }}<span class="enc-cta__spark">✦</span></span
            >
          </span>
        </span>
        <span class="enc-cta__curtain" aria-hidden="true">
          <span class="enc-cta__vas">
            <span class="enc-cta__clip">
              <span class="enc-cta__lblv">
                <q-icon name="check_circle" size="18px" />{{ curtainText }}
              </span>
            </span>
            <span v-if="mark > 0" class="enc-cta__clip">
              <span class="enc-cta__earn"
                ><span class="enc-cta__earn-spark">✦</span>{{ mark }}</span
              >
            </span>
          </span>
        </span>
      </span>
      <!-- La ficha visible va FUERA de .body (que recorta) para poder salir por arriba. -->
      <span v-if="hasAura" class="enc-cta__tokpos" aria-hidden="true">
        <span class="enc-cta__tokw">
          <span class="enc-cta__tok-sh"></span>
          <span class="enc-cta__tok"
            >+{{ shownAura }}<span class="enc-cta__spark">✦</span
            ><span class="enc-cta__tok-sheen"></span
          ></span>
        </span>
      </span>
    </span>
  </button>
</template>

<script lang="ts">
// Una sola invitación por encuentro y por sesión: vive a nivel de módulo para sobrevivir a que la
// tarjeta se vuelva a montar (cambiar de pestaña, volver de la página del encuentro).
const invitedEncuentros = new Set<number>()
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ENCUENTROS_COPY } from 'src/constants/encuentros-copy'
import {
  inviteTimes,
  nextCtaPhase,
  type CtaEvent,
  type CtaPhase,
  type EncuentroLink,
} from 'src/utils/encuentro-view'
import { openExternal } from 'src/utils/open-external'
import { prefersReducedMotion } from 'src/utils/reduced-motion'

const props = withDefaults(
  defineProps<{
    /** La palabra que se ve ("Voy"). */
    label: string
    ariaLabel: string
    /** Aura que suma al anotarse; null o 0 = botón sin ficha. */
    aura: number | null
    /** Aura ya ganada, para la marca "✦N" de confirmado. */
    earned: number
    /** El estado del encuentro ya es "vas". */
    going: boolean
    /** Hay un pedido en curso. */
    busy: boolean
    /** Barra de la página: ancho completo y 48 px de alto. */
    wide?: boolean
    /**
     * El botón del enlace que ocupa el lugar de "Voy" (`replacesGoingLinkButton`), o null: botón de siempre.
     * `label` ya trae su texto. Al tocarlo se abre `link.url` y se anota.
     */
    link?: EncuentroLink | null
    /** Permite la invitación (la ficha da un saltito al entrar en pantalla). La barra de la página no la usa. */
    invite?: boolean
    /** Id del encuentro: la invitación se hace una sola vez por encuentro y por sesión. */
    encuentroId?: number | null
  }>(),
  { wide: false, invite: false, encuentroId: null, link: null },
)

const emit = defineEmits<{
  attend: []
  /** Cada cambio de fase: quien lo envuelve (EncuentroAttend) sabe así cuándo terminó el festejo. */
  phase: [phase: CtaPhase]
}>()

/** Con la última chispa: la marca "✦N" entra a los 560 ms y la chispa termina a los 1.230 ms. */
const REWARD_WITH_MARK_MS = 1230
/** Sin marca ("Te sumaste"): la cortina termina a los 460 ms. */
const REWARD_PLAIN_MS = 460
/** La baja (o la falla) dura unos 560 ms. */
const LEAVE_MS = 560
/** Cuánto del botón tiene que verse para que invite. */
const INVITE_VISIBLE_RATIO = 0.6

const root = ref<HTMLButtonElement | null>(null)
const phase = ref<CtaPhase>(props.going ? 'going' : 'rest')
const inviting = ref(false)

/**
 * El Aura de la ficha. Ya anotado la tarjeta deja de traer `aura` (el botón deja de ser "Voy"), pero la
 * ficha tiene que seguir ocupando su lugar mientras dura la confirmación y la baja: si no, el botón se
 * achicaría justo al confirmar. Por eso se recuerda la última y solo se suelta en el reposo. Si se abre la
 * pantalla ya anotado (nunca hubo `aura`), la ficha reserva su lugar con lo ganado: la pastilla mide lo mismo.
 */
const keptAura = ref<number | null>(props.aura)
watch(
  () => props.aura,
  (now) => {
    if (now !== null) keptAura.value = now
  },
)
const shownAura = computed(
  () =>
    props.aura ??
    (phase.value === 'rest' ? null : (keptAura.value ?? (props.earned > 0 ? props.earned : null))),
)
const hasAura = computed(() => shownAura.value !== null && shownAura.value > 0)
/** `--n`: el Aura (mínimo 1) gradúa el rebote y el anillo; `--inv`: cuántas veces invita. */
const auraVars = computed(() =>
  hasAura.value
    ? { '--n': Math.max(shownAura.value ?? 1, 1), '--inv': inviteTimes(shownAura.value ?? 0) }
    : undefined,
)
/**
 * El aspecto de enlace, con la misma regla de la ficha: ya anotado el encuentro deja de traer `link` (el
 * botón del enlace pasa a otro componente), pero mientras dura la confirmación y la baja el botón conserva su
 * aspecto para no cambiar de color debajo de la cortina. Solo se suelta en el reposo.
 */
const keptLink = ref<EncuentroLink | null>(props.link)
watch(
  () => props.link,
  (now) => {
    if (now !== null) keptLink.value = now
  },
)
const shownLink = computed(() => props.link ?? (phase.value === 'rest' ? null : keptLink.value))
/**
 * El número de la marca. Mientras el servidor no respondió, `earned` todavía es 0: se usa el Aura del
 * botón.
 */
const mark = computed(() => (props.earned > 0 ? props.earned : (shownAura.value ?? 0)))
const curtainText = computed(() =>
  mark.value > 0 ? ENCUENTROS_COPY.joinedWithAura : ENCUENTROS_COPY.joined,
)

let timer: ReturnType<typeof setTimeout> | null = null
let animDone = false
let observer: IntersectionObserver | null = null

function clearTimer(): void {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
}

function enter(next: CtaPhase): void {
  if (next === phase.value) return
  clearTimer()
  phase.value = next
  emit('phase', next)
  animDone = false
  inviting.value = false
  if (next !== 'reward' && next !== 'leave') return
  const reduced = prefersReducedMotion()
  const ms = next === 'leave' ? LEAVE_MS : mark.value > 0 ? REWARD_WITH_MARK_MS : REWARD_PLAIN_MS
  timer = setTimeout(onAnimEnd, reduced ? 0 : ms)
}

function dispatch(event: CtaEvent): void {
  enter(nextCtaPhase(phase.value, event, props.going))
}

/** Si al volver al reposo el encuentro ya está anotado (cambió durante la baja), pasa a "anotado". */
function syncGoing(): void {
  if (phase.value === 'rest' && props.going) dispatch('going-on')
}

function onAnimEnd(): void {
  timer = null
  animDone = true
  // El pedido no está en curso y no hubo anotado: nunca llegó a pedirse (otro pedido en vuelo) o
  // falló sin que el aviso de `busy` llegara a verse. Se trata como falla: la ficha vuelve.
  if (phase.value === 'reward' && !props.going && !props.busy) dispatch('request-ended')
  else dispatch('anim-end')
  syncGoing()
}

function onClick(): void {
  if (phase.value !== 'rest' || props.busy || props.going) return
  // Con el enlace en el lugar de "Voy": se abre en este mismo gesto, sin esperar al servidor (si no, el
  // navegador lo toma por una ventana que no pidió el alumno y la bloquea). Si anotarse falla, ya se abrió.
  if (props.link !== null) openExternal(props.link.url)
  dispatch('tap')
  emit('attend')
}

// `going` primero y `busy` después: si llegan en el mismo ciclo, `going` ya está al día cuando se
// decide si el pedido terminó mal.
watch(
  () => props.going,
  (now) => {
    if (!now) dispatch('going-off')
    // Con la animación ya terminada, "confirmó" es lo mismo que el fin de la animación.
    else if (phase.value === 'reward' && animDone) dispatch('anim-end')
    else dispatch('going-on')
  },
)

watch(
  () => props.busy,
  (now, was) => {
    if (was && !now) dispatch('request-ended')
  },
)

function disconnect(): void {
  observer?.disconnect()
  observer = null
}

onMounted(() => {
  const id = props.encuentroId
  if (!props.invite || id === null || props.going || prefersReducedMotion()) return
  if (invitedEncuentros.has(id) || !hasAura.value || inviteTimes(props.aura ?? 0) === 0) return
  if (root.value === null || typeof IntersectionObserver === 'undefined') return
  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      invitedEncuentros.add(id)
      disconnect()
      if (phase.value === 'rest') inviting.value = true
    },
    { threshold: INVITE_VISIBLE_RATIO },
  )
  observer.observe(root.value)
})

onBeforeUnmount(() => {
  disconnect()
  clearTimer()
})
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/brand';
@import 'src/css/premium-card';

// Valores del sketch 047 sin variable propia en la app.
$fillet: #d9bf74; // filete dorado de la ficha (el del contador de Aura)
$ring-glow: rgba(212, 180, 106, 0.7);

.enc-cta {
  // Intensidad según el Aura (`--n`, mínimo 1): rebote 1,02 con Aura 1 y 1,05 con Aura 5; anillo de 0,35 a 0,95.
  --n: 1;
  --inv: 1;
  --rsx: 1.08;
  --rsy: 1.3;
  --bump: calc(1.012 + 0.008 * var(--n));
  --ro: calc(0.2 + 0.15 * var(--n));

  position: relative;
  // Mide lo que su texto y no se pasa del lugar que le toca: un texto propio largo ("Quiero ir" lo escribe el
  // admin, hasta 40 letras) se corta con puntos suspensivos en vez de salirse de la tarjeta o taparse con la ficha.
  flex: 0 1 auto;
  max-width: 100%;
  display: inline-grid;
  min-width: 96px;
  min-height: 44px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: none;
  color: #fff;
  font-family: 'Geologica', sans-serif;
  font-weight: 600;
  font-size: 15px;
  line-height: 1.2;
  letter-spacing: 0.3px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  -webkit-appearance: none;
  appearance: none;

  &:focus-visible {
    outline: 2px solid $pd-terra-ink;
    outline-offset: 3px;
  }

  &--wide {
    display: grid;
    width: 100%;
    min-height: 48px;
    --rsx: 1.035;
  }

  // Ya anotado: sigue en pantalla pero no se toca (el toque le llega a lo que hay debajo, la tarjeta).
  &--going {
    pointer-events: none;
    cursor: default;
  }

  // ── Capas ──
  &__sq {
    min-width: 0;
    position: relative;
    display: grid;

    > * {
      grid-area: 1 / 1;
    }
  }

  // La sombra va en un elemento aparte para poder apagarla con opacity.
  &__shadow {
    border-radius: 10px;
    box-shadow: 0 4px 14px rgba(126, 69, 41, 0.45);
    pointer-events: none;
  }

  &__ring {
    border-radius: 10px;
    border: 2px solid $pd-gold;
    box-shadow: 0 0 10px $ring-glow;
    opacity: 0;
    pointer-events: none;
  }

  &__body {
    position: relative;
    display: grid;
    overflow: hidden;
    border-radius: 10px;

    > * {
      grid-area: 1 / 1;
      position: relative;
    }
  }

  &__mat {
    pointer-events: none;
    background: linear-gradient(135deg, $pd-btn-a, $pd-btn-b);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18);
  }

  &__face {
    min-width: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 5px 0 18px;
    gap: 12px;
    white-space: nowrap;
  }

  &--wide &__face {
    min-height: 48px;
    padding-right: 7px;
  }

  // Sin Aura: la misma estructura sin ficha, la palabra centrada.
  &--plain &__face {
    justify-content: center;
    padding: 0 20px;
  }

  &__lbl {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
  }

  &__lbl-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &--plain &__lbl {
    flex: none;
  }

  &__slot {
    flex: none;
    display: inline-grid;
  }

  // ── El botón del enlace en el lugar de "Voy": mismas capas y misma ficha, otra piel ──
  // En la tarjeta mide lo que su texto y, si no entra, el texto se corta con puntos suspensivos (el
  // ícono y la ficha no se achican).
  &--link {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
  }

  &--link &__sq,
  &--link &__face {
    min-width: 0;
  }

  &__ext {
    flex: none;
    margin-left: 6px;
    font-size: 16px;
  }

  // Claro: igual que el botón secundario de las pantallas claras (EncuentroLinkButton).
  &--link-light {
    color: $pd-terra-ink;
  }

  &--link-light &__shadow {
    box-shadow: none;
  }

  // El borde va en la capa de fondo, con su mismo radio: si no, el recorte redondeado del cuerpo se come las esquinas.
  &--link-light &__mat {
    border: 1.5px solid $pd-terra-ink;
    border-radius: 10px;
    background: #fff;
    box-shadow: none;
  }

  // Destacado: oscuro con el borde degradé, igual que `pd-cta-dark` (la card de hoy de Mi Templo).
  &--link-premium {
    color: $pd-cream;
  }

  &--link-premium &__shadow {
    box-shadow: 0 6px 16px rgba(44, 35, 24, 0.22);
  }

  &--link-premium &__mat {
    border: 1.5px solid transparent;
    border-radius: 10px;
    background:
      linear-gradient($pd-surface, $pd-surface) padding-box,
      $pd-dark-border-sheen border-box;
    box-shadow: none;
  }

  &--link-premium &__ext {
    color: $pd-cream-2;
  }

  // ── La ficha: el material del contador de Aura (marfil con filete dorado) ──
  &__tok {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 1px;
    min-height: 34px;
    padding: 0 10px;
    overflow: hidden;
    border-radius: 8px;
    background: linear-gradient(180deg, $pd-aura-ivory-a, $pd-gold-tint);
    box-shadow:
      inset 0 0 0 1.5px $fillet,
      0 1px 2px rgba(58, 26, 8, 0.4);
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 19px;
    line-height: 1;
    letter-spacing: 0;
    color: $pd-aura-deep;
    white-space: nowrap;

    &--ghost {
      visibility: hidden;
    }
  }

  &__spark {
    display: inline-block;
    font-size: 0.72em;
    color: $pd-aura-spark;
  }

  &__tok-sheen {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      100deg,
      transparent calc(50% - 9px),
      rgba(212, 180, 106, 0.5) 50%,
      transparent calc(50% + 9px)
    );
    transform: translateX(-110%);
  }

  // La ficha visible va fuera de .body: al llevártela sale por arriba, como la moneda de un bloque.
  &__tokpos {
    position: absolute;
    z-index: 6;
    top: 0;
    bottom: 0;
    right: 5px;
    display: flex;
    align-items: center;
    pointer-events: none;
  }

  &--wide &__tokpos {
    right: 7px;
  }

  &__tokw {
    position: relative;
    display: inline-grid;

    > * {
      grid-area: 1 / 1;
    }
  }

  // Sombra de la ficha levantada (apagada en reposo).
  &__tok-sh {
    border-radius: 8px;
    box-shadow: 0 4px 7px rgba(38, 16, 4, 0.55);
    opacity: 0;
  }

  // ── Cortina salvia ("Sumaste ✦N") ──
  &__curtain {
    z-index: 5;
    display: grid;
    background: $pd-sage-tint;
    transform: translateY(-101%);

    > * {
      grid-area: 1 / 1;
    }
  }

  &__vas {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 14px;
    color: $pd-sage;
    font-size: 14px;
    letter-spacing: 0;
    white-space: nowrap;
  }

  &--wide &__vas {
    min-height: 48px;
  }

  &__clip {
    display: inline-flex;
    overflow: hidden;
    padding: 2px 0;
  }

  &__lblv {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  // Marca de lo ganado: abajo (fuera del recorte) hasta que entra.
  &__earn {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 13px;
    line-height: 1.2;
    color: $pd-gold-ink;
    transform: translateY(130%);
  }

  &__earn-spark {
    display: inline-block;
    font-size: 0.8em;
  }

  // ── Poses quietas (lo que queda sin animación, y con movimiento reducido) ──
  &--reward &__shadow,
  &--going &__shadow {
    opacity: 0;
  }

  &--reward &__tok-sh {
    opacity: 1;
  }

  &--reward &__tokw,
  &--going &__tokw {
    opacity: 0;
    transform: translateY(-38px) scale(1.14);
  }

  &--reward &__curtain,
  &--going &__curtain {
    transform: none;
  }

  &--reward &__earn,
  &--going &__earn {
    transform: none;
  }

  // Solo anotado: el fondo terracota y la cara de reposo se apagan (si no, asoman en las esquinas redondeadas).
  &--going &__mat,
  &--going &__face {
    opacity: 0;
  }

  // ── Todo el movimiento va acá ──
  @media (prefers-reduced-motion: no-preference) {
    // Presión: el botón baja y la ficha se despega (anticipa que te la llevás). Con CSS, no con JavaScript.
    &--rest &__sq {
      transition: transform 100ms ease-out;
    }

    &--rest:active &__sq {
      transform: scale(0.97);
    }

    &--rest &__tokw {
      transition: transform 100ms ease-out;
    }

    &--rest:active &__tokw {
      transform: translateY(-3px) scale(1.06);
    }

    &--rest &__tok-sh {
      transition: opacity 100ms ease-out;
    }

    &--rest:active &__tok-sh {
      opacity: 1;
    }

    // Invitación: la ficha da un saltito, la chispa titila y un reflejo la cruza; `--inv` veces y se calma.
    &--invite &__tokw {
      animation: enc-cta-hop 5s linear 1200ms var(--inv);
    }

    &--invite &__tok-sh {
      animation: enc-cta-hop-sh 5s linear 1200ms var(--inv);
    }

    &--invite &__tok &__spark {
      animation: enc-cta-twinkle-slow 5s linear 1200ms var(--inv);
    }

    &--invite &__tok-sheen {
      animation: enc-cta-sheen 5s linear 1200ms var(--inv);
    }

    // Recompensa, apenas soltás: rebote, anillo, la ficha sale por arriba, baja la cortina y entra la marca.
    &--aura#{&}--reward &__sq {
      animation: enc-cta-bump 400ms cubic-bezier(0.2, 1.3, 0.4, 1) both;
    }

    &--aura#{&}--reward &__ring {
      animation: enc-cta-ring 520ms ease-out both;
    }

    &--reward &__tokw {
      animation: enc-cta-take 340ms cubic-bezier(0.3, 0, 0.6, 1) 40ms both;
    }

    &--reward &__curtain {
      animation: enc-cta-curtain-in 260ms cubic-bezier(0.2, 0.8, 0.2, 1) 200ms both;
    }

    &--reward &__shadow {
      animation: enc-cta-fade-out 220ms linear 200ms both;
    }

    &--reward &__earn {
      animation: enc-cta-roll-in 240ms cubic-bezier(0.2, 0.8, 0.2, 1) 560ms both;
    }

    &--reward &__earn-spark {
      animation: enc-cta-twinkle 450ms cubic-bezier(0.3, 1.6, 0.5, 1) 780ms both;
    }

    // Baja o falla: la marca cae, la cortina sube y la ficha vuelve a su lugar.
    &--leave &__earn {
      animation: enc-cta-drop 240ms cubic-bezier(0.5, 0, 0.8, 0.4) both;
    }

    &--leave &__sq {
      animation: enc-cta-settle 460ms ease-out both;
    }

    &--leave &__curtain {
      animation: enc-cta-curtain-out 220ms cubic-bezier(0.5, 0, 0.8, 0.4) 240ms both;
    }

    &--leave &__shadow {
      animation: enc-cta-fade-in 220ms linear 240ms both;
    }

    &--leave &__tokw {
      animation: enc-cta-back 240ms cubic-bezier(0.2, 0.8, 0.2, 1) 300ms both;
    }
  }
}

@keyframes enc-cta-hop {
  0% {
    transform: none;
    animation-timing-function: cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  3% {
    transform: translateY(-3px) scale(1.06);
    animation-timing-function: cubic-bezier(0.5, 0, 0.8, 0.4);
  }

  7%,
  100% {
    transform: none;
  }
}

@keyframes enc-cta-hop-sh {
  0% {
    opacity: 0;
  }

  3% {
    opacity: 1;
  }

  7%,
  100% {
    opacity: 0;
  }
}

@keyframes enc-cta-twinkle-slow {
  0% {
    transform: scale(1) rotate(0);
    animation-timing-function: cubic-bezier(0.3, 1.6, 0.5, 1);
  }

  4% {
    transform: scale(1.5) rotate(45deg);
    animation-timing-function: ease-out;
  }

  10%,
  100% {
    transform: scale(1) rotate(90deg);
  }
}

@keyframes enc-cta-sheen {
  0% {
    transform: translateX(-110%);
    animation-timing-function: ease-in-out;
  }

  14%,
  100% {
    transform: translateX(110%);
  }
}

@keyframes enc-cta-bump {
  from {
    transform: scale(1);
  }

  35% {
    transform: scale(var(--bump));
  }

  to {
    transform: scale(1);
  }
}

@keyframes enc-cta-ring {
  from {
    opacity: var(--ro);
    transform: scale(1);
  }

  to {
    opacity: 0;
    transform: scale(var(--rsx), var(--rsy));
  }
}

@keyframes enc-cta-take {
  0% {
    opacity: 1;
    transform: translateY(-3px) scale(1.06);
  }

  55% {
    opacity: 1;
  }

  100% {
    opacity: 0;
    transform: translateY(-38px) scale(1.14);
  }
}

@keyframes enc-cta-curtain-in {
  from {
    transform: translateY(-101%);
  }
}

@keyframes enc-cta-curtain-out {
  from {
    transform: none;
  }
}

@keyframes enc-cta-fade-out {
  from {
    opacity: 1;
  }
}

@keyframes enc-cta-fade-in {
  from {
    opacity: 0;
  }
}

@keyframes enc-cta-roll-in {
  from {
    transform: translateY(130%);
  }
}

@keyframes enc-cta-twinkle {
  from {
    transform: scale(1) rotate(0);
  }

  40% {
    transform: scale(1.5) rotate(45deg);
  }

  to {
    transform: scale(1) rotate(90deg);
  }
}

@keyframes enc-cta-drop {
  from {
    transform: none;
  }

  to {
    transform: translateY(130%);
  }
}

@keyframes enc-cta-settle {
  0%,
  52% {
    transform: none;
  }

  52.1% {
    transform: scale(0.97);
  }

  100% {
    transform: none;
  }
}

@keyframes enc-cta-back {
  from {
    opacity: 0;
    transform: translateY(-14px);
  }
}
</style>
