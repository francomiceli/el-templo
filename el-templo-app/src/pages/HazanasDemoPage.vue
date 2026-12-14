<!-- Fase 226 (plan 16): pantalla de prueba de las hazañas, SOLO DESARROLLO y con DATOS DE MENTIRA. La
     ruta `hazanas-demo` existe únicamente con `import.meta.env.DEV` (ver router/routes.ts): en el
     build de producción ni la ruta ni esta página existen. Sin sesión, sin servidor y sin stores: los
     componentes son los REALES (`AchievementMedals`, `HazanaCards`, `HazanaSplash`, `AuraChip`) y
     reciben los datos por props. «Compartir» y «Ahora no» solo se registran en el log.

     Se lee de la URL. Parámetros (todos opcionales; uno inválido cae a su valor por defecto):
       vista   barra (la barra de Mi Templo de cada alumno) | hazanas (la pantalla «Mis hazañas»)
               | aviso (el aviso de una hazaña nueva)
       alumno  todo (Sofía) | intermedio (Tomás) | nuevo (Joaquín) | menor (Valentina)
               | maximo (María Guadalupe: el nombre más largo y las cuatro monedas con dos dígitos)
       aviso   el `ref` de la hazaña del aviso (solo en `aviso`; sin esto, el escalón de sesiones)
       ancho   320 | 360 | 390 | 430: el ancho del teléfono en px (sin esto, 360 en `barra` y 390 en
               el resto)
     Ejemplos:
       /hazanas-demo?vista=barra&ancho=360
       /hazanas-demo?vista=hazanas&alumno=intermedio
       /hazanas-demo?vista=aviso&alumno=todo&aviso=1000024

     La barra repite el armado de `MiTemploHeader` (foto, nombre, monedas y ficha de Aura en una fila,
     con las mismas medidas) porque el encabezado real lee stores. Si cambia el armado de la fila,
     cambiar también este. -->
<template>
  <div class="hd" data-testid="hazanas-demo">
    <header class="hd__head">
      <p class="hd__badge" data-testid="hazanas-demo-aviso">Datos de mentira, solo desarrollo</p>
      <nav class="hd__nav" aria-label="Variantes">
        <a v-for="item in links" :key="item.href" class="hd__link" :href="item.href">{{
          item.label
        }}</a>
      </nav>
    </header>

    <!-- La barra de Mi Templo de cada alumno, una debajo de otra. -->
    <template v-if="query.vista === 'barra'">
      <section v-for="student in students" :key="student.id" class="hd__block">
        <p class="hd__label hd__pad">{{ student.id }} · {{ width }} px</p>
        <div
          class="hd__bar"
          :class="{ 'hd__bar--narrow': width < 360 }"
          :style="{ width: `${width}px` }"
          :data-testid="`barra-${student.id}`"
        >
          <span class="hd__photo" aria-hidden="true">{{ student.name.charAt(0) }}</span>
          <div class="hd__text">
            <p class="hd__name">
              <span class="hd__name-text" :style="nameStyle(student.name)">{{ student.name }}</span>
            </p>
            <AchievementMedals :data="student.data" :loading="false" />
          </div>
          <AuraChip :value="student.aura" />
        </div>
      </section>
    </template>

    <!-- «Mis hazañas» en el ancho del teléfono. -->
    <div
      v-else-if="query.vista === 'hazanas'"
      class="hd__phone hd__phone--cards"
      :style="{ width: `${width}px` }"
      data-testid="hazanas-demo-cards"
    >
      <HazanaCards :data="current.data" @share="onShare" />
    </div>

    <!-- El aviso de una hazaña nueva, en un marco del alto de un teléfono. -->
    <div
      v-else
      class="hd__phone hd__phone--splash"
      :style="{ width: `${width}px` }"
      data-testid="hazanas-demo-aviso-marco"
    >
      <HazanaSplash v-if="notice" :notice="notice" @share="onShareNotice" @dismiss="onDismiss" />
      <p v-else class="hd__empty" role="status">Este alumno no tiene una hazaña para avisar.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { createLogger } from 'src/utils/logger'
import AuraChip from 'src/components/AuraChip.vue'
import { headerNameFit } from 'src/utils/mi-templo-header'
import AchievementMedals from 'src/modules/share/components/AchievementMedals.vue'
import HazanaCards from 'src/modules/share/components/HazanaCards.vue'
import HazanaSplash from 'src/modules/share/components/HazanaSplash.vue'
import { achievementNoticeOf } from 'src/modules/share/achievement-notice'
import {
  DEMO_HAZANA_VIEWS,
  DEMO_STUDENTS,
  DEMO_STUDENT_IDS,
  defaultNoticeRef,
  parseHazanasDemoQuery,
} from 'src/modules/share/demo-hazanas'
import type { DemoHazanaView, DemoStudent, DemoStudentId } from 'src/modules/share/demo-hazanas'

