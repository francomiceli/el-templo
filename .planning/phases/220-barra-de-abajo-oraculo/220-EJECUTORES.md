# Fase 220 — Reglas, contrato y lecciones para los ejecutores

Lectura obligatoria antes de ejecutar cualquier plan de la fase 220.

1. **Las reglas de `219.1-EJECUTORES.md` valen tal cual leyendo "220" donde dice "219.1"**
   (`.planning/phases/219.1-consentimiento-de-la-comunidad/219.1-EJECUTORES.md`: secciones "Reglas propias de
   la fase", "Comandos de verificación" y las lecciones de los planes 07, 08, 09 y 10, que son los de la
   app). Lo que sigue es lo propio de esta fase; donde difiera, manda este documento.
2. Este documento suma el **contrato** de nombres y firmas que comparten los siete planes. Es la única fuente
   de verdad: si un plan y este contrato difieren, manda el contrato y se informa el desvío en el SUMMARY.

## Fuentes, en orden

| Documento | Qué trae |
|---|---|
| `220-CONTEXT.md` | Decisiones de Franco D-01 a D-20 (bloqueadas). Mandan sobre todo lo demás |
| `220-UI-SPEC.md` | Contrato visual: medidas, colores, textos, tabla de 13 estados de la tarjeta, reglas del punto, la barra, Ágora provisoria, accesibilidad y "Elección provisoria y cómo cambiarla" |
| `220-PATTERNS.md` | Análogos de código con líneas, cómo se testea y cómo se typechequea la app |
| `220-DECISIONES-PLANIFICADOR.md` | Decisiones del orquestador y del planificador, citadas como "DP-n" |
| `220-TYPECHECK-BASELINE.md` | Línea de base de `vue-tsc` (la escribe el plan 01) |
| `.planning/sketches/042-oraculo-y-barra/` | Sketch. Solo referencia visual: donde difiera del UI-SPEC (marcas **[ajuste]**), manda el UI-SPEC |

## Reglas propias de la fase

- **Dónde:** worktree `/home/franco/projects/et-comunidad-2`, rama `feat/comunidad-2`. NUNCA trabajar ni
  commitear en `/home/franco/projects/el-templo` (el checkout principal, compartido). Planes de a uno, en
  secuencia: los ejecutores comparten worktree.
- **Alcance: solo `el-templo-app/`** (DP-1). Prohibido tocar `el-templo-api/`, `el-templo-admin/`,
  `el-templo-web/`, migraciones, `package.json`, lockfiles, los tres `destinations.ts` y `src/router/routes.ts`.
- **No se renombra ninguna dirección ni nombre de ruta** (DP-2): `/planes` (`planes`), `/training/guia`
  (`guia`), `/training/guia/inicio` (`guia-inicio`), `/training/guia/cuerpo` (`tu-cuerpo`),
  `/training/guia/cuerpo/:slug` (`tu-cuerpo-ficha`) y `/empeza-aca` (redirección) quedan como están.
- **No se instala nada.** Ni `@vue/test-utils`, ni `jsdom`, ni nada. Sin bump de versión. Sin push. Sin SSH.
- **Prohibido tocar las dos tarjetas que ya existen en la portada** ("Empezá acá" y "Tus músculos", D-07):
  ni su plantilla, ni sus textos, ni sus estilos. Las únicas cuatro excepciones son las que el plan 04 nombra:
  el alto mínimo de 248, el punto al lado del rótulo "Empezá acá", el `v-if` de "Tus músculos" y el reparto
  del alto con flex dentro de cada tarjeta (DP-31, sin cambio de aspecto buscado).
- **Prohibido tocar el contenido de `PlanesPage.vue`** más allá de lo que dicen los planes 01 (de dónde pide
  el resumen) y 05 (el enlace "Oráculo" arriba). `resolvePlanesView` y `planes-view.test.ts` no se tocan.
- **La tarjeta de planes NUNCA marca "visto"** (D-13). `markPlanSummarySeen` solo se llama desde
  `PlanesPage.vue`, como hoy.
- **Elección provisoria** (DP-7): todo el aspecto de la variante B vive en `OraculoPlanCard.vue`; el título
  es el bloque `<header class="oraculo__title">` de la portada; `auto_stories` y `groups` aparecen como texto
  SOLO en `src/utils/nav-tabs.ts`. Ningún test fija la variante, el título ni los nombres de ícono.
