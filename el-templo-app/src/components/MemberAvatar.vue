<template>
  <!-- Fase 214 (plan 21): foto o iniciales de una persona, en los tamaños del UI-SPEC. No es un
       botón: quien lo usa lo envuelve. La imagen lleva `alt=""` porque el nombre ya está en el
       texto de al lado. -->
  <span
    class="member-avatar"
    :class="[
      ringClass,
      {
        'member-avatar--initials': !showImage,
        'member-avatar--ivory': !showImage && tone === 'ivory',
        'member-avatar--aura': !showImage && auraHint !== null,
        'member-avatar--locked': showLock,
      },
    ]"
    :style="{ '--ma-size': `${size}px` }"
  >
    <img
      v-if="showImage"
      class="member-avatar__img"
      :src="url ?? undefined"
      alt=""
      referrerpolicy="no-referrer"
      @error="onImageError"
    />
    <span v-else-if="auraHint !== null" class="member-avatar__aura" aria-hidden="true"
      >+{{ auraHint }}</span
    >
    <span v-else class="member-avatar__initials" :class="initialsClass" aria-hidden="true">{{
      initials
    }}</span>

    <!-- Hotfix 2026-12-07: sin foto y sin poder subirla (no aparece en la comunidad), el contenido
         se ve borroso con un candado encima. -->
    <span v-if="showLock" class="member-avatar__lock" aria-hidden="true">
      <q-icon name="lock" :size="lockIconSize" />
    </span>

    <span
      v-if="showBadge && badge === 'review' && !showLock"
      class="member-avatar__badge member-avatar__badge--review"
      aria-hidden="true"
    >
      <q-icon name="schedule" size="14px" />
    </span>
    <span
      v-else-if="showBadge && badge === 'camera' && !showLock"
      class="member-avatar__badge member-avatar__badge--camera"
      aria-hidden="true"
    >
      <q-icon name="photo_camera" size="16px" />
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

type AvatarSize = 28 | 32 | 40 | 48 | 52 | 56 | 64 | 120 | 160

const props = withDefaults(
  defineProps<{
    size: AvatarSize
    url: string | null
    firstName: string | null
    lastInitial?: string | null
    /** Aro: dorado (solo cuando se ve la ficha de Aura) o blanco. */
    ring?: 'gold' | 'white' | null
    /**
     * Insignia: `review` (foto en revisión) o `camera` (invita a subir una foto). En los tamaños
     * 28, 32 y 40 (bandeja y card de regalo, fase 215) no se dibuja: no entra sin tapar la cara.
     */
    badge?: 'review' | 'camera' | null
    /**
     * Fase 220.1 (UI-SPEC §2.2): Aura que suma cargar la foto. Con un número y sin imagen, el círculo
     * muestra "+N" en dorado en vez de las iniciales. Solo lo usa el avatar propio de Perfil; no se
     * combina con `ring`.
     */
    auraHint?: number | null
    /**
     * Hotfix 2026-12-07: no puede subir foto porque no aparece en la comunidad. Sin imagen, las
     * iniciales o el "+N" se ven borrosos con un candado encima, y no se dibuja la insignia.
     */
    locked?: boolean
    /**
     * Color del círculo de las iniciales (sin foto). `ivory`: marfil con iniciales terracota, para ir sobre
     * una superficie terracota donde el círculo de siempre se pierde (portada de Ágora, sketch 048).
     */
    tone?: 'terracotta' | 'ivory'
  }>(),
  {
    lastInitial: null,
    ring: null,
    badge: null,
    auraHint: null,
    tone: 'terracotta',
    locked: false,
  },
)

const emit = defineEmits<{
  /** Primera vez que la imagen falla (URL vencida): el encabezado vuelve a pedir `/me`. */
  'image-error': []
}>()

const failed = ref(false)

// Una URL nueva (otra foto, o la firma renovada) vuelve a intentar con la imagen.
watch(
  () => props.url,
  () => {
    failed.value = false
  },
)

const showImage = computed(() => !!props.url && !failed.value)
const showLock = computed(() => props.locked && !showImage.value)
// El candado ocupa cerca de un tercio del círculo.
const lockIconSize = computed(() => `${Math.max(14, Math.round(props.size * 0.36))}px`)

