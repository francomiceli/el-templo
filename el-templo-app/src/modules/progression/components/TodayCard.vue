<template>
  <!-- Estado `cargando` (L38): mismo marco (borde, radio y padding) y MISMAS filas que la card final
       (kicker, título de 2 líneas, línea de estado, botón). El título reserva 2 renglones, el caso
       más alto («Reservá tu clase», nombres largos): si el final usa 1, la card se achica una vez
       (sketch 070). Sin textos ni acciones.
       'neutral' (fase 203, D-18) no tiene rama propia: se pinta con el modelo genérico de abajo,
       mismo marco y alto que el resto, sin pill. -->
  <div v-if="model.kind === 'cargando'" class="today-card today-card--loading">
    <section class="today-card__surface" aria-busy="true" aria-label="Cargando tu día">
      <q-skeleton dark animation="none" class="today-card__sk today-card__sk--kicker" />
      <q-skeleton dark animation="none" class="today-card__sk today-card__sk--title" />
      <q-skeleton dark animation="none" class="today-card__sk today-card__sk--status" />
      <q-skeleton dark animation="none" class="today-card__sk today-card__sk--btn" />
    </section>
  </div>

  <!-- La card solo PINTA el modelo de resolveTodayCard (L36): ninguna lógica de gates acá.
       Los textos van por interpolación; los tramos `strong` salen como <b> (T-199-41).
       Halo, marca del logo y línea son decoración: aria-hidden, detrás del texto, sin toques.
       Alto (fase 197, sketch 017): siempre las mismas 4 filas (kicker, título, línea de estado,
       acciones). El título ocupa los renglones que usa, hasta 2 (sketch 070): con 1 renglón
       («Remos») la card queda más baja en vez de dejar un hueco. -->
  <div v-else class="today-card">
    <section class="today-card__surface" :aria-label="model.kicker">
      <span class="today-card__halo" aria-hidden="true" />
      <span class="today-card__mark" aria-hidden="true" />
      <!-- Con progreso (online-programa) la barra reemplaza a la línea decorativa de abajo. -->
      <span
        v-if="model.progress !== null"
        class="today-card__progress"
        role="progressbar"
        aria-label="Sesiones de esta semana"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="progressPercent"
      >
        <i :style="{ width: `${progressPercent}%` }" />
      </span>
      <span v-else class="today-card__line" aria-hidden="true" />

      <div class="today-card__content">
        <p class="today-card__kicker">{{ model.kicker }}</p>
        <h2 class="today-card__title">{{ model.title }}</h2>

        <!-- Línea de estado: pill, o meta como texto, o vacía; el div está SIEMPRE (alto fijo). -->
        <div class="today-card__status">
          <span
            v-if="model.pill"
            class="today-card__pill"
            :class="{ 'today-card__pill--ok': model.pill.tone === 'ok' }"
          >
            <q-icon :name="model.pill.icon" size="16px" />
            <span class="today-card__pill-text">
              <template v-for="(part, i) in model.pill.text" :key="i">
                <b v-if="part.strong">{{ part.text }}</b>
                <template v-else>{{ part.text }}</template>
              </template>
            </span>
          </span>
          <p v-else-if="model.meta" class="today-card__meta">
            <template v-for="(part, i) in model.meta" :key="i">
              <b v-if="part.strong">{{ part.text }}</b>
              <template v-else>{{ part.text }}</template>
            </template>
          </p>
        </div>

        <!-- Una sola fila: botón principal + como máximo UN link (la prioridad la decide el modelo). -->
        <div v-if="model.primary || model.secondary" class="today-card__actions">
          <button
            v-if="model.primary"
            type="button"
            class="today-card__btn"
            @click="onAction(model.primary)"
          >
            {{ model.primary.label }}
          </button>
          <button
            v-if="model.secondary"
            type="button"
            class="today-card__link"
            @click="onAction(model.secondary)"
          >
            {{ model.secondary.label }}
          </button>
        </div>

        <!-- Fase 215 (D-14, UI-SPEC Pantalla 1): quinta fila CONDICIONAL del regalo de Aura. No
             reserva lugar: sin dato (cargando, sin nada para dar, falla de red o módulo apagado) no
             hay fila y el alto fijo de las cuatro filas de arriba no cambia. El padre arma los
             textos; la card solo los pinta. -->
        <template v-if="gift && model.kind !== 'neutral'">
          <template v-if="gift.kind === 'offer'">
            <button
              type="button"
              class="today-card__gift-btn"
              :aria-label="gift.ariaLabel"
              @click="emit('open-gift')"
            >
              <span class="today-card__gift-spark" aria-hidden="true">✦</span>
              <span class="today-card__gift-label">Dale Aura a un compañero</span>
            </button>
            <p class="today-card__gift-help">{{ gift.help }}</p>
          </template>
          <!-- #31: oculto con plan y algo para regalar. El texto lleva al interruptor de Perfil. -->
          <button
            v-else-if="gift.kind === 'hidden'"
            type="button"
            class="today-card__gift-notice"
            :aria-label="gift.ariaLabel"
            @click="goToCommunitySwitch"
          >
            <q-icon name="visibility_off" size="20px" aria-hidden="true" />
            <span class="today-card__gift-text">
              <template v-for="(part, i) in gift.parts" :key="i">
                <b v-if="part.strong">{{ part.text }}</b>
                <template v-else>{{ part.text }}</template>
              </template>
            </span>
          </button>
          <div v-else class="today-card__gift-given">
            <!-- Con `anonymous` (la otra persona está oculta o sin nombre) no se dibuja a nadie. -->
            <span v-if="gift.anonymous" class="today-card__gift-anon" aria-hidden="true">✦</span>
            <MemberAvatar
              v-else
              :size="32"
              :url="gift.receiver.photoUrl"
              :first-name="gift.receiver.firstName"
              :last-initial="gift.receiver.lastInitial"
            />
            <span class="today-card__gift-text">{{ gift.text }}</span>
          </div>
        </template>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