- **Textos:** los nuevos viven en `el-templo-app/src/constants/oraculo-copy.ts`. Ningún componente escribe un
  texto suelto. Los que la tarjeta comparte con "Tu plan" salen de `buildPlanTimeline()` y no se copian. El
  alumno lee "Oráculo", "Ágora", "Olimpo" y "encuentros"; nunca "ranking". Paleta cálida, sin azul, sin dorado.
- **Sin medir el layout desde JavaScript** (`getBoundingClientRect`, `offsetHeight`, `ResizeObserver`) para
  escribir estado: en WebKit cuelga iOS. Todo el reparto de alturas es CSS.
- **Sin animaciones nuevas.** La tarjeta, el reloj y el punto son estáticos.
- **Sin `any`** (usar `unknown` y acotar), **sin `console.*`** (`createLogger('Nombre')` de
  `src/utils/logger`), `catch (err: unknown)` con `err instanceof Error ? err.message : String(err)`.
  Archivos nuevos sin `import.meta.env` (suma un error de tipos que no está en la base).
- **Tests:** SOLO en foreground, con `timeout` en el comando y `timeout: 600000` en la herramienta Bash.
  PROHIBIDO `run_in_background`. PROHIBIDO esperar con loops de `pgrep` o `sleep`. Nunca dos vitest a la vez.
  Si la herramienta pasa un comando a segundo plano por su cuenta, redirigir la salida a un archivo del
  scratchpad y esperar el aviso: no relanzar.
- **Tests honestos:** cada test tiene que fallar si se rompe la regla que cubre. Antes de dar un test por
  bueno, romper la regla a mano (cambiar un valor, invertir una condición), ver que el test falla, y volver
  atrás. Anotar en el SUMMARY qué mutaciones se probaron.
- **Vitest de la app corre en `environment: 'node'`, sin plugin de Vue:** un `.vue` no se puede importar desde
  un test. El único alias que resuelve es `src/` (los de Quasar, como `stores/` o `boot/`, no). Fechas de los
  tests relativas al año en curso o con el reloj por parámetro: nunca una fecha fija que venza.
- **La suite completa de la app ya tiene 2 tests rojos antes de la fase**, los dos en
  `el-templo-app/test/level-display.test.ts` (hay 6 niveles y el test espera 5). Quedan anotados en
  `220-TYPECHECK-BASELINE.md`. PROHIBIDO arreglarlos en esta fase: están fuera de alcance. La suite completa se
  corre con `--exclude test/level-display.test.ts` (plan 07).
- La fase es solo app: no debería hacer falta ningún test de integración de la API. Si algún plan llegara a
  correr uno, va con `--hookTimeout=480000`, un archivo por vez.
- **Commits:** `feat(220-NN): ...`, `test(220-NN): ...`, `docs(220-NN): ...`. `git add` por ruta explícita
  (nunca `git add -A` ni `git add .`). Prettier sobre los archivos tocados ANTES de `git add` y antes de los
  greps de aceptación. Si el commit falla por lint-staged, se arregla y se hace un commit nuevo (sin
  `--amend`). Los ejecutores no commitean docs fuera de la carpeta de la fase.
- Dudas: se resuelven con la opción recomendada, se anotan en el SUMMARY y se sigue. No se frena la cadena.

## Comandos de verificación

Cada comando en su propia llamada a Bash. Rutas absolutas o `cd` explícito: el directorio se reinicia entre
llamadas.

| Qué | Comando | Criterio |
| --- | --- | --- |
| App typecheck | `cd /home/franco/projects/et-comunidad-2/el-templo-app && timeout 420 /home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json 2>&1 \| grep -E "error TS[0-9]+" \| sed -E 's/\(([0-9]+),[0-9]+\): error (TS[0-9]+).*/ \2/' \| sort \| uniq -c` | La salida es IGUAL al bloque "Pares" de `220-TYPECHECK-BASELINE.md` (mismo archivo, mismo código, misma cantidad). Cualquier línea nueva o cantidad mayor es un error propio |
| App test puro | `cd /home/franco/projects/et-comunidad-2/el-templo-app && timeout 300 pnpm exec vitest run <archivos>` | verde |
| App lint | `cd /home/franco/projects/et-comunidad-2/el-templo-app && node_modules/.bin/eslint <archivos tocados>` | 0 errores |
| Formato | `cd /home/franco/projects/et-comunidad-2/el-templo-app && node_modules/.bin/prettier --write <archivos tocados>` (rutas, nunca carpetas) | antes de `git add` |
| Estilos (SCSS) | `cd /home/franco/projects/et-comunidad-2/el-templo-app && NODE_PATH=$PWD/node_modules node ../.planning/phases/220-barra-de-abajo-oraculo/220-scss-check.cjs <archivos .vue>` | imprime `OK` por cada archivo y sale con 0. Con salida 1, algún `<style lang="scss">` no compila (token o mixin sin importar, llave sin cerrar) |

