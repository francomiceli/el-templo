<!-- Fase 225.1 (plan 09): pantalla de prueba de las piezas, SOLO DESARROLLO y con DATOS DE MENTIRA. La
     ruta `compartir-demo` existe únicamente con `import.meta.env.DEV` (ver router/routes.ts): en el
     build de producción ni la ruta ni esta página existen. Sin sesión y sin servidor: los pedidos de
     «Compartir» se contestan acá con datos de mentira.

     Se lee de la URL. Parámetros (todos opcionales; uno inválido cae a su valor por defecto):
       vista      indice (enlaces a las variantes) | pieza (la imagen sola) | app (la pantalla real)
       pieza      semana | mes | invitacion | hazana-sesiones | hazana-antiguedad
                  | hazana-especiales | hazana-podio
       ejercicios 0 a 4 (cuántos ejercicios entran; 3 es la semana típica, 1 es solo plancha)
       dias       días con sesión para la tira de la semana: 1 = lunes … 7 = domingo (`dias=1,2,4,5`)
       familias   ejercicios por nombre, en el orden pedido (`familias=vertical,squats,rows,pushUps`):
                  pullUps vertical plank squats rows pushUps lunges frontLever; manda sobre `ejercicios`
       cifras     1 o 4: números de cuatro cifras (1000, 120)
       sesiones   0 a 999 (el dato grande; 1 prueba el singular)
       codigo     normal (FRAN-7K2Q, también 1) | largo (ALEJANDRA-7K2Q) | sin (también 0)
       fondo      anillas | barra | templo | foto-clara | foto-oscura | foto-color | foto-bn
     Ejemplos:
       /compartir-demo
       /compartir-demo?vista=pieza&pieza=mes&ejercicios=3&sesiones=1&fondo=barra
       /compartir-demo?vista=pieza&pieza=semana&cifras=1&fondo=foto-clara&codigo=largo
       /compartir-demo?vista=pieza&pieza=semana&dias=1,2,4,5&familias=vertical,squats,rows,pushUps
       /compartir-demo?vista=app&pieza=semana&fondo=templo
     En `app` la foto no se puede inyectar (la pone el alumno con la cámara): `foto-*` se trata como
     `anillas`. -->
<template>
  <div class="sd" data-testid="compartir-demo">
    <template v-if="query.vista === 'indice'">
      <main class="sd__index">
        <h1 class="sd__title">Piezas de prueba</h1>
        <p class="sd__lead">Solo en desarrollo. Los datos son de mentira.</p>
        <section v-for="group in groups" :key="group.title" class="sd__group">
          <h2 class="sd__group-title">{{ group.title }}</h2>
          <ul class="sd__links">
            <li v-for="link in group.links" :key="link.href">
              <a class="sd__link" :href="link.href">{{ link.label }}</a>
            </li>
          </ul>
        </section>
      </main>
    </template>

    <template v-else-if="query.vista === 'pieza'">
      <p v-if="error" class="sd__err" role="alert">{{ error }}</p>
      <p v-else-if="imageUrl === null" class="sd__err" role="status">Armando la pieza…</p>
      <img v-else class="sd__piece" :src="imageUrl" data-testid="pieza-demo-img" alt="" />
      <button v-if="error" type="button" class="sd__retry" @click="composeOne">Reintentar</button>
    </template>

    <!-- Marco de teléfono: Chrome no baja de ~500 px de ancho de ventana, así que la pantalla real se
         mide dentro de un marco de 390x844 como mucho (en una ventana más chica, del tamaño de la
         ventana). El `transform` hace que su `position: fixed` se ubique respecto del marco y no de
         la ventana. -->
    <div v-else class="sd__phone" data-testid="marco-compartir">
      <SharePage v-if="appReady" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { AxiosError } from 'axios'
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { api } from 'src/boot/axios'
import { createLogger } from 'src/utils/logger'
import { useShareReliefStorage } from 'src/composables/useShareReliefStorage'
import { useSharePieceStore } from 'src/stores/useSharePieceStore'
import { composePieceCard } from 'src/modules/share/compose-piece-card'
import { demoPhoto } from 'src/modules/share/demo-photo'
import type { DemoPhotoKind } from 'src/modules/share/demo-photo'
import { demoPending, demoQueryString, parseDemoQuery } from 'src/modules/share/demo-piece'
import type { DemoBackgroundId, DemoPieceQuery } from 'src/modules/share/demo-piece'
import { demoShareContext } from 'src/modules/share/demo-shared'
import { DEFAULT_PIECE_RELIEF, PIECE_RELIEF_IDS } from 'src/modules/share/piece-card-layout'
import type { PieceRelief } from 'src/modules/share/piece-card-layout'
import { pieceCardOf } from 'src/modules/share/piece-copy'
import { buildPieceSpec } from 'src/modules/share/piece-spec'
import SharePage from 'src/pages/SharePage.vue'

