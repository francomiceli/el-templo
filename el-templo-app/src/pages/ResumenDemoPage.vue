<!-- Fase 227 (plan 19; D-19): pantalla de prueba de la tanda de avisos y de la tarjeta «Tu resumen» de
     Ágora, SOLO DESARROLLO y con DATOS DE MENTIRA. La ruta `resumen-demo` existe únicamente con
     `import.meta.env.DEV` (ver router/routes.ts): en el build de producción ni la ruta ni esta página
     existen. Sin sesión, sin servidor y sin stores: los componentes son los REALES (`ShareSplashBatch`
     con `HazanaSplash` y `PeriodNoticeSlide`, y `AgoraPeriodCard`), las imágenes de semana y mes las
     compone el compositor real y las reglas de la tarjeta son las reales (`periodCardView`,
     `initialPeriodTab`). «Compartir» solo cambia el estado de esta pantalla: nunca navega.

     Se lee de la URL. Parámetros (todos opcionales; uno inválido cae a su valor por defecto):
       vista      tanda | tarjeta
       avisos     1 | 3 | 5 (solo en `tanda`): 1 = la semana; 3 = podio, mes y semana;
                  5 = podio, 100 sesiones, antigüedad, mes y semana
       en         el aviso en que abre la tanda (0 es el primero)
       compartido índices de los avisos ya compartidos, separados por coma (p. ej. 0,2)
       pista      1 muestra la pista de deslizar
       caso       ambas | mes | compartida | nada (solo en `tarjeta`)
       pestana    week | month: la pestaña con que abre la tarjeta (sin esto, la regla real)
       relieve    anillas | barra | templo
       ancho      320 | 360 | 390 | 430: el ancho real del marco (390 por defecto)
     URLs de las capturas: ver la lista del resumen del plan 19. -->
<template>
  <div class="rd" data-testid="resumen-demo">
    <header class="rd__head">
      <p class="rd__badge" data-testid="resumen-demo-aviso">Datos de mentira, solo desarrollo</p>
      <nav class="rd__nav" aria-label="Variantes">
        <a v-for="item in links" :key="item.href" class="rd__link" :href="item.href">{{
          item.label
        }}</a>
      </nav>
    </header>

    <!-- La tanda de avisos, en un marco del tamaño de un teléfono. -->
    <div
      v-if="query.vista === 'tanda'"
      class="rd__phone rd__phone--tanda"
      :style="phoneStyle"
      data-testid="resumen-demo-tanda"
    >
      <ShareSplashBatch
        v-if="items.length > 0"
        :items="items"
        :index="index"
        :hint="query.pista"
        :animate="false"
        @update:index="onIndex"
        @share="onBatchShare"
        @dismiss="onDismiss"
      />
      <p v-else-if="error !== null" class="rd__empty" role="alert">{{ error }}</p>
      <p v-else class="rd__empty" role="status">Armando los avisos de prueba…</p>
    </div>

    <!-- La portada de Ágora: TU RESUMEN (si hay algo) y ENCUENTROS de relleno. -->
    <div
      v-else
      class="rd__phone rd__phone--agora"
      :style="phoneStyle"
      data-testid="resumen-demo-tarjeta"
    >
      <div class="rd__stack">
        <section v-if="cardView && cardTab" class="rd__sec" data-testid="resumen-demo-seccion">
          <header class="rd__title-row">
            <h2 class="rd__title">{{ AGORA_COPY.resumenTitle }}</h2>
          </header>
          <AgoraPeriodCard
            :tabs="cardTabs"
            :selected="cardTab"
            :view="cardView"
            :relief="query.relieve"
            @select="onSelectTab"
            @share="onCardShare"
          />
        </section>

        <section class="rd__sec">
          <header class="rd__title-row">
            <h2 class="rd__title">{{ AGORA_COPY.encuentrosTitle }}</h2>
          </header>
          <div class="rd__filler" aria-hidden="true"></div>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import { AGORA_COPY } from 'src/constants/agora-copy'