Notas:

- `vue-tsc` se corre **desde `el-templo-app/`** con el binario del checkout principal
  (`el-templo-web/node_modules/.bin/vue-tsc`): `el-templo-app/node_modules/.bin` no lo trae. Tarda entre 1 y 3
  minutos y termina con salida 2 (hay errores de base): eso es normal. Lo que importa es la comparación de
  pares. La CI NO typechequea la app: este control local es el único.
- **Nadie más compila el SCSS.** Vitest (node), eslint y `vue-tsc` no compilan los `<style lang="scss">`: un
  `$token` o un `@include` sin su `@import` recién fallaría en el build de CI. Por eso el chequeo de estilos
  (`220-scss-check.cjs`, en la carpeta de la fase; usa `@vue/compiler-sfc` y `sass`, ya instalados) es
  obligatorio en cada tarea que crea o edita un `.vue` con estilos. Se corre desde `el-templo-app/`, con rutas
  relativas a esa carpeta. Todo `.vue` nuevo con tokens o mixins empieza sus estilos con
  `@import 'src/css/premium-card';` (y `@import 'src/css/brand';` si usa `$brand-*`), como `GuiaHomePage.vue`.
- Si `vue-tsc` no imprime nada y la comparación da vacío, NO es un verde: comprobar que el comando terminó
  (correrlo sin el `grep` y mirar las últimas líneas).

## Contrato de la app (`el-templo-app/src`)

### Textos: `constants/oraculo-copy.ts` (plan 01)

```ts
export const ORACULO_TAB_LABEL = 'Oráculo'
export const AGORA_TAB_LABEL = 'Ágora'
export const ORACULO_SUBTITLE = 'Tu plan, la guía y tus músculos.' // [BORRADOR]
export const ORACULO_BACK_ARIA = 'Volver a Oráculo'

export const PLAN_CARD_COPY = {
  label: 'Tu plan',
  ctaView: 'Ver planes',
  ctaRenew: 'Renovar',
  newPlan: 'Te cargamos un plan nuevo', // [BORRADOR]
  endsToday: 'Vence hoy',
  expiredOn: (fecha: string): string => `Venció el ${fecha}`,
  expired: 'Tu último plan venció', // [BORRADOR]
  noPlanYet: 'Todavía no tenés plan',
  errorTitle: 'No pudimos cargar tu plan',
  errorHint: 'Entrá a Planes para probar de nuevo.', // [BORRADOR]
  loading: 'Cargando tu plan',
  dial: { day: 'día', days: 'días', class: 'clase', classes: 'clases', today: 'Hoy' },
} as const

export const ORACULO_DOT_LABELS = {
  plan: 'Novedad: plan cargado',
  intro: 'Novedad: Empezá acá',
  both: 'Novedades: plan cargado y Empezá acá', // [BORRADOR]
  card: 'Novedad',
} as const

export const AGORA_PLACEHOLDER_COPY = {
  text: 'La comunidad de El Templo. Acá vas a encontrar el Olimpo de la semana y los encuentros.',
  soon: 'Muy pronto',
} as const
```

### Datos del plan (plan 01)

