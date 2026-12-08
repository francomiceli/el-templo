<template>
  <!-- Sketch 051, dirección D (Los laureles): el podio de medallones. Presentacional: dibuja lo que arma
       `olimpoPodium` (no ordena, no calcula puestos ni compara Aura). Con `ghost` es el dibujo de fondo del cartel
       de quien no participa: sin nombres ni Aura, y escondido para el lector de pantalla. -->
  <div
    class="olimpo-podium"
    :class="{ 'olimpo-podium--ghost': ghost }"
    :aria-hidden="ghost ? 'true' : undefined"
  >
    <ul
      role="list"
      class="olimpo-podium__row"
      :aria-label="ghost ? undefined : AGORA_COPY.podiumAria"
    >
      <li
        v-for="(item, index) in podium.items"
        :key="`${item.kind}-${index}`"
        class="olimpo-podium__seat"
        :class="{
          'olimpo-podium__seat--first': item.first,
          'olimpo-podium__seat--big': item.laurel,
          'olimpo-podium__seat--many': item.many,
          'olimpo-podium__seat--group': item.kind === 'group',
          'olimpo-podium__seat--all': item.all,
          'olimpo-podium__seat--free': item.kind === 'free',
          'olimpo-podium__seat--me': item.isMe,
          'olimpo-podium__seat--tap': seatTarget(item) !== null,
        }"
        :style="{ order: item.slot }"
        :aria-label="item.aria || undefined"
        :aria-hidden="item.kind === 'free' ? 'true' : undefined"
      >
        <!-- Desglose (2026-12-08): un lugar de una sola persona es un botón. Un grupo no: sus filas están en la lista. -->
        <button
          v-if="seatTarget(item)"
          type="button"
          class="olimpo-podium__open"
          :aria-label="seatAria(item)"
          @click="onOpen(item)"
        />
        <span class="olimpo-podium__medal" aria-hidden="true">
          <svg
            v-if="item.laurel"
            class="olimpo-podium__laurel"
            viewBox="0 0 124 104"
            fill="none"
            aria-hidden="true"
          >
            <g opacity="0.92">
              <ellipse
                v-for="(leaf, i) in LAUREL_LEAVES"
                :key="i"
                :cx="leaf.cx"
                :cy="leaf.cy"
                rx="8"
                ry="3.1"
                :transform="`rotate(${leaf.rot} ${leaf.cx} ${leaf.cy})`"
              />
            </g>
          </svg>
          <span v-if="item.kind === 'group'" class="olimpo-podium__faces">
            <MemberAvatar
              v-for="(face, i) in item.faces"
              :key="i"
              :size="40"
              :url="face.photoUrl"
              :first-name="face.firstName"
              :last-initial="face.lastInitial"
              tone="ivory"
            />
          </span>
          <MemberAvatar
            v-else-if="item.kind === 'seat' && item.faces[0]"
            :size="item.avatarSize"
            :url="item.faces[0].photoUrl"
            :first-name="item.faces[0].firstName"
            :last-initial="item.faces[0].lastInitial"
            tone="ivory"
          />
          <span v-else class="olimpo-podium__void" />
          <span class="olimpo-podium__tag">{{ item.rankLabel }}</span>
        </span>
        <span class="olimpo-podium__name" aria-hidden="true">{{ ghost ? '' : item.name }}</span>
        <span class="olimpo-podium__aura" aria-hidden="true"
          ><template v-if="item.auraText !== null && !ghost"
            >{{ item.auraText }}<i class="olimpo-podium__spark">✦</i></template
          ></span
        >
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import MemberAvatar from 'src/components/MemberAvatar.vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { breakdownButtonAria, breakdownTargetOfRow } from 'src/utils/olimpo-view'
import type { OlimpoBreakdownTarget, OlimpoPodium, OlimpoPodiumItem } from 'src/utils/olimpo-view'

const props = defineProps<{
  podium: OlimpoPodium
  ghost?: boolean
}>()

const emit = defineEmits<{
  /** Desglose (2026-12-08): se tocó un lugar del podio. */
  open: [target: OlimpoBreakdownTarget]
}>()

/** De quién es el lugar, si se puede tocar: una sola persona, con clave, y nunca en el dibujo de fondo. */
function seatTarget(item: OlimpoPodiumItem): OlimpoBreakdownTarget | null {
  const face = item.faces[0]
  if (props.ghost || item.kind !== 'seat' || !face) return null
  return breakdownTargetOfRow(face)
}