import ShareSplashBatch from 'src/modules/share/components/ShareSplashBatch.vue'
import AgoraPeriodCard from 'src/modules/agora/components/AgoraPeriodCard.vue'
import {
  initialPeriodTab,
  periodCardView,
  periodTabs,
} from 'src/modules/agora/utils/agora-period-card'
import { composePieceCard } from 'src/modules/share/compose-piece-card'
import { demoShareContext } from 'src/modules/share/demo-shared'
import {
  DEMO_AURA_PER_SHARE,
  DEMO_AVISOS,
  DEMO_CASOS,
  demoBatchPieces,
  demoPeriodResponse,
  parseResumenDemoQuery,
} from 'src/modules/share/demo-resumen'
import type { DemoBatchEntry } from 'src/modules/share/demo-resumen'
import { periodNoticeCopy, periodPendingPiece } from 'src/modules/share/period-notice'
import type { PeriodKind } from 'src/modules/share/period-notice'
import { pieceCardOf } from 'src/modules/share/piece-copy'
import { buildPieceSpec } from 'src/modules/share/piece-spec'
import { returnStep } from 'src/modules/share/splash-batch'
import type { BatchItem } from 'src/modules/share/splash-batch-types'

interface DemoLink {
  label: string
  href: string
}

const log = createLogger('ResumenDemoPage')
const route = useRoute()
const query = parseResumenDemoQuery(route.query)

/** El ancho REAL del marco (`ancho` de la URL; 390 por defecto). */
const phoneStyle = { width: `${query.ancho}px` }

// ── La tanda ─────────────────────────────────────────────────────────────────

/** Los avisos ya armados, SIN la marca de compartido: esa vive aparte y se aplica al mostrarlos. */
const baseItems = shallowRef<BatchItem[]>([])
const sharedIndexes = ref<number[]>([...query.compartido])
const index = ref(query.en)
const error = ref<string | null>(null)
const objectUrls: string[] = []

const items = computed<BatchItem[]>(() =>
  baseItems.value.map((item, position) => ({
    ...item,
    shared: sharedIndexes.value.includes(position),
  })),
)

/** Compone la imagen de un período por el camino real: contexto, `buildPieceSpec`, `pieceCardOf`, `composePieceCard`. */
async function periodItemOf(entry: DemoBatchEntry & { type: 'period' }): Promise<BatchItem> {
  const context = demoShareContext('normal', 0, [])
  const spec = buildPieceSpec(periodPendingPiece(entry.kind, entry.item), context, true)
  const blob = await composePieceCard(pieceCardOf(spec), spec.invite, {
    photo: null,
    relief: query.relieve,
  })
  const imageUrl = URL.createObjectURL(blob)
  objectUrls.push(imageUrl)
  const copy = periodNoticeCopy(entry.kind, entry.item.start, entry.item.end, DEMO_AURA_PER_SHARE)
  return {
    type: 'period',
    key: entry.key,
    imageUrl,
    title: copy.title,
    body: copy.body,
    aura: DEMO_AURA_PER_SHARE,
    shared: false,
  }
}

async function buildItems(): Promise<void> {
  try {
    const prepared = await Promise.all(
      demoBatchPieces(query.avisos).map((entry) =>
        entry.type === 'achievement'
          ? Promise.resolve<BatchItem>({
              type: 'achievement',
              key: entry.key,
              notice: entry.notice,
              shared: false,
            })
          : periodItemOf(entry),
      ),
    )
    baseItems.value = prepared
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'No se pudo armar la tanda de prueba'
    log.warn('No se pudo armar la tanda de prueba', { err: message })
    error.value = message
  }
}

function onIndex(next: number): void {
  index.value = next
}

/** Como la app real: marca el aviso como compartido y aplica `returnStep` (sin navegar). */
function onBatchShare(position: number): void {
  if (!sharedIndexes.value.includes(position))
    sharedIndexes.value = [...sharedIndexes.value, position]
  const step = returnStep({ index: position, count: baseItems.value.length, tapped: true })
  if (step.reopen) index.value = step.index
}

function onDismiss(): void {
  log.info('Ahora no (de prueba): la tanda no se cierra')
}

// ── La tarjeta de Ágora ──────────────────────────────────────────────────────

const periodData = demoPeriodResponse(query.caso)
const cardTabs: PeriodKind[] = periodTabs(periodData)
const initialTab: PeriodKind | null =
  query.pestana !== null && cardTabs.includes(query.pestana)
    ? query.pestana
    : initialPeriodTab(periodData)