/**
 * Card de hoy de Mi Templo (fase 199, variante A', D-03).
 * Look: ganador del sketch 006 (C3 + borde A, UAT D12).
 *
 * Solo pinta un `TodayCardModel` (ver `resolveTodayCard`). Filas fijas (fase 197, sketch 017):
 * kicker / título (1 o 2 renglones, sketch 070) / línea de estado (pill o texto) / acciones
 * (botón + un link). Navegación: las acciones con `to` hacen `router.push`; la acción `open-program` se
 * delega al padre (abre la hoja).
 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import type { TodayCardAction, TodayCardModel } from '../utils/today-card'

/**
 * Fila de regalo de Aura (fase 215, plan 21). Los textos ya vienen armados con `gift-view.ts`:
 * `offer` es el botón dorado con su ayuda; `given` es la fila no interactiva "Le diste Aura a ...".
 */
type TodayCardGift =
  | { kind: 'offer'; help: string; ariaLabel: string }
  | { kind: 'hidden'; parts: ReadonlyArray<{ text: string; strong: boolean }>; ariaLabel: string }
  | {
      kind: 'given'
      text: string
      /** La otra persona está oculta o sin nombre: sin avatar ni nombre. */
      anonymous: boolean
      receiver: { firstName: string; lastInitial: string | null; photoUrl: string | null }
    }

const props = defineProps<{
  model: TodayCardModel
  gift?: TodayCardGift | null
}>()

const emit = defineEmits<{
  'open-program': []
  'open-gift': []
}>()

const router = useRouter()

const progressPercent = computed(() =>
  props.model.progress === null
    ? 0
    : Math.round(Math.min(Math.max(props.model.progress, 0), 1) * 100),
)

/** #31: lleva al interruptor "Aparecer en las listas" (la sección Comunidad de Perfil). */
function goToCommunitySwitch(): void {
  void router.push({ path: '/profile', hash: '#comunidad' })
}

function onAction(action: TodayCardAction): void {
  if (action.action === 'open-program') {
    emit('open-program')
    return
  }
  if (action.to) {
    void router.push(action.to)
  }
}
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