function seatAria(item: OlimpoPodiumItem): string {
  const face = item.faces[0]
  return face ? breakdownButtonAria(face) : ''
}

function onOpen(item: OlimpoPodiumItem): void {
  const target = seatTarget(item)
  if (target) emit('open', target)
}

/** El laurel del 1.º: dos ramas de 8 hojas sobre un lienzo de 124 por 104. Es un dibujo, no un dato. */
const LAUREL_LEAVES: Array<{ cx: number; cy: number; rot: number }> = (() => {
  const leaves: Array<{ cx: number; cy: number; rot: number }> = []
  for (let i = 0; i < 8; i++) {
    const deg = 248 - i * 15
    const t = (deg * Math.PI) / 180
    const x = 62 + 42 * Math.cos(t)
    const y = 50 - 42 * Math.sin(t)
    const rot = -(deg + 90) + 28
    leaves.push({ cx: Number(x.toFixed(1)), cy: Number(y.toFixed(1)), rot })
    leaves.push({ cx: Number((124 - x).toFixed(1)), cy: Number(y.toFixed(1)), rot: -rot })
  }
  return leaves
})()
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

@keyframes olimpo-podium-rise {
  from {
    transform: translateY(18px);
    opacity: 0;
  }

  to {
    transform: none;
    opacity: 1;
  }
}

