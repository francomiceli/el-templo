<template>
  <div class="olimpo-board">
    <div v-if="state === 'empty'" class="olimpo-board__empty">
      <p v-if="empty.title" class="olimpo-board__empty-title">{{ empty.title }}</p>
      <p class="olimpo-board__empty-body">{{ empty.body }}</p>
    </div>
    <button
      v-if="state === 'empty' && empty.link"
      type="button"
      class="olimpo-board__see-last"
      @click="emit('see-last-week')"
    >
      {{ empty.linkText }}
    </button>

    <div v-if="state !== 'empty' || me" class="olimpo-board__surface">
      <div v-if="state === 'loading'" role="status" aria-busy="true">
        <span class="olimpo-board__sr">{{ AGORA_COPY.olimpoLoading }}</span>
        <div v-for="n in skeletonRows + 1" :key="n" class="olimpo-row olimpo-row--skeleton">
          <q-skeleton type="circle" size="40px" animation="none" />
          <q-skeleton type="text" width="45%" animation="none" />
        </div>
      </div>

      <div v-else-if="state === 'error'" class="olimpo-board__state" role="alert">
        <q-icon name="cloud_off" size="32px" class="olimpo-board__state-icon" aria-hidden="true" />
        <p class="olimpo-board__state-text">{{ AGORA_COPY.olimpoLoadError }}</p>
        <button type="button" class="olimpo-board__retry" @click="emit('retry')">
          {{ ENCUENTROS_COPY.retry }}
        </button>
      </div>

      <ul
        v-else-if="state === 'board'"
        role="list"
        :aria-label="listLabel"
        class="olimpo-board__list"
      >
        <li
          v-for="(row, index) in rows"
          :key="index"
          class="olimpo-row"
          :class="[
            `olimpo-row--${row.tone}`,
            { 'olimpo-row--sep': row.separator, 'olimpo-row--me': row.isMe },
          ]"
          :aria-label="row.aria"
        >
          <span class="olimpo-row__inner" aria-hidden="true">
            <span class="olimpo-row__rank">{{ row.rankLabel }}</span>
            <MemberAvatar
              :size="40"
              :url="row.photoUrl"
              :first-name="row.firstName"
              :last-initial="row.lastInitial"
            />
            <span class="olimpo-row__name" :class="{ 'olimpo-row__name--me': row.isMe }">{{
              row.name
            }}</span>
            <span class="olimpo-row__aura">{{ row.auraText }}<i class="olimpo-spark">✦</i></span>
          </span>
        </li>
        <li v-if="cutLine" class="olimpo-cut">{{ cutLine }}</li>
      </ul>

      <p
        v-if="me && showOwnRow(me, rows) && (state === 'board' || state === 'empty')"
        class="olimpo-me"
        :class="{ 'olimpo-me--other': me.kind === 'otra_sede' }"
        :aria-label="me.aria"
      >
        <template v-if="me.kind === 'otra_sede'">{{ me.branchText }}</template>
        <template v-else>
          <span class="olimpo-me__rank">{{ me.rankText }}</span>
          <MemberAvatar
            :size="40"
            :url="mePhoto.url"
            :first-name="mePhoto.firstName"
            :last-initial="mePhoto.lastInitial"
          />
          <span class="olimpo-me__text">
            <strong class="olimpo-me__name">{{ me.name }}</strong>
            <template v-if="me.detail"> · {{ me.detail }}</template>
          </span>
          <span v-if="me.auraText" class="olimpo-row__aura"
            >{{ me.auraText }}<i class="olimpo-spark" aria-hidden="true">✦</i></span
          >
        </template>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import MemberAvatar from 'src/components/MemberAvatar.vue'
import { AGORA_COPY } from 'src/constants/agora-copy'
import { ENCUENTROS_COPY } from 'src/constants/encuentros-copy'
import { showOwnRow, type OlimpoMeView, type OlimpoRowView } from 'src/utils/olimpo-view'

