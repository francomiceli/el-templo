<template>
  <span
    v-if="showPhoto"
    class="roster-avatar"
    :class="{ 'roster-avatar--attended': attended === true }"
  >
    <q-avatar
      size="32px"
      class="roster-avatar__photo cursor-pointer"
      role="button"
      tabindex="0"
      :aria-label="`Ampliar la foto de ${name}`"
      @click.stop="open = true"
      @keyup.enter.stop="open = true"
    >
      <img :src="photoUrl ?? ''" :alt="`Foto de ${name}`" loading="lazy" @error="failed = true" />
    </q-avatar>
    <q-icon
      v-if="attended === true"
      name="check_circle"
      color="positive"
      size="16px"
      class="roster-avatar__check"
      aria-label="Asistió"
    />

    <q-dialog v-model="open">
      <q-card class="roster-avatar__card">
        <q-img
          v-close-popup
          :src="photoUrl ?? ''"
          :ratio="1"
          :alt="`Foto de ${name}`"
          class="cursor-pointer"
        />
        <q-card-section class="q-py-sm text-subtitle2 text-center">{{ name }}</q-card-section>
      </q-card>
    </q-dialog>
  </span>
  <q-icon v-else :name="fallbackIcon" :color="fallbackColor" size="md" />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';

/**
 * Cara del alumno en la lista de la clase de Horarios (pedido de Franco, 2026-12-10). Ocupa el
 * mismo lugar y el mismo tamaño (32px) que el círculo de asistencia, así no agrega espacio:
 *
 * - Con foto: la foto en círculo; si ya asistió, borde verde y un tilde chico encima. Al
 *   tocarla se abre agrandada (y se cierra tocándola de nuevo).
 * - Sin foto, o si la imagen no carga (la URL firmada vence a las 2 h): el círculo de siempre.
 *
 * `attended` sin definir = lista sin asistencia (reservas a futuro): sin foto va una silueta
 * gris, para que los nombres queden alineados.
 */
const props = defineProps<{
  photoUrl?: string | null;
  name: string;
  attended?: boolean | null;
}>();

const open = ref(false);
const failed = ref(false);

// Una URL nueva (otra hora, otra foto) merece otro intento.
watch(
  () => props.photoUrl,
  () => {
    failed.value = false;
  }
);

const showPhoto = computed(() => Boolean(props.photoUrl) && !failed.value);

const fallbackIcon = computed(() => {
  if (props.attended === true) return 'check_circle';
  if (props.attended === false) return 'radio_button_unchecked';
  return 'account_circle';
});
const fallbackColor = computed(() => (props.attended === true ? 'positive' : 'grey-4'));
</script>

<style scoped>
.roster-avatar {
  position: relative;
  display: inline-flex;
  width: 32px;
  height: 32px;
}
.roster-avatar__photo {
  box-sizing: border-box;
  border: 2px solid #e0e0e0;
}
.roster-avatar--attended .roster-avatar__photo {
  border-color: var(--q-positive);
}
.roster-avatar__photo img {
  object-fit: cover;
}
.roster-avatar__check {
  position: absolute;
  right: -5px;
  bottom: -5px;
  background: #fff;
  border-radius: 50%;
}
.roster-avatar__card {
  width: 420px;
  max-width: 92vw;
}
</style>
