<template>
  <!-- Fase 214 (plan 23): encabezado único de Mi Templo (UI-SPEC, Pantalla 1, D-25 a D-27, D-53,
       D-60, D-61, D-66). Se monta una sola vez en celular y otra en escritorio (nunca las dos): foto,
       nombre, monedas de hazañas, invitación de la foto y ficha de Aura (fase 226, D-12 y D-13: las
       monedas ocupan el lugar del sello y de la antigüedad). Sin "Hola", fecha, contador ni selector
       de nivel. -->
  <div class="mth">
    <!-- Cargando: esqueleto con el alto final, sin saltos (D-08) -->
    <template v-if="!profile">
      <q-skeleton animation="none" type="circle" class="mth__sk-photo" />
      <div class="mth__text">
        <q-skeleton animation="none" type="text" class="mth__sk-name" />
        <AchievementMedals :data="null" :loading="true" />
      </div>
      <q-skeleton animation="none" type="rect" width="68px" class="mth__sk-chip" />
    </template>

    <template v-else>
      <button
        type="button"
        class="mth__photo"
        :aria-label="photoAriaLabel"
        @click="photoOpen = true"
      >
        <MemberAvatar
          v-if="shownUrl"
          :size="PHOTO_SIZE"
          :url="shownUrl"
          :first-name="profile.firstName ?? null"
          :last-initial="lastInitial"
          :ring="auraVisible ? 'gold' : 'white'"
          :badge="pendingUrl ? 'review' : null"
          @image-error="onImageError"
        />
        <span
          v-else
          class="mth__photo-empty"
          :class="{
            'mth__photo-empty--aura': photoAura !== null,
            'mth__photo-empty--locked': photoLocked,
          }"
          aria-hidden="true"
        >
          <span v-if="photoAura !== null" class="mth__photo-plus">+{{ photoAura }}</span>
          <q-icon v-else name="add_a_photo" size="24px" class="mth__photo-add" />
          <!-- Hotfix 2026-12-07: sin aparecer en la comunidad no se sube foto: borroso + candado. -->
          <span v-if="photoLocked" class="mth__photo-lock"><q-icon name="lock" size="20px" /></span>
        </span>
      </button>

      <div class="mth__text">
        <h1 class="mth__name">
          <span class="mth__name-text" :style="nameStyle">{{ firstName }}</span>
        </h1>
        <AchievementMedals :data="achievementsStore.data" :loading="achievementsStore.loading" />
        <!-- #17: sin foto, la invitación a subirla, en su propio renglón debajo de las monedas. -->
        <button
          v-if="subline?.kind === 'cta'"
          type="button"
          class="mth__cta"
          @click="photoOpen = true"
        >
          {{ subline.text }}
        </button>
      </div>

      <AuraChip
        v-if="auraValue !== null"
        :value="celebration.chipValue.value ?? auraValue"
        :pulse="celebration.chipPulse.value"
        :plus="celebration.plusAmount.value"
        @open="auraOpen = true"
      />
    </template>

    <!-- Fase 215 (#33): celebración de Aura. Cuelga del encabezado, debajo de la ficha. -->
    <AuraCelebrationCard
      v-if="celebration.card.value"
      :card="celebration.card.value"
      :shown="celebration.shown.value"
      @open="openDetailFromCelebration"
    />

    <ProfilePhotoSheet v-model="photoOpen" />
    <AuraDetailSheet v-if="auraValue !== null" v-model="auraOpen" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from 'src/stores/useUserStore'
import { useAchievementsStore } from 'src/stores/useAchievementsStore'
import { headerFirstName, headerNameFit, headerSubline } from 'src/utils/mi-templo-header'
import { photoButtonAria } from 'src/utils/photo-aura-hint'
import { LOCKED_PHOTO_ARIA } from 'src/utils/photo-upload-lock'
import { shownPhotoUrl } from 'src/utils/bar-profile-photo'
import MemberAvatar from 'src/components/MemberAvatar.vue'
import AchievementMedals from 'src/modules/share/components/AchievementMedals.vue'
import AuraChip from 'src/components/AuraChip.vue'
import ProfilePhotoSheet from 'src/components/ProfilePhotoSheet.vue'
import AuraDetailSheet from 'src/components/AuraDetailSheet.vue'
import AuraCelebrationCard from 'src/components/AuraCelebrationCard.vue'
import { useAuraApi } from 'src/composables/useAuraApi'
import { useAuraBumpRequest } from 'src/composables/useAuraBump'
import { useAuraCelebration } from 'src/composables/useAuraCelebration'
import { prefersReducedMotion } from 'src/utils/reduced-motion'

const userStore = useUserStore()
const achievementsStore = useAchievementsStore()
const route = useRoute()
const router = useRouter()

const profile = computed(() => userStore.profile)
const photo = computed(() => profile.value?.photo ?? null)
const approvedUrl = computed(() => photo.value?.url ?? null)
const pendingUrl = computed(() => photo.value?.pendingUrl ?? null)
// Con una aprobada se muestra esa; si solo hay una pendiente, se muestra la pendiente con la insignia.
const shownUrl = computed(() => shownPhotoUrl(photo.value))

// 2026-12-13 (pedido de Franco): la foto con su aro, el nombre con las monedas y la ficha de Aura
// miden lo mismo de alto (`--mth-bar` en los estilos). El aro sale 4 px por lado afuera de la foto,
// así que la foto mide 8 px menos que la barra. 2026-12-14: la barra bajó de 64 a 56 px; esa noche
// volvió a 62 (Franco: poco aire entre el nombre y las monedas; la foto y la ficha crecen igual).
const PHOTO_SIZE = 54

// 2026-12-14 (Franco): solo el nombre, sin apellido. Si es largo ("María de los Ángeles") se achica
// la letra hasta que entre: los estilos dividen el ancho de la columna por el ancho estimado del
// nombre (`--name-em`); `--name-fallback` es el tamaño fijo para los navegadores sin `cqw`.
const firstName = computed(() => headerFirstName(profile.value?.firstName))
const nameStyle = computed(() => {
  const fit = headerNameFit(firstName.value)
  return { '--name-em': String(fit.widthEm), '--name-fallback': `${fit.fallbackPx}px` }
})
const lastInitial = computed(() => profile.value?.lastName?.trim().charAt(0) ?? null)

// null con el módulo apagado (o sin dato): no hay ficha y el aro de la foto es blanco.
const auraValue = computed<number | null>(() =>
  userStore.auraVisible ? (profile.value?.auraEarned ?? null) : null,
)
const auraVisible = computed(() => auraValue.value !== null)

// Fase 220.1 (D-12, D-13): Aura que suma cargar la foto, o null. La regla vive en el store (una sola
// cuenta para Mi Templo y Perfil).
const photoAura = computed(() => userStore.profilePhotoAura)
// Hotfix 2026-12-07: no aparece en la comunidad (o es menor): la zona vacía se ve bloqueada. Tocarla
// abre la hoja, que le ofrece aparecer.
const photoLocked = computed(() => userStore.photoUploadLockState !== 'open')

const subline = computed(() =>
  headerSubline({
    hasShownPhoto: approvedUrl.value !== null,
    hasPendingPhoto: pendingUrl.value !== null,
    auraVisible: auraVisible.value,
    photoAura: photoAura.value,
  }),
)

const photoAriaLabel = computed(() =>
  photoLocked.value && !shownUrl.value
    ? LOCKED_PHOTO_ARIA
    : photoButtonAria({ photo: photo.value, photoAura: photoAura.value }),
)

const photoOpen = ref(false)
const auraOpen = ref(false)

// Fase 226 (plan 12): las monedas de la barra. Se vuelven a pedir cada vez que se entra a Mi Templo
// (así, después de compartir o de ganar una hazaña, se ve lo nuevo); el pedido en vuelo se comparte.
// El store se vacía al cerrar sesión (plan 10).
watch(
  () => route.name,
  (name) => {
    if (name === 'mi-templo') void achievementsStore.load()
  },
  { immediate: true },
)

// Fase 215 (#33): celebración de Aura. Se consulta al montar (el encabezado solo existe en Mi
// Templo) y al volver a primer plano estando acá. Solo se muestra con perfil cargado y Aura prendida
// (encabezado visible) y la app en primer plano; si no, no se muestra ni se manda el `ack`.
const auraApi = useAuraApi()
const celebration = useAuraCelebration({
  canShow: () =>
    profile.value !== null && auraValue.value !== null && document.visibilityState === 'visible',
  fetchCelebration: () => auraApi.getCelebration(),
  ack: (upToId) => auraApi.ackCelebration(upToId),
  onTotal: (total) => userStore.setAuraEarned(total),
  reducedMotion: prefersReducedMotion,
})

// Sketch 047: al anotarse a un encuentro en Mi Templo el contador late y cuenta lo ganado, sin abrir la
// tarjeta de festejo. La página lo pide con `requestAuraBump` (el encabezado vive en MainLayout, la
// página no tiene una referencia a él). Sin Aura prendida no hay contador y no se hace nada.
function bumpAura(amount: number): void {
  if (auraValue.value === null) return
  celebration.bump(auraValue.value, amount)
}
defineExpose({ bumpAura })

const bumpRequest = useAuraBumpRequest()
watch(bumpRequest, (pending) => {
  if (pending === null) return
  bumpRequest.value = null
  bumpAura(pending.amount)
})

// Con el perfil listo y la Aura prendida (al montar, o cuando el perfil termina de cargar).
watch(
  () => profile.value !== null && auraValue.value !== null,
  (ready) => {
    if (ready) void celebration.check()
  },
  { immediate: true },
)

function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') void celebration.check()
}

onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))

onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  celebration.cleanup()
})

/** Tocar la tarjeta abre el detalle de Aura y la cierra. */
function openDetailFromCelebration(): void {
  celebration.dismiss()
  auraOpen.value = true
}

// Fase 215: destino de la push y del aviso de un regalo (`/mi-templo?aura=detalle`). Solo se reconoce
// el valor exacto `detalle` y solo abre el detalle PROPIO de Aura (T-215-21-01). Con el módulo apagado
// (`auraValue` null) no se abre nada y el socio queda en Mi Templo. El parámetro se limpia siempre,
// conservando el resto de la consulta y el hash. Se espera a que haya perfil: sin él todavía no se
// sabe si el módulo está prendido y limpiar antes haría perder el aviso. Funciona al montar y si el
// parámetro llega con la página ya montada (watch inmediato).
watch(
  () => [route.query.aura, profile.value !== null] as const,
  ([aura, hasProfile]) => {
    if (aura !== 'detalle' || !hasProfile) return
    if (auraValue.value !== null) auraOpen.value = true
    const query = { ...route.query }
    delete query.aura
    void router.replace({ path: route.path, query, hash: route.hash })
  },
  { immediate: true },
)

// URL firmada vencida (Pitfall 9): se vuelve a pedir `/me` UNA sola vez; después quedan las
// iniciales (T-214-23-01). Si la foto cambia y vuelve a fallar, no se insiste.
let refetchedOnce = false