```ts
// stores/usePlanSummaryStore.ts  (Pinia, setup; id 'planSummary')
export type PlanSummaryLoadResult =
  | { status: 'ok'; summary: PlanSummary }
  | { status: 'error'; message: string }
  | { status: 'stale' } // llegó después de un reset(): se descarta
// estado: summary: Ref<PlanSummary | null>, loading: Ref<boolean>, lastLoadOk: Ref<boolean | null>
// acciones: load(): Promise<PlanSummaryLoadResult>  (comparte el pedido en vuelo)
//           reset(): void  (incrementa la generación y limpia todo)   cleanup(): void  (alias)
// NO loguea, NO llama a markPlanSummarySeen, NO toca useUserStore.

// modules/plan/utils/branch-today.ts  (puro)
export function branchToday(
  profile: { branchTimezone?: string } | null | undefined,
  now?: Date,
): string | null // "YYYY-MM-DD" en la sede; null sin perfil (nunca la zona por defecto como si fuera dato)
```

### Lógica de la barra (plan 02)

```ts
// modules/guia/new-member.ts  (se suma)
export interface IntroPendingInput {
  role: string | null | undefined
  introStoriesSeenAt: string | null | undefined
  memberSince?: string | undefined // opcional: el perfil lo trae como `memberSince?: string`
}
export function isIntroPending(input: IntroPendingInput, now?: Date): boolean
//   role === 'member' && !introStoriesSeenAt && isNewMember(memberSince, now)

// modules/guia/intro-auto-open.ts  (puro)
export type IntroAutoOpenDecision = 'wait' | 'skip' | 'open'
export interface IntroAutoOpenInput {
  profile: {
    role: string
    onboardingCompleted: boolean
    introStoriesSeenAt: string | null
    memberSince?: string
  } | null
  gate: ConsentGate // de src/utils/community-consent-view
  alreadyChecked: boolean
  routeName: string | symbol | null | undefined
  now: Date
}
export const INTRO_AUTO_OPEN_ROUTE = { name: 'guia' } as const // las historias, NO la portada (D-03)
export function decideIntroAutoOpen(input: IntroAutoOpenInput): IntroAutoOpenDecision
//   'wait' = no hacer nada y NO marcar el intento; 'skip' = marcar el intento sin navegar;
//   'open' = marcar el intento y navegar a INTRO_AUTO_OPEN_ROUTE

// utils/nav-tabs.ts  (puro)
export const ORACULO_HOME_PATH = '/training/guia/inicio'
export const ORACULO_HOME_ROUTE_NAME = 'guia-inicio'
export const GUIA_PATH = '/training/guia'
export const PLANES_PATH = '/planes'
export const AGORA_PATH = '/agora'
export const AGORA_ROUTE_NAME = 'agora'

export type NavTabKey = 'mi-templo' | 'agora' | 'entrenar' | 'reservas' | 'oraculo'
export interface NavTab {
  key: NavTabKey
  to: string
  icon: string
  label: string
  size?: string // por defecto 24px en el layout
  match: readonly string[] // direcciones que lo marcan (la propia y lo que cuelga de ella)
  except?: readonly string[] // direcciones que NO lo marcan aunque caigan en `match`
}
export const NAV_TABS: readonly NavTab[] // orden fijo: mi-templo, agora, entrenar, reservas, oraculo
export function navTabIcon(key: NavTabKey): string
export function pathIsUnder(path: string, base: string): boolean // path === base || path empieza con base + '/'
export function isNavTabActive(tab: NavTab, path: string): boolean

export interface OraculoNoticesInput extends IntroPendingInput {
  hasUnseenPlanUpdate: boolean | undefined
  now: Date
}
export interface OraculoNotices { plan: boolean; intro: boolean }
export function oraculoNotices(input: OraculoNoticesInput): OraculoNotices

export interface NavTabDot { label?: string } // sin label el punto es decorativo (Mi Templo, como hoy)
export interface NavTabsInput { notices: OraculoNotices; path: string; evaluationEligible: boolean }
export function navTabDot(key: NavTabKey, input: NavTabsInput): NavTabDot | null
export interface NavTabView extends NavTab { active: boolean; dot: NavTabDot | null }
export function buildNavTabs(input: NavTabsInput): NavTabView[]
```

### Modelo de la tarjeta (plan 03)