interface DemoLink {
  label: string
  href: string
}

interface DemoGroup {
  title: string
  links: DemoLink[]
}

const log = createLogger('ShareDemoPage')
const route = useRoute()
const query: DemoPieceQuery = parseDemoQuery(route.query)

const PHOTO_BACKGROUNDS: readonly DemoPhotoKind[] = [
  'foto-clara',
  'foto-oscura',
  'foto-color',
  'foto-bn',
]

function photoKindOf(fondo: DemoBackgroundId): DemoPhotoKind | null {
  return PHOTO_BACKGROUNDS.find((kind) => kind === fondo) ?? null
}

/** El relieve del fondo pedido; con una foto de prueba el relieve no se usa y queda el de siempre. */
function reliefOf(fondo: DemoBackgroundId): PieceRelief {
  return PIECE_RELIEF_IDS.find((id) => id === fondo) ?? DEFAULT_PIECE_RELIEF
}

// ── Índice ───────────────────────────────────────────────────────────────────

function link(label: string, variant: Partial<DemoPieceQuery>): DemoLink {
  return { label, href: `/compartir-demo?${demoQueryString({ vista: 'pieza', ...variant })}` }
}

function buildGroups(): DemoGroup[] {
  const piezas = [
    { id: 'semana', name: 'Semana' },
    { id: 'mes', name: 'Mes' },
  ] as const
  const counts = [0, 1, 2, 3, 4] as const
  const reliefs = [
    { id: 'anillas', name: 'Las anillas' },
    { id: 'barra', name: 'La barra' },
    { id: 'templo', name: 'El templo' },
  ] as const
  const photos = [
    { id: 'foto-clara', name: 'foto clara' },
    { id: 'foto-oscura', name: 'foto oscura' },
    { id: 'foto-color', name: 'foto a color' },
    { id: 'foto-bn', name: 'foto en blanco y negro' },
  ] as const
  const hazanas = [
    { id: 'hazana-sesiones', name: 'Sesiones' },
    { id: 'hazana-antiguedad', name: 'Antigüedad' },
    { id: 'hazana-especiales', name: 'Especiales' },
    { id: 'hazana-podio', name: 'Podio' },
  ] as const
  const groups: DemoGroup[] = []
  for (const pieza of piezas) {
    groups.push({
      title: `${pieza.name} sin foto`,
      links: [
        ...counts.map((n) =>
          link(n === 1 ? '1 ejercicio' : `${n} ejercicios`, { pieza: pieza.id, ejercicios: n }),
        ),
        link('Cuatro cifras', { pieza: pieza.id, cifras: true }),
        link('1 sesión', { pieza: pieza.id, sesiones: 1, ejercicios: 3 }),
        link('1 sesión sin ejercicios', { pieza: pieza.id, sesiones: 1, ejercicios: 0 }),
        link('4 sesiones con tira y ejercicios mezclados', {
          pieza: pieza.id,
          dias: [1, 2, 4, 5],
          familias: ['vertical', 'squats', 'rows', 'pushUps'],
        }),
        link('2 sesiones con tira y sin ejercicios', {
          pieza: pieza.id,
          sesiones: 2,
          dias: [3, 6],
          ejercicios: 0,
        }),
        link('Front lever y estocadas', {
          pieza: pieza.id,
          dias: [1, 3, 5],
          familias: ['lunges', 'frontLever'],
        }),
        link('Código largo', { pieza: pieza.id, codigo: 'largo' }),
        link('Sin código', { pieza: pieza.id, codigo: 'sin' }),
        ...reliefs.map((relief) => link(relief.name, { pieza: pieza.id, fondo: relief.id })),
      ],
    })
  }
  groups.push({
    title: 'Con foto',
    links: [
      ...photos.map((photo) =>
        link(`Semana con ${photo.name}`, { pieza: 'semana', fondo: photo.id }),
      ),
      link('Mes con foto clara y cuatro cifras', {
        pieza: 'mes',
        fondo: 'foto-clara',
        cifras: true,
      }),
      link('Semana con foto clara y un ejercicio', {
        pieza: 'semana',
        fondo: 'foto-clara',
        ejercicios: 1,
      }),
    ],
  })
  groups.push({
    title: 'Invitación',
    links: [
      link('Con código', { pieza: 'invitacion' }),
      link('Sin código', { pieza: 'invitacion', codigo: 'sin' }),
      link('Código largo', { pieza: 'invitacion', codigo: 'largo' }),
      link('Con foto oscura', { pieza: 'invitacion', fondo: 'foto-oscura' }),
      ...reliefs.map((relief) => link(relief.name, { pieza: 'invitacion', fondo: relief.id })),
    ],
  })
  groups.push({
    title: 'Hazañas (fase 226)',
    links: [
      ...hazanas.flatMap((hazana) => [
        link(hazana.name, { pieza: hazana.id }),
        link(`${hazana.name} con foto oscura`, { pieza: hazana.id, fondo: 'foto-oscura' }),
        link(`${hazana.name} sin código`, { pieza: hazana.id, codigo: 'sin' }),
      ]),
      ...reliefs.map((relief) =>
        link(`Sesiones con ${relief.name}`, { pieza: 'hazana-sesiones', fondo: relief.id }),
      ),
    ],
  })
  groups.push({
    title: 'Pantalla «Compartir»',
    links: [
      { label: 'Hazaña de sesiones en el marco', href: appHref({ pieza: 'hazana-sesiones' }) },
      { label: 'Hazaña de podio en el marco', href: appHref({ pieza: 'hazana-podio' }) },
      { label: 'Semana en el marco', href: appHref({ pieza: 'semana' }) },
      { label: 'Mes en el marco', href: appHref({ pieza: 'mes' }) },
      { label: 'Invitación en el marco', href: appHref({ pieza: 'invitacion' }) },
      { label: 'Invitación sin código', href: appHref({ pieza: 'invitacion', codigo: 'sin' }) },
    ],
  })
  return groups
}

