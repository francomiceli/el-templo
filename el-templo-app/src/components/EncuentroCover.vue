<!-- Fase 219 (D-23): portada de un encuentro. Foto subida por el gerente (URL del R2 propio, T-219-40) o
     uno de los dibujos de la casa (constantes de la app, como data URI). Siempre va en un `<img>`: nunca
     se inyecta HTML. Es decorativa (`alt=""` por defecto: el título está en el texto de al lado). Llena
     el contenedor (`object-fit: cover`); el contenedor pone el tamaño y el radio. -->
<template>
  <img class="enc-cover" :src="src" :alt="alt" loading="lazy" @error="onError" />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  DEFAULT_COVER_KEY,
  ENCUENTRO_COVER_KEYS,
  ENCUENTRO_COVERS,
  type EncuentroCoverKey,
} from 'src/constants/encuentro-covers'
import type { MemberEncuentro } from 'src/types/encuentros'

const props = withDefaults(
  defineProps<{
    cover: MemberEncuentro['cover']
    alt?: string
  }>(),
  { alt: '' },
)

const photoFailed = ref(false)

// Otra foto (otra URL) vuelve a intentar con la imagen.
watch(
  () => props.cover.url,
  () => {
    photoFailed.value = false
  },
)

function isCoverKey(key: string | null): key is EncuentroCoverKey {
  return key !== null && (ENCUENTRO_COVER_KEYS as readonly string[]).includes(key)
}

const drawingSrc = computed(() => {
  const key = isCoverKey(props.cover.key) ? props.cover.key : DEFAULT_COVER_KEY
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(ENCUENTRO_COVERS[key].svg)}`
})

const src = computed(() => {
  const { kind, url } = props.cover
  if (kind === 'foto' && url && !photoFailed.value) return url
  return drawingSrc.value
})

/** Una foto que no carga (URL vencida o borrada) cae al dibujo por defecto. */
function onError(): void {
  if (props.cover.kind === 'foto') photoFailed.value = true
}
</script>

<style scoped lang="scss">
.enc-cover {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
