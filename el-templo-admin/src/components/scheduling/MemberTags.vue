<template>
  <span v-if="showSegment || expiry" class="row inline items-center q-gutter-xs">
    <!-- Asistencia (D-07): omitida cuando segment es null (<1 mes / sin plan) o cuando
         quien la dibuja pasa hideSegment (D-15: quien está en el grupo "Nuevo" no la
         muestra, es poco tiempo para evaluar y nunca debe convivir con Alerta/Óptimo).
         La antigüedad ya no se dibuja acá (D-14, D-16). Solo lo usa SlotDetailDialog. -->
    <q-badge v-if="showSegment" :color="segmentColor" :label="segmentLabel" />
    <!-- Vencimiento (cuenta regresiva): solo en hitos exactos (10/7/5/1/hoy)
         o vencida. Null el resto de los días. -->
    <q-badge v-if="expiry" :color="expiry.color" :label="expiry.label" />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { SEGMENT_LABELS, SEGMENT_COLORS, expiryBadge, type MemberSegment } from 'src/types/member';
import { todayInTz } from 'src/utils/tz';

const props = withDefaults(
  defineProps<{
    segment: string | null;
    endDate?: string | null;
    /** Branch timezone for the Vencimiento day count. Defaults to AR. */
    timezone?: string;
    /** D-15: oculta la asistencia (el diálogo lo pone en true para quien está en "Nuevo"). */
    hideSegment?: boolean;
  }>(),
  { endDate: null, timezone: 'America/Argentina/Buenos_Aires', hideSegment: false }
);

const showSegment = computed(() => !!props.segment && !props.hideSegment);

const segmentLabel = computed(() =>
  props.segment ? (SEGMENT_LABELS[props.segment as MemberSegment] ?? props.segment) : ''
);

const segmentColor = computed(() =>
  props.segment ? (SEGMENT_COLORS[props.segment as MemberSegment] ?? 'grey') : 'grey'
);

const expiry = computed(() => expiryBadge(props.endDate, todayInTz(props.timezone)));
</script>