// Look: ganador del sketch 006 ("C3 + borde A"). La raíz es el marco con el borde degradé;
// la superficie oscura va adentro. Texto SIEMPRE en color sólido (UI-SPEC): las decoraciones
// (logo, halo, línea, borde, destello) son aria-hidden, no capturan toques y quedan detrás.
.today-card {
  position: relative;
  border-radius: 21px;
  padding: 1.5px;
  background: linear-gradient(
    115deg,
    #4a3a2b 0%,
    #a35f3c 30%,
    #f0d2b4 45%,
    #a35f3c 60%,
    #4a3a2b 100%
  );
  background-size: 250% 250%;
  background-position: 0% 50%;
  box-shadow: 0 10px 24px rgba(44, 35, 24, 0.22);

  &__surface {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    box-sizing: border-box;
    background: #2c2318;
    color: #f0e6d6;
    border-radius: 20px;
    padding: 20px 16px 16px;
    box-shadow: none;
  }

  // Decoración: detrás del texto, sin toques.
  &__mark {
    position: absolute;
    z-index: 1;
    right: -120px;
    top: -40px;
    width: 330px;
    height: 330px;
    background: url('/logo.webp') center/contain no-repeat;
    opacity: 0.12;
    filter: sepia(0.6) saturate(1.6) brightness(1.4);
    pointer-events: none;
  }

  &__halo {
    position: absolute;
    z-index: 0;
    right: -30px;
    top: 10px;
    width: 220px;
    height: 220px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(163, 95, 60, 0.38), transparent 65%);
    opacity: 0.75;
    pointer-events: none;
  }

  &__line {
    position: absolute;
    z-index: 1;
    left: 16px;
    right: 16px;
    bottom: 0;
    height: 2px;
    background: linear-gradient(90deg, transparent, #a35f3c, #e9bf9b, #a35f3c, transparent);
    opacity: 0.9;
    pointer-events: none;
  }

  &__content {
    position: relative;
    z-index: 2;
  }

  &__kicker {
    margin: 0;
    font-family: 'Cinzel', serif;
    font-weight: 700;
    font-size: 12px;
    line-height: 16px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #e3c9a8;
    // Fila fija de 1 línea.
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__title {
    margin: 6px 0 6px;
    max-width: 78%;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 28px;
    line-height: 1.15;
    letter-spacing: -0.01em;
    color: #f0e6d6;
    // Respeta los "\n" del modelo ("Reservá\ntu clase").
    white-space: pre-line;
    // Máx 2 renglones (con clamp). Sin reserva (sketch 070, 2026-12-17): un título de 1 renglón
    // («Remos») ocupa 1 y la card queda más baja, en vez de dejar un hueco antes de la pill. El
    // esqueleto de carga sí reserva 2 (`&__sk--title`).
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  // Línea de estado: alto fijo, siempre presente (aunque vacía). La pill o el texto, 1 línea.
  &__status {
    display: flex;
    align-items: center;
    height: 28px;
    min-width: 0;
  }

  &__meta {
    margin: 0;
    min-width: 0;
    font-size: 15px;
    color: #f0e6d6;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
    height: 28px;
    box-sizing: border-box;
    padding: 0 10px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 500;
    background: rgba(240, 230, 214, 0.12);
    color: #f0e6d6;

    &--ok {
      background: #2f4a35;
      color: #d9efdc;
    }
  }

  &__pill-text {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  // Barra de progreso (online-programa): pegada al borde inferior de la superficie, en lugar de
  // la línea decorativa. Sin padding propio: la superficie ya recorta con `overflow: hidden`.
  &__progress {
    position: absolute;
    z-index: 1;
    left: 0;
    right: 0;
    bottom: 0;
    height: 4px;
    background: #4a3f33;

    i {
      display: block;
      height: 100%;
      background: #e3c9a8;
    }
  }

  // Una sola fila, sin salto de línea: botón principal + como máximo un link.
  &__actions {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-top: 12px;
    flex-wrap: nowrap;
  }

  // Botón primario: CTA premium en terracota (blanco sobre #a35f3c 4.9:1, sobre #7e4529 7.4:1).
  &__btn {
    position: relative;
    overflow: hidden;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex: none;
    height: 48px;
    min-width: 44px;
    padding: 0 20px;
    border: 0;
    border-radius: 10px;
    background: linear-gradient(135deg, #a35f3c, #7e4529);
    color: #fff;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 15px;
    letter-spacing: 0.3px;
    cursor: pointer;
    box-shadow:
      0 4px 14px rgba(126, 69, 41, 0.45),
      inset 0 1px 0 rgba(255, 255, 255, 0.18);
    transition:
      transform 0.1s,
      filter 0.15s;

    &:hover {
      filter: brightness(1.07);
    }

    &:active {
      transform: scale(0.97);
    }

    // Destello que cruza el botón: decorativo, fuera de la vista hasta que corre la animación.
    &::after {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: -60%;
      width: 40%;
      background: linear-gradient(100deg, transparent, rgba(255, 255, 255, 0.28), transparent);
      transform: skewX(-18deg);
      pointer-events: none;
    }
  }

  // Hitbox 44. Si el texto no entra, se corta con elipsis (la fila nunca salta de línea).
  &__link {
    min-width: 0;
    min-height: 44px;
    padding: 12px 0;
    border: 0;
    background: none;
    color: #f0e6d6;
    font-family: 'Geologica', sans-serif;
    font-weight: 500;
    font-size: 14px;
    text-decoration: underline;
    text-underline-offset: 3px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    cursor: pointer;
  }

  // Fase 215 (UI-SPEC Pantalla 1): fila condicional del regalo de Aura, debajo de las acciones.
  // El botón dorado es la ÚNICA excepción a "nunca dorado en botones". Borde: filete `pd-aura-frame`
  // de 2px (mismo degradé del mixin) sobre el fondo marfil, con `padding-box` / `border-box`.
  &__gift-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    max-width: 100%;
    height: 48px;
    margin-top: 16px;
    padding: 0 16px;
    border: 2px solid transparent;
    border-radius: 10px;
    background:
      linear-gradient(180deg, $pd-aura-ivory-a, $pd-gold-tint) padding-box,
      linear-gradient(125deg, #b8954a 0%, #e6cf8e 30%, #fff6da 48%, #e6cf8e 64%, #b8954a 100%)
        border-box;
    color: $pd-aura-deep;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 15px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    @media (prefers-reduced-motion: no-preference) {
      transition: transform 0.1s;

      &:active {
        transform: scale(0.97);
      }
    }
  }

  &__gift-spark {
    flex: none;
    color: $pd-aura-spark;
  }

  &__gift-label {
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__gift-help {
    margin: 8px 0 0;
    // Hasta 2 renglones; si el texto es más largo se corta.
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 13px;
    line-height: 1.35;
    color: $pd-cream-3;
  }

  &__gift-given {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    margin-top: 16px;
    padding: 8px 16px;
    border-radius: 12px;
    background: rgba(240, 230, 214, 0.1);
  }

  // #31: texto para quien está oculto. Botón de al menos 44 px de alto (zona táctil).
  &__gift-notice {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    width: 100%;
    min-height: 44px;
    margin-top: 16px;
    padding: 8px 16px;
    border: 0;
    border-radius: 12px;
    background: rgba(240, 230, 214, 0.1);
    color: $pd-cream;
    text-align: left;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    b {
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  }

  // Sin cara: el círculo del mismo tamaño que el avatar, con la chispa.
  &__gift-anon {
    flex: none;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: rgba(240, 230, 214, 0.14);
    font-size: 16px;
    line-height: 1;
    color: $pd-aura-spark;
  }

  &__gift-text {
    min-width: 0;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 13px;
    line-height: 1.35;
    color: $pd-cream;
  }

  &__btn:focus-visible,
  &__link:focus-visible,
  &__gift-btn:focus-visible,
  &__gift-notice:focus-visible {
    outline: 2px solid $pd-cream-2;
    outline-offset: 2px;
  }

  // ── Skeleton `cargando`: mismas filas que el contenido real (kicker 16, título 2 líneas,
  // estado 28, botón 48), así la card mide igual y no salta al resolverse el gate ──
  &--loading {
    display: flex;
    box-sizing: border-box;

    .today-card__surface {
      flex: 1;
    }
  }

  &__sk {
    background: #4a3f33;
    border-radius: 6px;

    &--kicker {
      width: 40%;
      height: 16px;
    }

    &--title {
      width: 70%;
      height: calc(28px * 1.15 * 2);
      margin: 6px 0 6px;
    }

    &--status {
      width: 55%;
      height: 28px;
      border-radius: 999px;
    }

    &--btn {
      width: 140px;
      height: 48px;
      margin-top: 12px;
      border-radius: 12px;
    }
  }
}

// Todo el movimiento va acá: con `prefers-reduced-motion: reduce` el borde, el halo y el
// destello quedan quietos (L38, T-199-67). Solo se animan background-position/opacity/transform.
@media (prefers-reduced-motion: no-preference) {
  .today-card:not(.today-card--loading) {
    animation: border-flow 7s linear infinite;
  }

  .today-card__halo {
    animation: breathe 7s ease-in-out infinite;
  }

  .today-card__btn::after {
    animation: sheen 5s ease-in-out 1.2s infinite;
  }

  .today-card--loading .today-card__sk {
    animation: today-card-pulse 1.4s ease-in-out infinite;
  }
}

@keyframes border-flow {
  0% {
    background-position: 0% 50%;
  }
  100% {
    background-position: 250% 50%;
  }
}

@keyframes breathe {
  0%,
  100% {
    opacity: 0.75;
    transform: scale(1);
  }
  50% {
    opacity: 1;
    transform: scale(1.08);
  }
}

@keyframes sheen {
  0%,
  70% {
    left: -60%;
  }
  100% {
    left: 130%;
  }
}

@keyframes today-card-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.55;
  }
}
</style>