const initials = computed(() => {
  const first = props.firstName?.trim().charAt(0) ?? ''
  const last = props.lastInitial?.trim().charAt(0) ?? ''
  return `${first}${last}`.toUpperCase()
})

const ringClass = computed(() => (props.ring ? `member-avatar--ring-${props.ring}` : ''))

const showBadge = computed(() => props.size !== 28 && props.size !== 32 && props.size !== 40)

// Label numérico 13 para 32 y 40 (fase 215), Heading 18 para las caras de 48 y 56 y Display 22 para el
// resto (UI-SPEC, Tipografía).
const initialsClass = computed(() => {
  if (props.size === 28) return 'member-avatar__initials--tiny'
  if (props.size === 32 || props.size === 40) return 'member-avatar__initials--label'
  return props.size === 48 || props.size === 56
    ? 'member-avatar__initials--heading'
    : 'member-avatar__initials--display'
})

function onImageError(): void {
  if (failed.value) return
  failed.value = true
  emit('image-error')
}
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.member-avatar {
  position: relative;
  display: inline-block;
  flex: none;
  width: var(--ma-size);
  height: var(--ma-size);
  border-radius: 50%;
  vertical-align: middle;

  &--ring-gold {
    box-shadow:
      0 0 0 2px $pd-gold-tint,
      0 0 0 4px $pd-gold;
  }

  &--ring-white {
    box-shadow:
      0 0 0 2px rgba(255, 255, 255, 0.55),
      0 0 0 4px #fff;
  }

  &__img {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
  }

  // Iniciales blancas sobre terracota: blanco / #a35f3c 4.9:1.
  &--initials {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, $pd-btn-a, $pd-btn-b);
  }

  // Sketch 048: sobre la tarjeta terracota de la portada de Ágora. #7e4529 sobre #f6ecdd da 7:1.
  // Va DESPUÉS de `&--initials` para pisarle el fondo.
  &--ivory {
    background: $pd-terra-btn-bg;
  }

  &--ivory &__initials {
    color: $pd-btn-b;
  }

  // Fase 220.1 (UI-SPEC §2.2): sin foto y con Aura que sumar, marfil con borde dorado y "+N" en dorado
  // oscuro ($pd-aura-deep sobre #f6e7b9 da 5.9:1; el sketch lo dibujaba en blanco y no llegaba a 3:1).
  // Va DESPUÉS de `&--initials` para pisarle el fondo terracota. #fffdf6 y #f6e7b9 no tienen token.
  &--aura {
    background: radial-gradient(circle at 50% 45%, #fffdf6, #f6e7b9);
    box-shadow: inset 0 0 0 2px $pd-gold;
  }

  &__aura {
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 23px;
    line-height: 1;
    letter-spacing: -0.03em;
    color: $pd-aura-deep;
    user-select: none;
  }

  &__initials {
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    line-height: 1.2;
    color: #fff;
    user-select: none;

    // Pila de caras de la fila "N anotados" (28 px).
    &--tiny {
      font-size: 10px;
    }

    &--label {
      font-size: 13px;
    }

    &--heading {
      font-size: 18px;
    }

    &--display {
      font-size: 22px;
    }
  }

  // Hotfix 2026-12-07: foto que no se puede subir. El contenido se desenfoca y el candado va encima,
  // en tinta terracota sobre un velo claro.
  &--locked &__aura,
  &--locked &__initials {
    filter: blur(3px);
    opacity: 0.75;
  }

  &__lock {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: rgba(255, 253, 246, 0.35);
    color: $pd-terra-ink;
  }

  &__badge {
    position: absolute;
    right: -4px;
    bottom: -4px;
    display: grid;
    place-items: center;
    border-radius: 50%;

    &--review {
      width: 20px;
      height: 20px;
      background: $pd-light-surface;
      color: $pd-terra-ink;
    }

    &--camera {
      width: 24px;
      height: 24px;
      background: $pd-terra-ink;
      color: #fff;
    }
  }
}
</style>