function appHref(variant: Partial<DemoPieceQuery>): string {
  return `/compartir-demo?${demoQueryString({ vista: 'app', ...variant })}`
}

const groups: DemoGroup[] = query.vista === 'indice' ? buildGroups() : []

// ── Servidor de mentira (vista `app`) ────────────────────────────────────────

const originalAdapter = api.defaults.adapter

function respond(config: InternalAxiosRequestConfig, data: unknown): AxiosResponse {
  return { data, status: 200, statusText: 'OK', headers: {}, config }
}

/** Cualquier pedido que no sea de «Compartir» falla como un 404, igual que un servidor sin la ruta. */
const demoAdapter: AxiosAdapter = (config) => {
  const url = config.url ?? ''
  const method = (config.method ?? 'get').toLowerCase()
  if (method === 'get' && url.endsWith('/members/share/context')) {
    return Promise.resolve(respond(config, demoShareContext(query.codigo, 0, [])))
  }
  if (method === 'post' && url.endsWith('/members/share/events')) {
    return Promise.resolve(respond(config, { auraAwarded: 0 }))
  }
  const response = { ...respond(config, {}), status: 404, statusText: 'Not Found' }
  return Promise.reject(
    new AxiosError('Demo: pedido sin respuesta', 'ERR_BAD_REQUEST', config, undefined, response),
  )
}