function onImageError(): void {
  if (refetchedOnce) return
  refetchedOnce = true
  void userStore.refreshProfile()
}
</script>

<style scoped lang="scss">
@import 'src/css/brand';
@import 'src/css/premium-card';

.mth {
  // La tarjeta de celebración de Aura (fase 215, #33) cuelga de acá.
  // Alto común de los tres bloques: la foto con su aro, nombre + monedas y la ficha de Aura.
  // 56 = foto de 48 con su aro = renglón del nombre (24) + moneda más grande (32).
  --mth-bar: 62px;
  --aura-chip-height: var(--mth-bar);

  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  // Los 16 de los costados (12 por debajo de 360) son los mismos de la barra del logo en
  // MainLayout.vue: el logo arranca donde arranca la foto.
  padding: 8px 16px 16px;
  border-radius: inherit;
  background: linear-gradient(135deg, $brand-terracotta 0%, $brand-aged-gold 100%);

  // Pantallas angostas: menos aire a los costados y entre bloques, para que las cuatro monedas sigan
  // entrando en un renglón.
  @media (max-width: 359px) {
    gap: 10px;
    padding-right: 12px;
    padding-left: 12px;
  }

  &__photo {
    flex: none;
    // El botón mide el alto de la barra. La foto va centrada y mide 8 px menos: su aro dorado/blanco
    // (4 px por lado) llega justo al borde del botón. El círculo vacío ocupa el botón entero.
    position: relative;
    display: grid;
    place-items: center;
    width: var(--mth-bar);
    height: var(--mth-bar);
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  }

  &__photo-empty {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    border: 2px dashed rgba(255, 255, 255, 0.85);
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.18);
    color: #fff;
    box-sizing: border-box;
  }

  // Fase 220.1: quien todavía puede cobrar el Aura de la foto ve "+N" en el círculo vacío. Franco,
  // 2026-12-12: solo el "+N", en un círculo gris oscuro con borde punteado que se lea como un lugar
  // que falta llenar (sin renglón de abajo ni insignia de cámara). $pd-gold-bright sobre $pd-ink-2:
  // ~5:1. Nada se mueve.
  &__photo-empty--aura {
    position: relative;
    border: 2px dashed rgba($pd-aura-ivory-a, 0.7);
    background: $pd-ink-2;
    color: $pd-gold-bright;
  }

  &__photo-empty--locked {
    position: relative;

    .mth__photo-plus,
    .mth__photo-add {
      filter: blur(3px);
      opacity: 0.75;
    }
  }

  &__photo-lock {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    border-radius: 50%;
    // Blanco sobre los dos fondos: el terracota translúcido y el gris oscuro del "+N".
    color: #fff;
  }

  &__photo-plus {
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 19px;
    line-height: 1;
    letter-spacing: -0.03em;
  }

  // El nombre arriba y las monedas abajo, al ras de la foto y de la ficha. Con la invitación de la
  // foto (un renglón más) la columna crece: por eso es un alto mínimo.
  &__text {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-width: 0;
    min-height: var(--mth-bar);
  }

  // El renglón del nombre es un contenedor de tamaño en línea: su ancho (el de la columna, ya
  // recortado por la foto y la ficha) es el `100cqw` con el que se calcula la letra. Nada se mide
  // desde JavaScript.
  &__name {
    container-type: inline-size;
    display: flex;
    align-items: center;
    min-width: 0;
    height: 24px;
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 600;
    line-height: 24px;
    color: #fff;
  }

  // La letra: 22 px, o menos si el nombre es largo, con piso en 13 (ahí recién corta con puntos
  // suspensivos). Sin `cqw` (iOS 15 o menos) queda el tamaño fijo que calculó `headerNameFit`.
  &__name-text {
    min-width: 0;
    overflow: hidden;
    // Un poco de aire a la derecha: sin esto la caja mide justo lo que el texto y le recorta el borde
    // a la última letra. La cuenta de la letra lo descuenta (el `+ 0.1`), así no corta antes.
    padding-right: 0.1em;
    font-size: var(--name-fallback, 22px);
    text-overflow: ellipsis;
    white-space: nowrap;

    @supports (width: 1cqw) {
      font-size: clamp(13px, calc(100cqw / (var(--name-em, 4) + 0.1)), 22px);
    }
  }

  // #17: invitación a subir la foto, en su propio renglón debajo de las monedas; el área
  // tocable llega a 44 px con padding y margen negativo, sin agrandar el encabezado.
  &__cta {
    display: block;
    max-width: 100%;
    margin: -4px 0 -14px;
    padding: 14px 0;
    border: 0;
    background: none;
    font-family: 'Geologica', sans-serif;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.3;
    color: #fff;
    text-align: left;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;

    &:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  }

  // Esqueletos (D-08): anchos fijos con tope al ancho disponible para que a 360 px nada desborde.
  &__sk-photo {
    flex: none;
    width: var(--mth-bar);
    height: var(--mth-bar);
  }

  &__sk-name {
    width: 160px;
    max-width: 100%;
  }

  &__sk-chip {
    flex: none;
    height: var(--mth-bar);
    border-radius: 14px;
  }
}
</style>