// EL PODIO ALINEADO (corrección de Franco: "a veces el 2 parece más arriba que el 1").
// - La fila apoya TODOS los lugares abajo (`align-items: flex-end`). Nada cuelga desde arriba y ningún lugar lleva
//   un escalón propio: ni relleno ni margen de arriba distinto por puesto.
// - Cada lugar tiene tres pisos de alto fijo, iguales en todos: el medallón con su rótulo, el nombre (20 px) y el
//   Aura (32 px). Así los rótulos, los nombres y los números quedan cada uno en su renglón a lo ancho de los tres.
// - Lo único que cambia de alto es el medallón: el del 1.º es más grande y por eso sobresale HACIA ARRIBA.
// - Los números de Aura comparten la línea de base aunque sean de distinto tamaño: la caja es de 32 px y lo que
//   cambia es el interlineado (39 px el chico, 32 el grande, 35 el de tres en el 1.º), no un relleno.
.olimpo-podium {
  position: relative;
  padding-bottom: 12px;
  isolation: isolate;

  // La penumbra detrás del podio NO es adorno: sin ella el dorado del Aura sobre la foto da 3,3:1; con ella, 5,6:1.
  // De borde a borde de la pantalla, detrás de los medallones. Arriba se funde de a poco con una máscara (Franco:
  // "en el top se corta muy abruptamente"); abajo, donde está el Aura, queda entera.
  &::before {
    content: '';
    position: absolute;
    top: -12px;
    right: -16px;
    bottom: -6px;
    left: -16px;
    z-index: -1;
    background: radial-gradient(
      ellipse 64% 72% at 50% 62%,
      rgba(48, 22, 9, 0.52) 0,
      rgba(48, 22, 9, 0.44) 60%,
      transparent 100%
    );
    -webkit-mask-image: linear-gradient(180deg, transparent 0, #000 46%);
    mask-image: linear-gradient(180deg, transparent 0, #000 46%);
    pointer-events: none;

    @media (max-width: 389px) {
      right: -14px;
      left: -14px;
    }
  }

  // La línea luminosa bajo el podio (`pd-line-terracota`, más fina).
  &::after {
    content: '';
    position: absolute;
    right: 6%;
    bottom: 0;
    left: 6%;
    height: 1.5px;
    @include pd-line-terracota;
  }

  &--ghost {
    opacity: 0.55;
  }

  &__row {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__seat {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    text-align: center;

    &--tap {
      position: relative;
    }

    &--first {
      flex: 1.35;
    }

    &--group {
      flex: 1.5;
    }

    // Todos empatan en el 1.º: una sola pieza que ocupa el podio.
    &--all {
      flex: 1;
    }
  }

  // El medallón: la cara con su rótulo de puesto apoyado en el borde de abajo. El margen de abajo (no de arriba)
  // es lo que lo separa del nombre; el del 1.º con laurel es más chico porque su rótulo baja 6 px.
  &__medal {
    position: relative;
    display: grid;
    place-items: center;
    margin-bottom: 18px;
  }

  // Desglose: botón invisible sobre todo el lugar (medallón, nombre y Aura).
  &__open {
    position: absolute;
    inset: -4px 0;
    z-index: 1;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: 12px;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:active {
      background: rgba(246, 236, 221, 0.1);
    }

    &:focus-visible {
      outline: 2px solid #f6ecdd;
      outline-offset: 2px;
    }
  }

  &__seat--big &__medal {
    width: 116px;
    height: 96px;
    margin-bottom: 12px;
  }

  &__seat--group &__medal,
  &__seat--all &__medal {
    margin-bottom: 23px;
  }

  &__laurel {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;

    g {
      fill: #f6dcc0;
    }
  }

  // Las caras del medallón: marfil sobre el terracota. El 1.º con laurel lleva un filete oscuro que lo separa del
  // laurel (los dos son marfil); si sos vos, el doble aro blanco de siempre.
  &__medal :deep(.member-avatar) {
    box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.55);
  }

  &__seat--big &__medal :deep(.member-avatar) {
    box-shadow: 0 0 0 3px #5e3620;
  }

  &__seat--me &__medal :deep(.member-avatar) {
    box-shadow:
      0 0 0 2px #fff,
      0 0 0 5px rgba(255, 255, 255, 0.35);
  }

  &__faces {
    display: flex;
    align-items: center;
    justify-content: center;

    :deep(.member-avatar + .member-avatar) {
      margin-left: -10px;
    }
  }

  // El lugar libre: un círculo punteado del tamaño de la cara.
  &__void {
    display: block;
    box-sizing: border-box;
    width: 52px;
    height: 52px;
    border: 1.5px dashed rgba(246, 236, 221, 0.6);
    border-radius: 50%;
  }

  // El rótulo de puesto: Cinzel sobre una pastilla oscura; el del 1.º, crema.
  &__tag {
    position: absolute;
    bottom: -11px;
    left: 50%;
    display: grid;
    place-items: center;
    min-width: 40px;
    height: 24px;
    padding: 0 8px;
    border: 1px solid rgba(246, 220, 192, 0.6);
    border-radius: 999px;
    background: #4a2414;
    color: $pd-terra-text-strong;
    font-family: 'Cinzel', serif;
    font-weight: 700;
    font-size: 14px;
    line-height: 1;
    white-space: nowrap;
    transform: translateX(-50%);
  }

  &__seat--first &__tag {
    min-width: 44px;
    height: 26px;
    border-color: #fff;
    background: $pd-terra-btn-bg;
    color: $pd-btn-b;
    font-size: 16px;
  }

  &__seat--big &__tag {
    bottom: -5px;
  }

  &__seat--group &__tag,
  &__seat--all &__tag {
    bottom: -16px;
  }

  // Los pisos de abajo: el nombre (un renglón de 20 px) y el Aura (un renglón de 32 px), iguales en todos.
  &__name {
    box-sizing: border-box;
    max-width: 100%;
    height: 20px;
    overflow: hidden;
    color: $pd-terra-text-strong;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 13px;
    line-height: 20px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__seat--first &__name {
    font-size: 16px;
  }

  &__seat--many &__name {
    font-size: 14px;
  }

  &__seat--free &__name {
    color: $pd-terra-text;
    font-weight: 400;
  }

  // El único dorado de la pantalla: el Aura.
  &__aura {
    height: 32px;
    color: $pd-gold-bright;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 18px;
    line-height: 39px;
    white-space: nowrap;
  }

  &__seat--first &__aura {
    font-size: 28px;
    line-height: 32px;
    letter-spacing: -0.03em;
  }

  &__seat--many &__aura {
    font-size: 24px;
    line-height: 35px;
  }

  &__spark {
    margin-left: 0.18em;
    font-style: normal;
    font-size: 0.78em;
  }

  // 360: el medallón del 1.º con laurel un poco más chico.
  @media (max-width: 389px) {
    &__seat--big &__medal {
      width: 108px;
      height: 92px;
    }
  }

  // Todo el movimiento va acá: con "reducir movimiento" el podio aparece quieto. El 1.º entra primero.
  @media (prefers-reduced-motion: no-preference) {
    &:not(.olimpo-podium--ghost) &__seat {
      animation: olimpo-podium-rise 0.5s cubic-bezier(0.2, 0.7, 0.2, 1) 0.08s both;
    }

    &:not(.olimpo-podium--ghost) &__seat:nth-child(2) {
      animation-delay: 0.16s;
    }

    &:not(.olimpo-podium--ghost) &__seat:nth-child(3) {
      animation-delay: 0.24s;
    }
  }
}
</style>