interface DemoLink {
  label: string
  href: string
}

const log = createLogger('HazanasDemoPage')
const route = useRoute()
const query = parseHazanasDemoQuery(route.query)

/** La letra del nombre se ajusta igual que en la barra real (`MiTemploHeader.vue`). */
function nameStyle(name: string): Record<string, string> {
  return { '--name-em': String(headerNameFit(name).widthEm) }
}

/** El ancho del teléfono: el pedido, o 360 en la barra (el caso justo) y 390 en el resto. */
const width = query.ancho ?? (query.vista === 'barra' ? 360 : 390)

const students = DEMO_STUDENT_IDS.map((id) => ({ id, ...DEMO_STUDENTS[id] }))
const current: DemoStudent = DEMO_STUDENTS[query.alumno]

const noticeRef = query.aviso ?? defaultNoticeRef(query.alumno)
const notice = computed(() =>
  noticeRef === null ? null : achievementNoticeOf(noticeRef, current.data),
)

const VIEW_LABELS: Record<DemoHazanaView, string> = {
  barra: 'Barra',
  hazanas: 'Mis hazañas',
  aviso: 'Aviso',
}

function hrefOf(vista: DemoHazanaView, alumno: DemoStudentId | null): string {
  const params = new URLSearchParams({ vista })
  if (alumno !== null) params.set('alumno', alumno)
  return `/hazanas-demo?${params.toString()}`
}

/** Enlaces a las otras variantes (recarga completa: la página lee la URL una sola vez). */
const links: DemoLink[] = [
  { label: VIEW_LABELS.barra, href: hrefOf('barra', null) },
  ...DEMO_HAZANA_VIEWS.filter((vista) => vista !== 'barra').flatMap((vista) =>
    DEMO_STUDENT_IDS.map((id) => ({
      label: `${VIEW_LABELS[vista]} · ${id}`,
      href: hrefOf(vista, id),
    })),
  ),
]

function onShare(ref: number): void {
  log.info('Compartir (de prueba): no se abre nada', { ref })
}

function onShareNotice(): void {
  log.info('Compartir desde el aviso (de prueba): no se abre nada', { ref: noticeRef })
}

function onDismiss(): void {
  log.info('Ahora no (de prueba): el aviso no se cierra')
}
</script>

<style scoped lang="scss">
@import 'src/css/brand';

.hd {
  position: fixed;
  inset: 0;
  z-index: 9000;
  overflow: auto;
  padding: 12px 0 48px;
  background: #14100d;
  color: #f6f1e8;

  // El teléfono mide lo pedido (360 px de verdad): los textos de afuera llevan su propio margen.
  &__head,
  &__pad {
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

  &__block {
    margin-bottom: 18px;
  }

  &__label {
    margin: 0 0 4px;
    opacity: 0.7;
    font-size: 12px;
  }

  // La barra de Mi Templo: mismas medidas que `.mth` de `MiTemploHeader.vue` (relleno, separación,
  // foto, nombre + monedas y ficha de Aura de 56 px de alto, y la letra del nombre que se ajusta).
  &__bar {
    --aura-chip-height: 56px;

    display: flex;
    align-items: center;
    gap: 12px;
    box-sizing: border-box;
    padding: 8px 16px 16px;
    background: linear-gradient(135deg, $brand-terracotta 0%, $brand-aged-gold 100%);

    // Lo que `.mth` hace por debajo de 360 px (acá el ancho es un estilo, no la ventana).
    &--narrow {
      gap: 10px;
      padding-right: 12px;
      padding-left: 12px;
    }
  }

  &__photo {
    flex: none;
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.18);
    color: #fff;
    font:
      600 22px 'Montserrat',
      sans-serif;
  }

  &__text {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-width: 0;
    min-height: 56px;
  }

  &__name {
    container-type: inline-size;
    display: flex;
    align-items: center;
    min-width: 0;
    height: 24px;
    margin: 0;
    font-family: 'Montserrat', sans-serif;
    font-weight: 600;
    line-height: 24px;
    color: #fff;
  }

  &__name-text {
    min-width: 0;
    overflow: hidden;
    padding-right: 0.1em;
    font-size: clamp(13px, calc(100cqw / (var(--name-em, 4) + 0.1)), 22px);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__phone {
    position: relative;
    overflow: hidden;
    // Que un `position: fixed` de adentro se ubique respecto del marco y no de la ventana.
    transform: translateZ(0);

    &--cards {
      overflow: auto;
      padding: 6px 14px 32px;
      box-sizing: border-box;
      background: #f2ede5;
    }

    &--splash {
      height: 844px;
    }
  }

  &__empty {
    margin: 24px;
    color: #f1b9a6;
    font-size: 16px;
  }
}
</style>
