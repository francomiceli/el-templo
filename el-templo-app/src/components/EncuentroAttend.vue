<!-- 2026-12-03: el lugar del botón de anotarse de un encuentro "Asisto", compartido por la tarjeta (Mi
     Templo y Ágora) y la barra de la página. Dibuja el botón "Voy" con su festejo (EncuentroCta) y, si el
     encuentro tiene un enlace cargado y el alumno ya está anotado, el botón del enlace EN ESE MISMO LUGAR
     (EncuentroLinkButton). Al anotarse: termina el festejo, "Sumaste ✦N" queda un momento a la vista
     (`LINK_REVEAL_HOLD_MS`), se va hacia arriba desvaneciéndose y entra el botón del enlace. Abrir la
     pantalla ya anotado muestra el enlace de entrada, sin animación; si el admin carga el enlace después,
     la pastilla "Sumaste" se va igual y aparece el botón. Sin enlace, todo queda como siempre.
     La regla sale de dos funciones puras (`celebratingAfterPhase`, `showsLinkButton`). El movimiento usa
     solo `transform` y `opacity` y vive dentro de `prefers-reduced-motion: no-preference`: sin movimiento
     el cambio es directo. Presentacional: avisa `attend`, no habla con la API.
     2026-12-04: con `replacesLink` (el admin eligió reemplazar "Voy" por el botón del enlace) el botón de
     anotarse se dibuja como el del enlace, con su texto y la misma ficha de Aura, y al tocarlo abre el enlace
     y anota (EncuentroCta). Ya anotado todo sigue igual: el botón del enlace de `link`. -->
<template>
  <span class="enc-attend" :class="{ 'enc-attend--wide': wide }">
    <Transition name="enc-attend" mode="out-in">
      <EncuentroLinkButton
        v-if="showLink && link"
        key="link"
        :label="link.label"
        :url="link.url"
        :premium="link.premium"
        :wide="wide"
      />
      <EncuentroCta
        v-else
        key="cta"
        :label="replacesLink?.label ?? label"
        :link="replacesLink"
        :ariaLabel="ariaLabel"
        :aura="aura"
        :earned="earned"
        :going="going"
        :busy="busy"
        :wide="wide"
        :invite="invite"
        :encuentro-id="encuentroId"
        @attend="emit('attend')"
        @phase="onPhase"
      />
    </Transition>
  </span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import EncuentroCta from 'src/components/EncuentroCta.vue'
import EncuentroLinkButton from 'src/components/EncuentroLinkButton.vue'
import {
  LINK_REVEAL_HOLD_MS,
  celebratingAfterPhase,
  showsLinkButton,
  type CtaPhase,
  type EncuentroLink,
} from 'src/utils/encuentro-view'

const props = withDefaults(
  defineProps<{
    /** El botón del enlace para quien ya está anotado (`goingLinkButton`), o null si no hay. */
    link: EncuentroLink | null
    /** El botón del enlace en el lugar de "Voy" (`replacesGoingLinkButton`), o null: botón de siempre. */
    replacesLink?: EncuentroLink | null
    // Lo que sigue es lo que recibe EncuentroCta, sin cambios.
    label: string
    ariaLabel: string
    aura: number | null
    earned: number
    going: boolean
    busy: boolean
    wide?: boolean
    invite?: boolean
    encuentroId?: number | null
  }>(),
  { wide: false, invite: false, encuentroId: null, replacesLink: null },
)

const emit = defineEmits<{ attend: [] }>()

/** El festejo de anotarse ("Sumaste") todavía ocupa el lugar: el botón del enlace espera. */
const celebrating = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

function clearTimer(): void {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
}

function onPhase(phase: CtaPhase): void {
  clearTimer()
  celebrating.value = celebratingAfterPhase(phase, celebrating.value)
  // Confirmado y con el festejo recién terminado: "Sumaste" se queda un momento y después suelta el lugar.
  if (phase === 'going' && celebrating.value) {
    timer = setTimeout(() => {
      timer = null
      celebrating.value = false
    }, LINK_REVEAL_HOLD_MS)
  }
}

const showLink = computed(() => showsLinkButton(props.link, props.going, celebrating.value))

onBeforeUnmount(clearTimer)
</script>

<style scoped lang="scss">
// El envoltorio es la caja que ubica quien lo usa (a la derecha en el pie de la tarjeta, a lo ancho en la
// barra): así el lugar es el mismo para el botón de anotarse y para el del enlace.
.enc-attend {
  display: inline-flex;
  flex: 0 1 auto;
  justify-content: flex-end;
  min-width: 0;
  max-width: 100%;

  &--wide {
    display: flex;
    width: 100%;
  }

  @media (prefers-reduced-motion: no-preference) {
    // "Sumaste ✦N" se va hacia arriba desvaneciéndose...
    > .enc-attend-leave-active {
      transition:
        transform 360ms cubic-bezier(0.4, 0, 0.8, 0.4),
        opacity 360ms ease-in;
      pointer-events: none;
    }

    > .enc-attend-leave-to {
      transform: translateY(-18px);
      opacity: 0;
    }

    // ...y lo que sigue (el botón del enlace) sube a su lugar.
    > .enc-attend-enter-active {
      transition:
        transform 300ms cubic-bezier(0.2, 0.8, 0.2, 1),
        opacity 240ms ease-out;
    }

    > .enc-attend-enter-from {
      transform: translateY(8px);
      opacity: 0;
    }
  }
}
</style>