if (query.vista === 'app') api.defaults.adapter = demoAdapter

// ── La pieza sola (vista `pieza`) ────────────────────────────────────────────

const imageUrl = ref<string | null>(null)
const error = ref<string | null>(null)

function releaseImage(): void {
  if (imageUrl.value !== null) URL.revokeObjectURL(imageUrl.value)
  imageUrl.value = null
}

/** El mismo camino que la pantalla real: contexto, `buildPieceSpec`, `pieceCardOf`, `composePieceCard`. */
async function composeOne(): Promise<void> {
  error.value = null
  releaseImage()
  try {
    const context = demoShareContext(query.codigo, 0, [])
    const spec = buildPieceSpec(demoPending(query), context, query.codigo !== 'sin')
    const kind = photoKindOf(query.fondo)
    const photo = kind === null ? null : await demoPhoto(kind)
    const blob = await composePieceCard(pieceCardOf(spec), spec.invite, {
      photo,
      relief: reliefOf(query.fondo),
    })
    imageUrl.value = URL.createObjectURL(blob)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'No se pudo armar la pieza'
    log.warn('No se pudo armar la pieza de prueba', { err: message })
    error.value = message
  }
}

// ── La pantalla real (vista `app`) ───────────────────────────────────────────

const appReady = ref(false)
const pieceStore = useSharePieceStore()
const reliefStorage = useShareReliefStorage()

/** La pantalla toma la pieza y el relieve en su `setup`: se dejan listos ANTES de montarla. */
async function prepareApp(): Promise<void> {
  pieceStore.open(demoPending(query))
  await reliefStorage.save(reliefOf(query.fondo))
  appReady.value = true
}

onMounted(() => {
  if (query.vista === 'pieza') void composeOne()
  if (query.vista === 'app') void prepareApp()
})

onBeforeUnmount(() => {
  api.defaults.adapter = originalAdapter
  releaseImage()
})
</script>

<style scoped lang="scss">
.sd {
  position: fixed;
  inset: 0;
  z-index: 9000;
  overflow: auto;
  background: #14100d;
  color: #f6f1e8;

  &__index {
    max-width: 720px;
    margin: 0 auto;
    padding: 24px 16px 48px;
  }

  &__title {
    margin: 0 0 4px;
    font-size: 24px;
    font-weight: 700;
  }

  &__lead {
    margin: 0 0 20px;
    opacity: 0.7;
  }

  &__group {
    margin-bottom: 20px;
  }

  &__group-title {
    margin: 0 0 8px;
    color: #f3cfa8;
    font-size: 16px;
    font-weight: 600;
  }

  &__links {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__link {
    display: inline-block;
    padding: 8px 12px;
    border: 1px solid rgba(246, 241, 232, 0.4);
    border-radius: 10px;
    color: inherit;
    font-size: 14px;
    text-decoration: none;
  }

  &__phone {
    position: absolute;
    top: 0;
    left: 0;
    width: min(390px, 100vw);
    height: min(844px, 100vh);
    overflow: hidden;
    transform: translateZ(0);
  }

  &__piece {
    display: block;
    width: 1080px;
    height: 1920px;
  }

  &__err {
    margin: 24px;
    color: #f1b9a6;
    font-size: 28px;
  }

  &__retry {
    margin: 0 24px;
    padding: 12px 20px;
    border: 1px solid currentcolor;
    border-radius: 12px;
    background: transparent;
    color: inherit;
    font-size: 20px;
    cursor: pointer;
  }
}
</style>