const cardTab = ref<PeriodKind | null>(initialTab)
const sharedTabs = ref<PeriodKind[]>([])

const cardView = computed(() => {
  const kind = cardTab.value
  if (!periodData.eligible || kind === null) return null
  const item = periodData[kind]
  if (item === null) return null
  const shared = item.shared || sharedTabs.value.includes(kind)
  return periodCardView(kind, { ...item, shared }, periodData.auraPerShare)
})

function onSelectTab(kind: PeriodKind): void {
  cardTab.value = kind
}

/** «Compartir» de la tarjeta: solo marca la pestaña como compartida en esta pantalla. */
function onCardShare(): void {
  const kind = cardTab.value
  if (kind !== null && !sharedTabs.value.includes(kind))
    sharedTabs.value = [...sharedTabs.value, kind]
}

// ── Enlaces a las variantes ──────────────────────────────────────────────────

function hrefOf(params: Record<string, string>): string {
  return `/resumen-demo?${new URLSearchParams(params).toString()}`
}

/** Enlaces a las variantes (recarga completa: la página lee la URL una sola vez). */
const links: DemoLink[] = [
  ...DEMO_AVISOS.map((avisos) => ({
    label: `Tanda · ${avisos}`,
    href: hrefOf({ vista: 'tanda', avisos: String(avisos), pista: '1' }),
  })),
  {
    label: 'Tanda · 3 con el podio compartido',
    href: hrefOf({ vista: 'tanda', avisos: '3', compartido: '0' }),
  },
  { label: 'Tanda · 5 en la antigüedad', href: hrefOf({ vista: 'tanda', avisos: '5', en: '2' }) },
  ...DEMO_CASOS.map((caso) => ({
    label: `Tarjeta · ${caso}`,
    href: hrefOf({ vista: 'tarjeta', caso }),
  })),
]

onMounted(() => {
  if (query.vista === 'tanda') void buildItems()
})

onBeforeUnmount(() => {
  for (const url of objectUrls) URL.revokeObjectURL(url)
  objectUrls.length = 0
})
</script>

<style scoped lang="scss">
@import 'src/css/brand';

.rd {
  position: fixed;
  inset: 0;
  z-index: 9000;
  overflow: auto;
  padding: 12px 0 48px;
  background: #14100d;
  color: #f6f1e8;

  &__head {
    padding-left: 12px;
    padding-right: 12px;
  }

  &__badge {
    margin: 0 0 8px;
    color: #f3cfa8;
    font-size: 13px;
    font-weight: 600;
  }

  &__nav {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 14px;
  }

  &__link {
    padding: 4px 8px;
    border: 1px solid rgba(246, 241, 232, 0.4);
    border-radius: 8px;
    color: inherit;
    font-size: 12px;
    text-decoration: none;
  }

  // El teléfono mide 390 × 844. `translateZ(0)` hace que un `position: fixed` de adentro se ubique
  // respecto del marco y no de la ventana.
  &__phone {
    position: relative;
    overflow: hidden;
    width: 390px;
    height: 844px;
    transform: translateZ(0);

    &--agora {
      overflow: auto;
      background: #f2ede5;
    }
  }

  &__stack {
    display: flex;
    flex-direction: column;
    gap: 22px;
    padding: 18px 14px 12px;
  }

  &__sec {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  // Título de sección con el filete que se apaga a la derecha, como en la portada de Ágora.
  &__title-row {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 16px;
    margin: 0 2px;

    &::after {
      content: '';
      flex: 1;
      height: 1px;
      background: linear-gradient(
        90deg,
        rgba($brand-terracotta, 0.5),
        rgba($brand-terracotta, 0.1)
      );
    }
  }

  &__title {
    @include mt-block-title;
    margin: 0;
    line-height: 16px;
    white-space: nowrap;
  }

  // El relleno que hace de ENCUENTROS: gris, sin ningún dato.
  &__filler {
    height: 220px;
    border-radius: 16px;
    background: #d9d4cb;
  }

  &__empty {
    margin: 24px;
    color: #f1b9a6;
    font-size: 16px;
  }
}
</style>
