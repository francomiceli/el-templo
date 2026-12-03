<template>
  <!-- Sketch 051: un texto armado en partes (lo fuerte en negrita, el número de Aura en dorado con su chispa). Sin
       HTML crudo: cada parte sale por `{{ }}`. -->
  <template v-for="(part, index) in parts" :key="index"
    ><b v-if="part.kind === 'strong'" class="olimpo-rich__strong">{{ part.text }}</b
    ><span v-else-if="part.kind === 'aura'" class="olimpo-rich__aura"
      >{{ part.text }}<i class="olimpo-rich__spark" aria-hidden="true">✦</i></span
    ><template v-else>{{ part.text }}</template></template
  >
</template>

<script setup lang="ts">
import type { OlimpoTextPart } from 'src/types/agora'

defineProps<{
  parts: OlimpoTextPart[]
}>()
</script>

<style scoped lang="scss">
@import 'src/css/premium-card';

.olimpo-rich {
  &__strong {
    color: $pd-terra-text-strong;
    font-weight: 700;
  }

  // El único dorado: el Aura.
  &__aura {
    color: $pd-gold-bright;
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
  }

  &__spark {
    margin-left: 0.18em;
    font-style: normal;
    font-size: 0.78em;
  }
}
</style>
