<template>
  <!-- Pantalla PROVISORIA de Ágora (fase 220, D-16): la reemplaza entera la fase 221 y nunca llega
       a las tiendas así (D-05). Sin lógica, sin datos y sin nada tocable. -->
  <q-page class="agora-page">
    <span class="agora-page__ring" aria-hidden="true">
      <q-icon :name="agoraIcon" size="44px" />
    </span>
    <h1 class="agora-page__title">{{ AGORA_TAB_LABEL }}</h1>
    <p class="agora-page__text">{{ AGORA_PLACEHOLDER_COPY.text }}</p>
    <span class="agora-page__soon">{{ AGORA_PLACEHOLDER_COPY.soon }}</span>
  </q-page>
</template>

<script setup lang="ts">
import { AGORA_PLACEHOLDER_COPY, AGORA_TAB_LABEL } from 'src/constants/oraculo-copy'
import { navTabIcon } from 'src/utils/nav-tabs'

// El ícono sale de la lista de botones de la barra: no se repite su nombre acá.
const agoraIcon = navTabIcon('agora')
</script>

<style scoped lang="scss">
@import 'src/css/brand';
@import 'src/css/premium-card';

.agora-page {
  background-color: transparent; // se ve el fondo del layout
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 32px;
}

.agora-page__ring {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 92px;
  height: 92px;
  border-radius: 50%;
  background: #fff;
  border: 1px solid $pd-light-line;
  box-shadow: 0 8px 22px rgba(150, 89, 58, 0.14);
  color: $pd-terra-ink;
}

.agora-page__title {
  margin: 24px 0 0;
  font-family: 'Cinzel', serif;
  font-weight: 700;
  font-size: 28px;
  line-height: 1.1;
  letter-spacing: 0.08em;
  color: $pd-ink;
}

.agora-page__text {
  margin: 8px 0 0;
  max-width: 320px;
  font-family: 'Geologica', sans-serif;
  font-weight: 400;
  font-size: 14px;
  line-height: 1.5;
  color: $pd-ink-2;
}

.agora-page__soon {
  display: inline-flex;
  align-items: center;
  margin-top: 16px;
  min-height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  background: $pd-surface;
  color: $pd-cream;
  font-family: 'Geologica', sans-serif;
  font-weight: 600;
  font-size: 12px;
  letter-spacing: 0.04em;
}
</style>
