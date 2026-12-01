<template>
  <span class="novelty-dot" aria-hidden="true" />
  <span class="novelty-dot__sr">{{ ORACULO_DOT_LABELS.card }}</span>
</template>

<script setup lang="ts">
/**
 * Fase 220 (D-12, DP-23): punto de novedad dentro de una tarjeta, al lado del rótulo. El punto es
 * decorativo (`aria-hidden`) y la palabra "Novedad" va solo para lector de pantalla, así el aviso no
 * depende solo del color. El aspecto sale del mixin `pd-novelty-dot`, el mismo del botón de la barra.
 * Sin props ni eventos: quien lo usa decide cuándo mostrarlo.
 */
import { ORACULO_DOT_LABELS } from 'src/constants/oraculo-copy'
</script>

<style lang="scss" scoped>
@import 'src/css/premium-card';

.novelty-dot {
  @include pd-novelty-dot;
  display: inline-block;
  margin-left: 8px;
  vertical-align: 0;
}

.novelty-dot__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