```ts
// modules/plan/utils/plan-timeline.ts  (campos NUEVOS; los que ya existen no cambian)
// CurrentNode suma:
//   range: string                 "Del 1 nov al 30 nov" o "Desde el 1 nov" (el rango solo, sin los días)
//   daysLeft: number | null       días hasta el fin; 0 = vence hoy; negativo = fin ya pasado; null = sin fecha de fin
//   daysLeftLabel: string | null  "quedan 12 días" / "queda 1 día" / "vence hoy"; null sin fin o con fin pasado
//   classesLeft: number | null    saldo de un pase especial con tope; null en cualquier otro plan
//   state: 'paused' | 'expiring' | null   lo que explica la pill ("En pausa…" / "Vence pronto")
// El modelo { kind: 'no-plan' } suma:
//   expiredOn: string | null      fecha corta en que venció el último plan ("26 nov"); null si no tenía fin

// modules/plan/utils/plan-card.ts  (puro; no sabe de variantes)
export type PlanCardIcon =
  | 'error_outline' | 'pause' | 'all_inclusive' | 'schedule' | 'event_busy' | 'add_circle_outline'
export type PlanCardDial =
  | { kind: 'track' } // cargando: solo la pista
  | { kind: 'ring'; value: string; unit: string | null; progress: number } // progress 0..100; con 0 no hay arco
  | { kind: 'icon'; icon: PlanCardIcon }
export type PlanCardState =
  | 'loading' | 'error' | 'welcome' | 'no-plan' | 'gap'
  | 'paused' | 'class-pass' | 'open-ended' | 'ends-today' | 'expiring' | 'active'
export interface PlanCardModel {
  state: PlanCardState
  label: string // "Tu plan", fijo
  title: string | null // null = barra de esqueleto
  situation: string | null // null = barra de esqueleto
  dial: PlanCardDial
  dialSrText: string | null // lo que dice el reloj, para lector de pantalla; null si la situación ya lo dice
  cta: string // "Ver planes" | "Renovar"
  tone: 'base' | 'sin-plan'
  dot: boolean // punto de "plan cargado" al lado del rótulo
  busy: boolean // true solo cargando
}
export interface PlanCardInput {
  summary: PlanSummary | null
  today: string | null // de branchToday()
  loadFailed: boolean // usePlanSummaryStore().lastLoadOk === false
  hasUnseenPlan: boolean // oraculoNotices(...).plan
}
export function buildPlanCard(input: PlanCardInput): PlanCardModel
```

### Componentes y rutas

- `components/NoveltyDot.vue` (plan 04): sin props. Dibuja el punto (`aria-hidden`) y, para lector de
  pantalla, `ORACULO_DOT_LABELS.card`. El aspecto sale del mixin `pd-novelty-dot` de `css/_premium-card.scss`.
- `modules/plan/components/OraculoPlanCard.vue` (plan 04): prop `model: PlanCardModel`, evento `open`. Solo
  dibuja: sin stores, sin router, sin pedidos.
- Portada de Oráculo = `modules/anatomy/pages/GuiaHomePage.vue` (plan 04), ruta `guia-inicio`, registrada
  siempre (plan 02).
- `modules/agora/{pages/AgoraPage.vue,routes.ts,index.ts}` (plan 05): ruta `{ path: 'agora', name: 'agora' }`,
  registrada desde `boot/modules.ts`.
- `layouts/MainLayout.vue` (plan 06): `navTabs = buildNavTabs(...)`; la apertura automática usa
  `decideIntroAutoOpen`; `planSummaryStore.reset()` al desloguear.

## Lecciones de la fase 220

(El orquestador agrega acá una línea por plan ejecutado.)