// Fase 221 plan 18 (D-06 a D-08, D-14, D-15): la lista del Olimpo, la línea del corte, la fila propia y los
// estados. Solo dibuja lo que recibe y en su orden: no ordena, no calcula puestos ni compara Aura. Las filas
// no se tocan en esta fase.
defineProps<{
  state: 'loading' | 'error' | 'empty' | 'board'
  rows: OlimpoRowView[]
  cutLine: string | null
  me: OlimpoMeView | null
  mePhoto: { url: string | null; firstName: string; lastInitial: string | null }
  listLabel: string
  empty: { title: string | null; body: string; link: boolean; linkText: string | null }
  skeletonRows: number
}>()

const emit = defineEmits<{
  retry: []
  'see-last-week': []
}>()
</script>

<style scoped lang="scss">
@import 'src/css/quasar.variables.scss';
@import 'src/css/premium-card';

.olimpo-board {
  &__surface {
    @include pd-surface-light;

    overflow: hidden;
  }

  &__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__empty {
    padding: 24px 16px;
    border: 1.5px dashed $pd-light-edge;
    border-radius: 16px;
    text-align: center;
  }

  &__empty-title {
    margin: 0;
    color: $pd-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 700;
    font-size: 15px;
  }

  &__empty-body {
    margin: 4px 0 0;
    color: $pd-ink-2;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 15px;
  }

  &__see-last {
    display: block;
    min-height: 44px;
    margin: 0 auto 8px;
    padding: 0 16px;
    border: 0;
    background: none;
    color: $pd-kicker-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 600;
    font-size: 13px;
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }
  }

  &__state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 24px 16px;
    text-align: center;
  }

  &__state-icon {
    color: $info;
  }

  &__state-text {
    margin: 0;
    color: $pd-ink-2;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 15px;
  }

  &__retry {
    @include pd-cta(44px);
    @include pd-cta-secondary-light;

    padding: 0 24px;

    &:focus-visible {
      outline: 2px solid $pd-terra-ink;
      outline-offset: 2px;
    }
  }

  // Solo para el lector de pantalla.
  &__sr {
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
}

.olimpo-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 56px;
  padding: 0 16px 0 8px;
  font-variant-numeric: tabular-nums;

  &--sep {
    border-top: 1px solid $pd-light-line-soft;
  }

  &--me {
    background: $pd-sand;
  }

  &--skeleton {
    border-top: 1px solid $pd-light-line-soft;
  }

  &__inner {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  &__rank {
    flex: none;
    width: 40px;
    color: $pd-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 700;
    font-size: 15px;
    text-align: center;
  }

  &--dim .olimpo-row__rank {
    color: $info;
  }

  &--first .olimpo-row__rank {
    color: $pd-terra-ink;
    font-size: 18px;
  }

  &__name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: $pd-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 15px;
    text-overflow: ellipsis;
    white-space: nowrap;

    &--me {
      font-weight: 700;
    }
  }

  &__aura {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
    color: $pd-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 700;
    font-size: 15px;
  }
}

.olimpo-spark {
  color: $pd-aura-spark;
  font-style: normal;
}

.olimpo-cut {
  min-height: 40px;
  padding: 0 16px 0 56px;
  border-top: 1px solid $pd-light-line-soft;
  color: $pd-ink-2;
  font-family: 'Geologica', sans-serif;
  font-weight: 400;
  font-size: 13px;
  line-height: 40px;
}

.olimpo-me {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 56px;
  margin: 0;
  padding: 0 16px 0 8px;
  border-top: 1px solid $pd-light-line;
  background: $pd-sand;
  box-shadow: inset 3px 0 0 $pd-terra-ink;
  font-variant-numeric: tabular-nums;

  &--other {
    padding: 0 16px;
    color: $pd-ink-2;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 13px;
  }

  &__rank {
    flex: none;
    min-width: 40px;
    color: $pd-kicker-ink;
    font-family: 'Geologica', sans-serif;
    font-weight: 700;
    font-size: 15px;
    text-align: center;
    white-space: nowrap;
  }

  &__text {
    flex: 1;
    min-width: 0;
    color: $pd-ink-2;
    font-family: 'Geologica', sans-serif;
    font-weight: 400;
    font-size: 13px;
  }

  &__name {
    color: $pd-ink;
    font-weight: 700;
    font-size: 15px;
  }
}
</style>
