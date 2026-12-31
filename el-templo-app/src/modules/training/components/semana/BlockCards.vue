<template>
  <ol class="block-cards" aria-label="Bloques de la sesión">
    <li v-for="(block, i) in blocks" :key="block.blockId" class="block-cards__item">
      <button
        type="button"
        class="block-cards__card"
        :class="{
          'block-cards__card--on': i === selected,
          'block-cards__card--hit': isHit(i),
          'block-cards__card--off': dimOthers && !isHit(i),
        }"
        :aria-pressed="opens ? undefined : i === selected"
        :aria-label="opens ? openLabel(block) : undefined"
        @click="emit('select', i)"
      >
        <span class="block-cards__n" aria-hidden="true">{{ i + 1 }}</span>
        <span class="block-cards__text">
          <span class="block-cards__role">{{ ROLE_LABELS[block.role] }}</span>
          <span class="block-cards__name">{{ blockDisplayName(block) }}</span>
          <span class="block-cards__meta">{{ blockCardLine(block) }}</span>
          <span v-if="groupsOf(block).length > 0" class="block-cards__groups">
            <span v-for="g in groupsOf(block)" :key="g" class="block-cards__group">{{ g }}</span>
          </span>
          <span v-if="isHit(i)" class="block-cards__sr">Trabaja esta zona</span>
        </span>
        <!-- Modo clase: la tarjeta lleva a los ejercicios del bloque -->
        <q-icon
          v-if="opens"
          name="chevron_right"
          size="22px"
          class="block-cards__go"
          aria-hidden="true"
        />
      </button>
    </li>
  </ol>
</template>

<script setup lang="ts">
import { ROLE_LABELS } from 'src/constants/roleLabels'
import type { Block } from '../../types/session'
import { blockCardLine, blockDisplayName, blockGroupLabels } from '../../utils/blockMeta'

// Tarjetas de bloque de Semana (reforma de Entrenar, 2026-12): qué bloques tiene la sesión y qué
// trabaja cada uno, SIN ejercicios. Los ejercicios se ven adentro del reproductor, que tiene un
// único punto de entrada (el botón de SemanaHero): tocar una tarjeta NO entra a entrenar, solo
// cambia las zonas que muestra la figura.
// La excepción es el modo clase (`opens`): el alumno ya marcó asistencia y está en la clase, así
// que la tarjeta lleva a consultar los ejercicios de ese bloque (lo decide quien la monta: acá
// solo cambia el aspecto, y el toque sale por el mismo `select`).
// Con la hoja de una zona abierta (fase 200 D18): `selected = -1` (ninguna elegida), `hits` marca
// los bloques que trabajan esa zona y `dimOthers` apaga el resto.
const props = withDefaults(
  defineProps<{
    blocks: Block[]
    selected: number
    /** Índices de los bloques que trabajan la zona tocada */
    hits?: readonly number[]
    /** Apaga las tarjetas que no están en `hits` */
    dimOthers?: boolean
    /** Modo clase: la tarjeta abre los ejercicios del bloque (lleva la flecha) */
    opens?: boolean
  }>(),
  {
    hits: () => [],
    dimOthers: false,
    opens: false,
  },
)

const emit = defineEmits<{
  select: [index: number]
}>()

function isHit(index: number): boolean {
  return props.hits.includes(index)
}

function openLabel(block: Block): string {
  return `Ver los ejercicios de ${ROLE_LABELS[block.role]}, ${blockDisplayName(block)}`
}

function groupsOf(block: Block): string[] {
  return blockGroupLabels(block)
}
</script>

<style scoped lang="scss">
@import 'src/css/brand';
@import 'src/css/premium-card';

.block-cards {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;

  &__item {
    position: relative;
  }

  // Hilo que une los números: la sesión se recorre entera, de arriba hacia abajo
  &__item + &__item::before {
    content: '';
    position: absolute;
    top: -8px;
    left: 29px;
    width: 2px;
    height: 8px;
    background: $pd-light-line;
  }

  &__card {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 64px;
    padding: 10px 12px 10px 14px;
    border: 1px solid $pd-light-line;
    border-radius: 14px;
    background: #fff;
    color: $pd-ink;
    text-align: left;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $pd-ink;
      outline-offset: 2px;
    }

    &--on {
      border-color: $pd-terra-ink;
      box-shadow: inset 0 0 0 0.5px $pd-terra-ink;
      background: $pd-light-surface;
    }

    &--hit {
      border-color: $pd-terra-ink;
    }

    &--off {
      border-color: $pd-unavailable-bg;
      background: $pd-unavailable-bg;
      color: $pd-ink-2;
    }
  }

  &__n {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    background: $pd-sand;
    font-family: 'Montserrat', sans-serif;
    font-weight: 800;
    font-size: 13px;
    color: $pd-terra-ink;
  }

  &__card--on &__n {
    background: $pd-ink;
    color: #fff;
  }

  &__text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  &__role {
    @include pd-role-label;
    line-height: 1.2;
  }

  &__name {
    font-family: 'Montserrat', sans-serif;
    font-weight: 700;
    font-size: 15px;
    line-height: 1.25;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  &__meta {
    margin-top: 1px;
    font-family: 'Geologica', sans-serif;
    font-size: 12.5px;
    color: $pd-ink-2;
  }

  &__groups {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 6px;
  }

  &__group {
    padding: 3px 9px;
    border-radius: 999px;
    background: #f6ecdd;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 11.5px;
    color: $pd-kicker-ink;
    white-space: nowrap;
  }

  &__go {
    color: $pd-terra-ink;
  }

  // Solo para lectores de pantalla: la tarjeta marcada trabaja la zona tocada
  &__sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}
</style>