- **Plan 01 (2026-11-30):** `vue-tsc` tarda unos 10 s en este worktree: correrlo después de CADA tarea y comparar con `diff` contra el bloque "Pares" de `220-TYPECHECK-BASELINE.md` (20 errores en 11 pares). En un pedido compartido (`usePlanSummaryStore`), el `finally` que limpia estado tiene que comparar `generation` o la identidad de la promesa, o un pedido viejo pisa al nuevo. El store no loguea ni marca "visto": eso sigue en `PlanesPage`.
- **Plan 02 (2026-11-30):** con `guia-inicio` registrada siempre, `GuiaHomePage.vue` se monta también con `ANATOMIA_ALUMNOS_ENABLED` apagado: el `v-if` de la tarjeta "Tus músculos" (plan 04) es obligatorio, o enlaza a la ruta inexistente `tu-cuerpo`. Para probar que algo está dentro o fuera de un bloque condicional, mutar con una edición mínima por texto (un script que mueve bloques da rojos que no prueban nada). Un test de rutas con el interruptor apagado va en archivo aparte con `vi.mock('src/config/featureFlags', importOriginal)`. La lógica de la barra vive en `src/utils/nav-tabs.ts` (sin Vue, Pinia ni router) y la apertura automática en `src/modules/guia/intro-auto-open.ts`.
- **Plan 03 (2026-11-30):** para revertir una mutación, restaurar desde una copia guardada ANTES de mutar (`cp` al scratchpad y de vuelta), nunca con `git checkout -- archivo`: si la implementación todavía no está commiteada, `git checkout` la borra junto con la mutación. Las fixtures de planes viven en `modules/plan/utils/__tests__/plan-fixtures.ts`. El modelo de la tarjeta sale de `buildPlanCard` (`modules/plan/utils/plan-card.ts`): los componentes no arman textos ni fechas ni conocen la regla de 3 días. Dato del código existente (no se toca): un plan regular con fin ya pasado y sin pausa queda con la pill "Vence pronto" en "Tu plan", porque la regla cuenta `daysLeft <= 3` incluyendo negativos.
- **Plan 04 (2026-11-30):** cuando un criterio de aceptación es un `grep` sobre el archivo entero, revisar también los comentarios (un comentario que nombra lo prohibido rompe el grep). Prettier reformatea el espacio entre un texto y un componente inline (`Empezá acá<NoveltyDot …/>`): los tests de fuente comparan la plantilla con los espacios colapsados. El punto de novedad es `src/components/NoveltyDot.vue` + mixin `pd-novelty-dot`; los avisos de las tarjetas salen de `oraculoNotices` (`src/utils/nav-tabs.ts`), la misma función que tiene que usar la barra. `usePlanSummaryStore.load()` no lanza: devuelve `{ status: 'ok' | 'error' | 'stale' }`.
- **Plan 05 (2026-11-30):** nadie consume la lista `modules` de `boot/modules.ts`: sumar un manifiesto ahí NO agrega un botón; la barra se arma a mano en `MainLayout.vue` con `src/utils/nav-tabs.ts`. La ruta `/agora` (nombre `agora`) ya existe con su pantalla provisoria. Un test de "va antes de X" o "no está dentro de un `v-if`" se prueba moviendo el bloque con una edición mínima por texto. Con criterios de grep sobre el archivo entero, reescribir también los comentarios que nombran el texto viejo.
- **Plan 06 (2026-11-30):** `MainLayout.vue` ya arma barra y riel con `src/utils/nav-tabs.ts` y la apertura automática con `decideIntroAutoOpen`; su red es `src/layouts/__tests__/main-layout-source.test.ts` más `220-scss-check.cjs`: cualquier edición nueva al layout tiene que seguir pasando los dos. Falta el plan 07 (verificación final, trazabilidad y `220-UAT.md`).
- **Plan 08 (2026-11-30):** Franco eligió sobre el sketch 042 (CONTEXT D-21 a D-23): la tarjeta de planes de Oráculo es `TuPlanCard.vue` con `tone="terracota"` (envuelta por `OraculoPlanCard.vue`), botón "Ver planes", sin título. Ya no existen el reloj de días, los 13 estados, "Renovar" ni `ORACULO_SUBTITLE`; `plan-timeline.ts` volvió a ser idéntico a `03adcaa6c`. Los tonos terracota viven en `_premium-card.scss` (`pd-frame-terracota`, `pd-card-terracota`, `pd-line-terracota`). Un `grep` de aceptación sobre `src/` también lee los tests: si un test tiene que nombrar algo prohibido, armarlo por partes (`['ORACULO', 'SUBTITLE'].join('_')`). Una regla nueva con selector más específico puede pisar reglas más débiles: revisar la especificidad. El plan 07 trae un `<addendum>` que manda sobre el resto de su texto.
- **Plan 07 (2026-11-30):** fase cerrada en lo automático: suite de la app 159 archivos y 2817 tests verdes (sin `test/level-display.test.ts`), typecheck igual a la línea base, eslint 0, SCSS OK en los 11 `.vue`. Hallazgo sin arreglar: el esqueleto de la tarjeta de planes no dibuja el punto de novedad mientras carga (DP-17 decía "en todos los estados"). Nada visual se probó en navegador ni en teléfono: eso es el UAT.
