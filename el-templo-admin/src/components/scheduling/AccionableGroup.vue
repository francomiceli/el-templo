<template>
  <section class="accionable-group" :style="cssVars" :aria-label="ariaLabel">
    <header class="accionable-group__head">
      <div class="accionable-group__title">
        <q-icon :name="style.icon" size="18px" class="accionable-group__icon" />
        <span>{{ title }}</span>
        <span class="accionable-group__count">{{ count }}</span>
      </div>
      <p
        v-if="context"
        class="accionable-group__context"
        :class="{ 'accionable-group__context--alone': !showBullets }"
      >
        {{ context }}
      </p>
      <ul v-if="showBullets" class="accionable-group__bullets">
        <li v-for="(bullet, index) in bullets" :key="index">
          <strong>{{ bullet.lead }}</strong
          >, {{ bullet.body }}
        </li>
      </ul>
    </header>
    <slot />
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { AccionableBullet } from '../../types/accionables';
import { ACCIONABLE_GROUP_STYLE, type RosterBlockKey } from '../../utils/accionables-view';

/**
 * Bloque de un grupo de accionables en la lista de la clase (fase 222, D-17, D-18, sketch 053 A):
 * banda de color a la izquierda, encabezado con ícono, título y contador, línea de contexto y las
 * viñetas con el comienzo en negrita. `hideBullets` oculta solo la lista (preferencia por profe).
 * "El resto" va gris y sin contexto ni viñetas. Los textos son de gerencia: solo interpolación de Vue (que escapa), sin HTML crudo.
 * Las filas (q-item) las pone el diálogo en el slot; llevan el borde superior por `:deep(.q-item)`.
 */
const props = defineProps<{
  blockKey: RosterBlockKey;
  title: string;
  count: number;
  context: string;
  bullets: AccionableBullet[];
  hideBullets: boolean;
}>();

const style = computed(() => ACCIONABLE_GROUP_STYLE[props.blockKey]);
const cssVars = computed(() => ({ '--g': style.value.color, '--gt': style.value.tint }));
const showBullets = computed(
  () => props.blockKey !== 'resto' && !props.hideBullets && props.bullets.length > 0
);
const ariaLabel = computed(
  () => `${props.title}, ${props.count} ${props.count === 1 ? 'alumno' : 'alumnos'}`
);
</script>

<style scoped>
.accionable-group {
  margin: 10px 12px;
  border: 1px solid #ece6dd;
  border-left: 4px solid var(--g);
  border-radius: 6px;
  overflow: hidden;
}
.accionable-group__head {
  background: var(--gt);
  padding: 9px 12px 10px;
}
.accionable-group__title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  font-size: 14px;
  color: var(--g);
}
/* Un ícono de Material dentro de un contenedor en mayúsculas se ve como texto. */
.accionable-group__icon {
  text-transform: none;
}
.accionable-group__count {
  margin-left: auto;
  min-width: 22px;
  height: 22px;
  border-radius: 11px;
  background: var(--g);
  color: #fff;
  font-size: 12px;
  display: grid;
  place-items: center;
}
.accionable-group__context {
  margin: 3px 0 4px;
  font-size: 13px;
  color: #3d3732;
}
.accionable-group__context--alone {
  margin-bottom: 0;
}
.accionable-group__bullets {
  margin: 0;
  padding-left: 16px;
  font-size: 12.5px;
  line-height: 1.45;
  color: #3d3732;
}
.accionable-group__bullets li {
  margin: 2px 0;
}
.accionable-group__bullets strong {
  color: #1d1d1d;
}
.accionable-group :deep(.q-item) {
  border-top: 1px solid #f1ece4;
}
</style>
