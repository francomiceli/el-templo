<!-- Sketch 048: el aviso corto de la portada de Ágora, un cuadro de borde punteado a todo el ancho. Sirve para
     "No hay encuentros próximos" (título y texto) y para lo que no se pudo cargar (texto y "Reintentar").
     Presentacional: avisa con `retry`. -->
<template>
  <div class="agora-notice" :role="retryLabel ? 'alert' : undefined">
    <p v-if="title" class="agora-notice__title">{{ title }}</p>
    <p class="agora-notice__text">{{ text }}</p>
    <button v-if="retryLabel" type="button" class="agora-notice__retry" @click="emit('retry')">
      {{ retryLabel }}
    </button>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title?: string | null
    text: string
    /** Con texto, el aviso lleva el botón para volver a pedir. */
    retryLabel?: string | null
  }>(),
  { title: null, retryLabel: null },
)

const emit = defineEmits<{ retry: [] }>()
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/premium-card';

.agora-notice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 12px 14px;
  border: 1.5px dashed $pd-light-edge;
  border-radius: 14px;
  text-align: center;

  &__title {
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 14.5px;
    line-height: 1.2;
    color: $pd-ink;
  }

  &__text {
    margin: 0;
    font-family: 'Geologica', sans-serif;
    font-size: 13.5px;
    line-height: 1.4;
    color: $pd-ink-2;
  }

  &__retry {
    @include pd-cta(44px);
    @include pd-cta-secondary-light;
    width: auto;
    min-width: 96px;
    margin-top: 4px;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }
  }
}
</style>
