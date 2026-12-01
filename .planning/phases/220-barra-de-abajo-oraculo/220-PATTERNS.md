# Fase 220: Barra de abajo — Oráculo - Mapa de patrones

**Mapeado:** 2026-11-30
**Base del código:** worktree `et-comunidad-2`, rama `feat/comunidad-2`, HEAD `ca478cd22` (incluye 218, 219 y 219.1 ejecutadas)
**Archivos analizados:** 21 (13 de la app de alumnos, 3 espejos de destinos, 2 del API, 3 de tests)
**Análogos encontrados:** 19 / 21 (sin análogo: test de componente con `mount`; store de `plan-summary`, que no existe)

Rutas relativas a la raíz del worktree. "L" = línea. Todo lo de la app está bajo `el-templo-app/`. Solo se leyó código, no se tocó nada.

## Hallazgos que condicionan el plan (leer primero)

1. **Los datos de la tarjeta de planes NO están en ningún store.** Hay dos endpoints distintos y no se parecen:
   - `GET /members/subscription/me/plan-status` (forma gruesa `MemberPlanStatus`: `hasActivePlan`, `hasScheduledPlan`, `hadPlan`, `lastPlan`, `hasUnseenPlanUpdate`). Lo carga `userStore.ensureMemberState()` (boot y `MainLayout.vue:319`) y vive en `userStore.planStatus`. **De acá sale hoy el punto de Planes** (`MainLayout.vue:544-546`).
   - `GET /members/subscription/me/plan-summary` (forma rica `PlanSummary`: `current`, `next`, `history`, `hasUnseen`). **Solo lo pide `PlanesPage.vue`** (L290-311, `loadSummary`), guardándolo en `ref`s locales (L179-183). Ningún store ni composable lo comparte, y `MainLayout` no lo pide nunca.
   - `userStore.subscription` (`MemberSubscription`, `useUserStore.ts:94-105`) trae `planName`, `endDate`, `daysRemaining`, `planCategory`, pero **no** `classesPerWeek`, ni `pauseEndDate`, ni saldo de clases, ni `next`. No alcanza para "3 veces por semana · vence el 12/12" ni para decir lo mismo que "Tu plan" (CONTEXT, Discretion).
   - **Consecuencia:** la tarjeta necesita `PlanSummary`, y hay que crear un lugar compartido (store Pinia) o llamar a `fetchPlanSummary()` desde la portada. Sin store, cada visita a Oráculo y cada visita a Planes repiten el pedido. Receta en la sección "Datos de la tarjeta" más abajo.
2. **`plan-summary` y `plan-status` pueden discrepar un instante** (dos pedidos, dos momentos). El punto del botón sale de `planStatus.hasUnseenPlanUpdate`; el de la tarjeta debería salir de la MISMA fuente (no de `summary.hasUnseen`), para que botón y tarjeta nunca se contradigan. `clearPlanUpdateUnseen()` (`useUserStore.ts`, junto a `loadPlanStatus`) ya resuelve la carrera del "visto" para esa fuente; ver `user-store-plan-unseen.test.ts`.
3. **Destino nuevo `oraculo`: NO hay migración ni cambio de ENUM.** `destination_section` es `varchar(40)` en las 5 tablas (`schema/communications.ts:92,248`, `schema/notifications.ts:145,255`, `schema/member-notifications.ts:60`; migraciones 0216, 0218, 0350) y los JSON Schema de `communications/schemas.ts` lo dejan como string libre (comentario L11-13: solo `validateDestination` conoce `APP_SECTIONS`). Alcanza con sumar una entrada en los 3 espejos y actualizar **3 tests que cuentan 11**. Detalle en la sección de espejos.
4. **Trampa de compatibilidad del destino nuevo:** una app ya publicada (1.9.x) que recibe `destinationSection: 'oraculo'` no la conoce y cae a `data.route` (`push-notifications.ts:49-51`), que es la ruta de la sección (`fallbackRouteFor`). Si esa ruta fuera un path nuevo (por ejemplo `/oraculo`), las apps viejas aterrizan en `ErrorNotFound` (catch-all, `routes.ts:140`). Si la ruta es `/training/guia/inicio` (existe hoy con el flag prendido), las viejas llegan a la portada de Guía. La ruta del destino tiene que ser una que las builds viejas ya resuelvan, o el destino nuevo se publica sabiendo que no sirve para pushes a apps viejas.
5. **Si la portada cambia de path o de nombre de ruta, hay que tocar `TuCuerpoPage.vue:161`** (`router.push({ name: 'guia-inicio' })`) y los `to:` del layout. `GuiaHomePage.vue:73,77` navega por nombre (`guia`, `tu-cuerpo`), no por path.
6. **`ANATOMIA_ALUMNOS_ENABLED` es `true` fijo** (`featureFlags.ts:58`, comentario: "Prendido en todos los entornos por decisión de Franco"). Con `false`, `guia-inicio`, `tu-cuerpo` y `tu-cuerpo-ficha` no se registran (`training/routes.ts:108-129`), así que la portada de Oráculo (que vive en `guia-inicio`) no existiría. Qué hacer con el flag lo decide el plan (CONTEXT, Discretion). Hoy hay 5 lecturas (tabla en la sección 6).
7. **No hay test de componente en la app** y `vitest.config.ts` es `environment: 'node'`, sin plugin de Vue: **un `.vue` no se puede importar desde un test**. No están `@vue/test-utils`, `jsdom` ni `happy-dom` (`package.json`). El patrón vigente es lógica pura en `.ts` + test, y para estructura del template un "test de fuente" que lee el `.vue` como texto (`community-consent-dialog-source.test.ts`). `MainLayout.vue` hay que probarlo extrayendo funciones puras.
8. **`src/boot/modules.ts` exporta `modules` "para la navegación de MainLayout" pero nadie lo importa** (grep de `boot/modules` solo da el propio boot). La barra no usa los manifiestos: `mobileTabs` está escrito a mano en el layout. Registrar un módulo Ágora no cambia la barra.
9. **La base de `vue-tsc` está en `219.1-TYPECHECK-BASELINE.md`: 20 errores (todos preexistentes, ninguno de código de esta rama).** La 220 compara contra esa lista.
10. **Íconos:** `matAutoStories` y `matGroups` están en `@quasar/extras/material-icons/icons.json` (1.17.0, symlink a `et-202-carga`). `groups` ya se usa en producción (`EncuentroPage.vue:99`); `auto_stories` no se usa en ningún lado todavía.

## Clasificación de archivos

| Archivo nuevo/modificado | Rol | Flujo de datos | Análogo más cercano | Calidad |
|---|---|---|---|---|
| `src/modules/plan/components/PlanOraculoCard.vue` (nuevo; nombre a definir) | componente | request-response (lee store) | `modules/plan/components/TuPlanCard.vue` + tarjetas de `GuiaHomePage.vue` | rol |
| `src/modules/plan/utils/plan-card.ts` (nuevo, puro: modelo de la tarjeta por situación) | utilidad | transform | `modules/plan/utils/plan-timeline.ts` (`buildPlanTimeline`) | exacto |
| `src/modules/plan/utils/__tests__/plan-card.test.ts` (nuevo) | test | transform | `modules/plan/utils/__tests__/plan-timeline.test.ts` | exacto |
| `src/stores/usePlanSummaryStore.ts` (nuevo) | store | CRUD (lectura) + generación | `stores/useEncuentrosStore.ts` (`load`, `generation`, `reset`) | rol |
| `src/stores/__tests__/plan-summary-store.test.ts` (nuevo) | test | request-response | `stores/__tests__/novedades-store.test.ts`, `user-store-plan-unseen.test.ts` | exacto |
| `src/modules/anatomy/pages/GuiaHomePage.vue` (mod.: tarjeta de planes arriba, título) | página | request-response | sí misma | exacto |
| `src/utils/nav-tabs.ts` (nuevo, puro: lista de botones, punto, botón activo) | utilidad | transform | `utils/community-consent-view.ts`, `utils/bar-profile-photo.ts` | exacto |
| `src/utils/__tests__/nav-tabs.test.ts` (nuevo) | test | transform | `utils/__tests__/community-consent-view.test.ts` | exacto |
| `src/modules/guia/intro-auto-open.ts` (nuevo, puro: decide la apertura automática) | utilidad | transform | `modules/guia/new-member.ts` + `consentGate` | exacto |
| `src/modules/guia/__tests__/intro-auto-open.test.ts` (nuevo) | test | transform | `modules/guia/__tests__/new-member.test.ts` | exacto |
| `src/layouts/MainLayout.vue` (mod.) | layout | event-driven | sí mismo | exacto |
| `src/pages/AgoraPage.vue` o `src/modules/agora/pages/AgoraPage.vue` (nuevo, provisoria) | página | n/a (estática) | `pages/VolverPage.vue` (estática) y `modules/plan/{routes,index}.ts` (registro) | rol |
| `src/router/routes.ts` o `src/modules/agora/{routes,index}.ts` + `src/boot/modules.ts` (mod.) | ruta | n/a | `modules/plan/routes.ts` + `modules/plan/index.ts` | exacto |
| `src/modules/plan/pages/PlanesPage.vue` (mod. menor: flecha "Oráculo", escribir el resumen al store) | página | request-response | sí misma; `TuCuerpoPage.vue:22-30` (flecha de volver) | exacto |
| `src/modules/guia/empeza-aca-content.ts`, `anatomy/pages/TuCuerpoPage.vue`, `pages/ProfilePage.vue` (mod.: textos) | datos / página | n/a | sí mismos | exacto |
| `src/config/destinations.ts` (app), `el-templo-admin/src/config/destinations.ts`, `el-templo-api/src/modules/communications/destinations.ts` (mod., solo si se suma `oraculo`) | config | n/a | entradas `guia` / `estirar` | exacto |
| `el-templo-api/test/communications/destinations.test.ts`, `destinations-sync.test.ts` (mod.: 11 pasa a 12) | test | n/a | sí mismos | exacto |

---

## 1. Datos de la tarjeta de planes

### Cómo arma la tarjeta "Tu plan" su modelo (analog: `modules/plan/utils/plan-timeline.ts`)

**Función pura, sin Vue ni stores**: recibe el resumen del API y "hoy" en la sede (`YYYY-MM-DD`) y devuelve lo que se dibuja (L5-8, L192-242). Es el patrón a copiar para el modelo de la tarjeta de Oráculo.

Imports y constantes (L1-13):
```ts
import { daysBetween, formatShortDateEs } from 'src/utils/short-date'
import type { PlanSummary, PlanSummaryItem } from '../types'

/** Pase especial / plan que vence pronto: días a partir de los cuales se avisa. */
export const EXPIRING_SOON_DAYS = 3
/** Sin renovación cargada: desde cuántos días antes del vencimiento se muestra el nodo vacío. */
export const NO_RENEWAL_HINT_DAYS = 7
```

Reglas que la tarjeta nueva tiene que respetar para "decir lo mismo" (D-09, Discretion):
- `isSpecial(item)` = `item.planCategory === 'especial'` (L74-76). **El pase especial no usa "Vence pronto"**: `currentPill` (L145) exige `!isSpecial(item)`.
- "Por vencer" = `!isSpecial && daysLeft !== null && daysLeft <= EXPIRING_SOON_DAYS` (L145-147). `daysLeft = daysBetween(today, item.endDate)` (L152). Con `daysLeft === 0` el texto es "vence hoy" (L86).
- Texto de días (L85-88):
```ts
function daysLeftText(daysLeft: number): string {
  if (daysLeft === 0) return 'vence hoy'
  return daysLeft === 1 ? 'queda 1 día' : `quedan ${daysLeft} días`
}
```
- Meta del plan (L95-109): para pases especiales con saldo `Te quedan ${classesRemaining} de ${classesBudget} clases`; para regulares `${classesPerWeek} clases por semana` (o "1 clase por semana"). **Los regulares NO muestran el tope mensual** (`classesBudget`) aunque venga (L90-94, decisión de Franco 2026-10-28). El sketch 042 dice "3 veces por semana"; el modelo real dice "3 clases por semana": decidir cuál manda en el UI-SPEC.
- Pausa (L136-143): `status === 'paused'` → "En pausa" / "En pausa hasta el …" (`pauseEndDate`).
- Fin ya pasado (L153-157): con `daysLeft < 0` no se cuenta vencimiento.
- Sin plan: tres casos, ver `buildPlanTimeline` L192-242: (a) hay `current`; (b) no hay `current` pero hay `next` → nodo `gap` "Hoy no tenés plan" (L198-208); (c) nada: `no-plan` "Sin plan activo" si hay `history[0]` (L218-233) o `welcome` "Elegí tu plan" si nunca tuvo (L235-241). Sin montos en ningún estado.
- Fechas cortas: `formatShortDateEs(date, today)` (`utils/short-date.ts:23`) y `daysBetween(from, to)` (L33).

**Qué copiar:** una función `buildPlanCard(summary: PlanSummary | null, today: string, opts: { hasUnseen: boolean }): PlanCardModel` en `modules/plan/utils/plan-card.ts` que **importe `EXPIRING_SOON_DAYS`, `isSpecial`-equivalente y `daysLeftText` de `plan-timeline.ts`** (exportar los que hoy son privados: `isSpecial` L74, `daysLeftText` L85, `currentMeta` L99). Duplicar la regla de 3 días rompe el requisito "decir lo mismo". Tipo de resultado como unión discriminada, igual que `PlanTimelineModel` (L66-69), por ejemplo `kind: 'vigente' | 'por-vencer' | 'vencido' | 'sin-plan' | 'cargando' | 'error'`.

### Cómo se carga y se refresca hoy (qué hay y qué falta)

| Fuente | Quién la pide | Cuándo | Dónde queda |
|---|---|---|---|
| `plan-status` | `userStore.ensureMemberState()`: `boot/auth.ts:200`; `MainLayout.vue:319` (watch de `isAuthenticated`, `immediate`); Mi Templo `:717`, Entrenar `:83`, Perfil `:786` con `maxAgeMs: MEMBER_STATE_MAX_AGE_MS` (15 s) | al arrancar sesión y al entrar a esas pantallas | `userStore.planStatus` (`useUserStore.ts:214`) |
| `plan-summary` | solo `PlanesPage.vue:351-356` (`loadSummary()` en `onMounted`) | cada vez que se abre Planes, **siempre fresco** aunque haya datos (L286-289) | `ref` local `summary` de la página |
| "visto" | `PlanesPage.vue` `markSeen()` (L275-284): `userStore.clearPlanUpdateUnseen()` + `markPlanSummarySeen()` (`POST .../plan-summary/seen`), solo si `data.hasUnseen` (L296-301) | al cargar el resumen | apaga el punto |

`ensureMemberState` (`useUserStore.ts:947-956`) es el patrón de "una sola carga compartida con frescura":
```ts
function ensureMemberState(opts: { maxAgeMs?: number; force?: boolean } = {}): Promise<void> {
  if (opts.force) return forceFullLoad()
  if (memberLoad.isInFlight()) return memberLoad.run('refresh')
  if (!memberStateLoaded.value) return memberLoad.run('initial')
  const maxAge = opts.maxAgeMs ?? MEMBER_STATE_MAX_AGE_MS
  if (memberStateLoadedAt !== null && Date.now() - memberStateLoadedAt < maxAge) {
    return Promise.resolve()
  }
  return memberLoad.run('refresh')
}
```
Pero `plan-summary` NO está dentro de esa carga (`loadMemberState` hace 6 fuentes: suscripción, plan-status, trial-eligibility, my-progress, current-program, enrollments). Meterlo ahí cambiaría el contrato de `ensureMemberState`, que usan 5 pantallas y tiene 4 archivos de test (`user-store-member-state.test.ts`, `user-store-plan-state-loading.test.ts`, …). **No recomendado.**

### Receta recomendada (para el plan; la decisión es de él)

Un store chico `usePlanSummaryStore` (composition API, `defineStore('planSummary', () => {...})`), copiando de `stores/useEncuentrosStore.ts`:

- Contador `generation` que descarta respuestas tardías y se incrementa en `reset()` (`useEncuentrosStore.ts:47-60`, T-219-38).
- Falla de carga → no rompe la pantalla: `lastLoadOk = false`, log `warn`, conserva el valor previo (L62-66).
- `reset()` desde el `watch` de `isAuthenticated` de `MainLayout` en la rama `else` (`MainLayout.vue:329-351`, una línea más junto a `encuentrosStore.reset()` L336): un alumno nuevo en el mismo teléfono no ve el plan del anterior.

Patrón de `load` a copiar (`useEncuentrosStore.ts:47-71`):
```ts
async function load(): Promise<void> {
  const mine = ++generation
  loading.value = true
  try {
    const { data } = await api.get<{ encuentro: MemberEncuentro | null }>('/members/encuentros/next')
    if (mine !== generation) return
    next.value = data?.encuentro ?? null
    lastLoadOk.value = true
  } catch (err: unknown) {
    if (mine !== generation) return
    next.value = null
    lastLoadOk.value = false
    log.warn('Failed to load next encuentro', { error: err instanceof Error ? err.message : String(err) })
  } finally {
    if (mine === generation) { loading.value = false; loaded.value = true }
  }
}
```
Usar `fetchPlanSummary()` de `modules/plan/api.ts:5-8` (no repetir el `api.get`).

Cómo evitar duplicar llamadas (dos caminos, de menor a mayor cambio):
- **A (mínimo):** la portada pide `store.load()` al montarse; `PlanesPage` sigue como está pero **escribe** el `PlanSummary` que acaba de traer en el store (`store.set(data)`), así al volver a Oráculo la tarjeta ya está fresca y no hay pedido extra. Cero cambios al contrato de Planes.
- **B:** `PlanesPage` lee el resumen del store (borra sus `summary`/`summarySettled`/`summaryError`/`summaryRetrying`). Toca la máquina de estados de `resolvePlanesView` (`planes-view.ts`, 12 campos de entrada) y su test. Más riesgo, no pedido por la fase.

La tarjeta de Oráculo **no** debe llamar a `markPlanSummarySeen` (D-13: el punto se apaga al entrar a Planes, no al ver la tarjeta).

"Hoy" en la sede, no en el teléfono (`PlanesPage.vue:187-189`; copiar tal cual):
```ts
const today = computed<string | null>(() =>
  userStore.profile ? todayInTz(userStore.profile.branchTimezone ?? DEFAULT_BRANCH_TZ) : null,
)
```
Sin perfil no hay zona real: la tarjeta queda en esqueleto, nunca usa la zona por defecto como si fuera dato (comentario L184-186, D-08 de la 203).

Esqueleto / error: copiar `TuPlanCardSkeleton.vue` y el bloque de error con "Reintentar" de `PlanesPage.vue:17-22`. Con falla, "No pudimos cargar tu plan." (mismo texto, L18). Una falla es "no sé", nunca "Todavía no tenés plan" (`useUserStore.ts` comentario W3 en `loadPlanStatus`).

### Cómo se ve una tarjeta de GuiaHomePage (analog visual para el componente nuevo)

`modules/anatomy/pages/GuiaHomePage.vue`: cada tarjeta es un `<button>` entero con `kicker`, `ttl`, `txt`, `grow` y un `cta` falso (span) (L7-38). Estilos reusables:
```scss
@import 'src/css/brand';
@import 'src/css/premium-card';
.guia-home__hub { display: flex; flex: 1; flex-direction: column; gap: 12px; min-height: 0; padding: 14px; }
.guia-home__card { flex: 1 1 0; border: 1px solid $pd-light-line; border-radius: 20px; background: #fff; ... }   // L115-136
.guia-home__card--guia { border-color: $pd-surface; background-color: $pd-surface; color: $pd-cream; }          // L138-143
.guia-home__kicker { @include pd-role-label; font-size: 12px; letter-spacing: 0.1em; }                          // L160-165
.guia-home__cta { @include pd-cta(46px); display: inline-flex; align-self: flex-start; width: auto; flex: none; } // L207-215
```
**Ojo layout:** las dos tarjetas de hoy se reparten el alto con `flex: 1 1 0` (L105, L118). Una tercera tarjeta con el mismo `flex` las aplasta en pantallas bajas: la de planes debería ser `flex: none` (altura propia) y las dos de hoy seguir repartiéndose el resto (el sketch 042 lo menciona: "cuánto lugar pierden"). El `<h1 class="guia-home__sr">Guía</h1>` (L3) es solo para lectores de pantalla: pasa a "Oráculo" (o al título visible que elija el sketch, D-19).

Marco/tarjeta oscura reusable de "Tu plan" (`TuPlanCard.vue:113-127`): `@include pd-frame; ... @include pd-card; ... @include pd-line;` con `$pd-cream-2` en el kicker. Pills de estado: `.tp-pill--ok|new|mid|low` (`TuPlanCard.vue:27,55`; tonos `PillTone` en `plan-timeline.ts:15`). El tono `low` + ícono `schedule` es el de "Vence pronto" (L146).

Navegación al tocar (D-10): `router.push({ name: 'planes' })` (nombre registrado en `modules/plan/routes.ts:6`). Mismo estilo que `abrirHistorias` (`GuiaHomePage.vue:72-74`):
```ts
function abrirHistorias(): void {
  void router.push({ name: 'guia' })
}
```
Hay un detalle de pantalla "volver": `TuCuerpoPage.vue:22-30` ya tiene una flecha (`<button class="tu-cuerpo__back" aria-label="Volver a la Guía" @click="volverALaGuia">` con `<q-icon name="arrow_back" size="20px" aria-hidden="true" />`), que es el análogo para la flecha "‹ Oráculo" de Planes (sketch 042).

---

## 2. `MainLayout.vue` — qué se toca (1225 líneas)

### Lista de botones y tipos (L580-612)

```ts
interface MobileTab {
  to: string
  icon: string
  label: string
  size?: string
  badge?: boolean
  /** Punto mientras el socio no abrió "Empezá acá". */
  introBadge?: boolean
  /** Punto mientras haya un plan cargado por el staff que el socio todavía no vio en Planes. */
  planBadge?: boolean
  /** Prefijo de ruta con el que la tab se marca activa, si no es el propio `to`. */
  match?: string
}

const mobileTabs = computed<MobileTab[]>(() => {
  const tabs: MobileTab[] = [
    { to: '/mi-templo', icon: 'account_balance', label: 'Mi Templo', badge: true },
    {
      to: ANATOMIA_ALUMNOS_ENABLED ? '/training/guia/inicio' : '/training/guia',
      match: '/training/guia',
      icon: 'menu_book',
      label: 'Guía',
      size: '26px',
      introBadge: true,
    },
    { to: '/training', icon: 'img:/icons/entrenar.svg', label: 'Entrenar', size: '26px' },
  ]
  tabs.push({ to: '/reservas', icon: 'event_available', label: 'Reservas' })
  tabs.push({ to: '/planes', icon: 'card_membership', label: 'Planes', planBadge: true })
  return tabs
})
```
Orden nuevo: Mi Templo, **Ágora** (lugar 2), Entrenar, Reservas, **Oráculo** (lugar 5). Notas:
- `match` es **un solo prefijo** (`string`). Oráculo tiene que quedar marcado en `/training/guia*` **y** en `/planes*`: hay que pasar a `match?: readonly string[]` (o a una función). Es el cambio de tipo más importante del layout.
- `Entrenar` usa `size: '26px'` y un ícono `img:` propio; los íconos nuevos son `auto_stories`/`groups` (material). Tamaño por defecto `24px` (`tab.size ?? '24px'`, L94 y L189).
- Los `v-for` usan `tab.to` como `:key` (L89 `'rail-' + tab.to`, L184): Ágora y Oráculo no pueden compartir `to`.
- El riel de escritorio y la barra móvil recorren la **misma** `navTabs` (L86-103 y L180-199): un solo cambio cubre los dos.

### Punto (L534-546 y L614-627)

```ts
// L537-540: punto de "Empezá acá" — hoy lo ve CUALQUIER socio que nunca abrió las historias
const showIntroBadge = computed(() => {
  const profile = userStore.profile
  return !!profile && profile.role === 'member' && !profile.introStoriesSeenAt
})

// L544-546: punto de Planes — se apaga dentro de /planes
const showPlanBadge = computed(
  () => userStore.planStatus?.hasUnseenPlanUpdate === true && !route.path.startsWith('/planes'),
)

interface TabDot { label?: string }   // L614-617

function dotFor(tab: MobileTab): TabDot | null {   // L620-625
  if (tab.badge && progressionStore.evaluationEligible) return {}
  if (tab.introBadge && showIntroBadge.value) return { label: 'Novedad: Empezá acá' }
  if (tab.planBadge && showPlanBadge.value) return { label: 'Novedad: plan cargado' }
  return null
}

const navTabs = computed(() => mobileTabs.value.map((tab) => ({ ...tab, dot: dotFor(tab) })))  // L627
```
Qué cambia (D-11, D-14, D-15):
- El botón Oráculo tiene **ambas** banderas; `dotFor` devuelve un único punto (`TabDot` admite una sola `label`). Con los dos avisos a la vez hace falta una `label` que sirva (por ejemplo "Novedades" o la del primero); decisión de UI-SPEC.
- `showIntroBadge` suma `isNewMember(profile.memberSince)` (`modules/guia/new-member.ts:12`, ya importado en el layout L264). Sin `memberSince` cuenta como veterano (sin punto): es el mismo comportamiento de la apertura automática.
- El punto de Planes ya se apaga en `/planes`; el del botón unificado debería seguir apagando solo el componente "plan" estando en `/planes`, no el de "Empezá acá".
- Mi Templo conserva su punto (`badge`, `progressionStore.evaluationEligible`). No tocar.
- Hoy `dotFor` mezcla tres reglas con tres flags booleanos en la tab (`badge`, `introBadge`, `planBadge`). Para probarlo conviene extraerlo a `utils/nav-tabs.ts` con entrada plana: `{ isMember, introSeen, memberSince, now, hasUnseenPlan, path, evaluationEligible }` → `{ miTemplo, oraculo: {label}|null, ... }`.

### Botón activo (L629-639)

```ts
function isTabActive(tab: MobileTab): boolean {
  const tabTo = tab.match ?? tab.to
  // Exact match for /training to avoid matching /training/guia
  if (tabTo === '/training') {
    return (
      route.path === '/training' ||
      (route.path.startsWith('/training') && !route.path.startsWith('/training/guia'))
    )
  }
  return route.path.startsWith(tabTo)
}
```
La excepción de Entrenar (no marcarse dentro de `/training/guia`) debe conservarse (CONTEXT, "Botón activo"). Oráculo tiene que marcarse en: portada (`/training/guia/inicio` hoy), historias (`/training/guia`), "Tus músculos" (`/training/guia/cuerpo` y `/cuerpo/:slug`) y Planes (`/planes`). Ágora: ruta propia nueva; `/encuentros/:id` (fase 219, `routes.ts:102`) **no** lo marca hoy y la 221 decidirá. Con `startsWith`, `'/planes'` también marcaría `/planesXYZ`: irrelevante hoy.

### La apertura automática de "Empezá acá" (L453-484) y `consentStore.gate`

```ts
let introStoriesChecked = false
watch(
  [() => userStore.profile, () => consentStore.gate],
  ([profile, gate]) => {
    if (!profile || introStoriesChecked) return
    if (gate === 'unknown' || gate === 'pending') return
    introStoriesChecked = true
    if (gate === 'handled') return
    if (
      profile.role === 'member' &&
      profile.onboardingCompleted &&
      !profile.introStoriesSeenAt &&
      isNewMember(profile.memberSince) &&
      route.name !== 'guia'
    ) {
      void router.push({ name: 'guia' })
    }
  },
  { immediate: true },
)
```
- `consentStore.gate` es `ConsentGate = 'unknown' | 'pending' | 'handled' | 'clear'` (`utils/community-consent-view.ts:22`). Reglas (L46-54): sin sesión `clear`; sin `checked` `unknown`; sin perfil fresco o `profileStale` `clear`; no-miembro `clear`; `handledThisOpening` `handled`; `required === true` `pending`, si no `clear`.
- El `watch` espera con `unknown`/`pending`; con `handled` **consume** el intento (`introStoriesChecked = true`) sin abrir nada (D-04: vuelve a intentarse en la apertura siguiente porque `introStoriesChecked` vive en el setup del layout y se pierde al recargar); con `clear` evalúa.
- Navega a `{ name: 'guia' }` (las historias), **no** a la portada (D-03): no cambiar ese destino.
- Es el candidato directo a extraer como función pura: `decideIntroAutoOpen({ profile: { role, onboardingCompleted, introStoriesSeenAt, memberSince } | null, gate, alreadyChecked, routeName, now }) → 'wait' | 'skip' | 'open'`. Tabla de verdad a probar: sin perfil / ya chequeado = `wait`; gate `unknown`|`pending` = `wait`; `handled` = `skip` (y marca el chequeo); `clear` con cada condición del `if` en falso = `skip`; todas en verdad = `open`; ya estando en `guia` = `skip`. Misma estrategia que `consentGate` + `shouldOpenConsent` (`community-consent-view.ts:46-62`) y su test.
- Otros consumidores del gate en el layout, que la fase hereda sin tocar: L360-366 (`avisosStore.evaluate()` solo con `'clear'`) y L445-451 (`maybeRequestReview`). Regla: toda acción automática nueva espera `gate === 'clear'` (CONTEXT D-04).

### Resto del layout que NO se toca
`watch` de `isAuthenticated` L309-354 (se le suma `planSummaryStore.reset()` en el `else` si se crea el store), `onVisibilityChange` L424-432 (podría refrescar el resumen al volver a primer plano, opcional), estilos `.tab-dot` L985-991 (mismo punto en barra y riel), `mobile-tabs`/`mobile-tab` L1020-1035.

---

## 3. Ágora provisoria: página y registro de ruta

### Página simple existente (analog: `pages/VolverPage.vue`, 122 líneas)
Estructura: `<q-page padding>` con una tarjeta centrada, `q-icon`, `<h1>`, `<p>` (L1-50). Es lo más cercano a "ícono + título + texto + 'Muy pronto'". Alternativa dentro del mismo módulo que Oráculo: copiar el esqueleto de `GuiaHomePage.vue` (`<q-page class="guia-home">`, `<h1 class="guia-home__sr">`, estilos `@import 'src/css/brand'; @import 'src/css/premium-card';`).

Texto provisorio propuesto por el sketch 042 (a confirmar en UI-SPEC): "Ágora", "La comunidad de El Templo. Acá vas a encontrar el Olimpo de la semana y los encuentros.", "Muy pronto". Poner el texto en una constante (ver sección 5), no suelto en el template.

### Cómo se registra una ruta (dos caminos vigentes)

1. **Módulo propio con `index.ts`** (patrón de `plan`, `goal-plan`, `training`): `modules/plan/routes.ts`
```ts
const routes: RouteRecordRaw[] = [
  { path: 'planes', name: 'planes', component: () => import('./pages/PlanesPage.vue'), meta: { requiresAuth: true } },
]
```
y `modules/plan/index.ts`
```ts
export const manifest: ModuleManifest = { name: 'plan', label: 'Planes', icon: 'card_membership', basePath: '/planes', routes }
export function registerModule(router: Router): void {
  routes.forEach((route) => { router.addRoute('layout', route) })
}
```
Se engancha en `src/boot/modules.ts`: imports de `manifest`/`registerModule` (L2-17), el array `modules` (L24-34, con el comentario `// agoraManifest,` en **L33**) y el `boot(({ router }) => {...})` (L36-47, comentario `// registerAgora(router)` en **L46**). Hay que descomentar esas dos líneas y sumar el import. Ojo: el path es **relativo sin barra** (`'planes'`) porque `addRoute('layout', …)` lo cuelga del padre `/`. `meta.requiresAuth` está presente pero **ningún guard lo lee** (`grep requiresAuth src/router/*.ts` vacío): la protección sale de `publicRoutes`/`authAgnosticRoutes` en `router/guards.ts`.
2. **Ruta directa en `router/routes.ts`** dentro de los `children` del layout (L65-135): `{ path: 'encuentros/:id', name: 'encuentro', component: () => import('pages/EncuentroPage.vue') }` (L101-105, fase 219). Es lo que usó la 219 para `encuentros/:id`. Más simple si Ágora no va a tener submódulo todavía; **la 221 va a necesitar el módulo**, así que conviene crear `modules/agora/` ya (ver nota de `ModuleManifest`, `modules/types.ts`).

Nombre de la ruta: `agora` (para no chocar con `encuentro`). Path sugerido: `agora`.

**Redirects de compatibilidad (precedente):** `routes.ts:42-45` (`/empeza-aca` → `/training/guia`) y `routes.ts:114-119` (`mis-referidos` → `{ name: 'mis-invitados' }`). Si la portada cambiara de path, copiar esto; por D-03/Discretion las direcciones de hoy se quedan, así que no hace falta.

---

## 4. Utils puros con test: convenciones

| Qué | Dónde viven los tests | Cómo importan | Nombre |
|---|---|---|---|
| `modules/plan/utils/planes-view.ts` | `modules/plan/utils/__tests__/planes-view.test.ts` | `import { resolvePlanesView, type PlanesViewInput } from '../planes-view'` | `<util>.test.ts` |
| `modules/progression/utils/today-card.ts` | `modules/progression/utils/__tests__/today-card.test.ts` | `from '../today-card'` y `import type { MemberPlanStatus } from 'src/types/plan-status'` | idem |
| `modules/guia/new-member.ts` | `modules/guia/__tests__/new-member.test.ts` | `import { isNewMember, NEW_MEMBER_DAYS } from '../new-member'` | idem |
| `utils/community-consent-view.ts` (gate) | `utils/__tests__/community-consent-view.test.ts` | `from 'src/utils/community-consent-view'` (alias `src`) | idem |

Reglas del patrón:
- Carpeta `__tests__` **al lado** del archivo (o `utils/__tests__`), nombre `<nombre-del-util>.test.ts`. Hay también una carpeta global `el-templo-app/test/` con 17 tests viejos (p. ej. `router-guard.test.ts`, `whatsapp.test.ts`); lo vigente es el co-ubicado.
- `import { describe, it, expect } from 'vitest'` explícito aunque `globals: true`.
- Función pura con **un solo objeto de entrada** y valores simples; el test arma `baseInput(over)` con `Partial<>` y lo pisa por caso:
```ts
function baseInput(over: Partial<PlanesViewInput> = {}): PlanesViewInput {
  return { summarySettled: true, summaryFailed: false, ..., ...over }
}
```
Ejemplo en `planes-view.test.ts:4-21`, `community-consent-view.test.ts:16-24` (`const base: ConsentGateInput`).
- Reloj: el reloj **entra por parámetro** (`isNewMember(memberSince, now = new Date())`, `new-member.ts:12`); el test fija `const NOW = new Date('2026-09-24T12:00:00Z')` y `daysAgo(d)` (`new-member.test.ts:4-5`). Para fechas "YYYY-MM-DD" `plan-timeline.test.ts:10-12` usa el año en curso para no vencer: `const Y = new Date().getFullYear(); const TODAY = \`${Y}-10-28\``. Regla de la memoria del proyecto: nada de fechas fijas que dependan del calendario.
- Textos del alumno en constantes y el test los importa de ahí en vez de repetir el literal (`community-consent-view.test.ts:13-16`).
- Fakes de router: `{ push: vi.fn() } as unknown as Router` (`utils/__tests__/aviso-navigation.test.ts:6-8`). No hay `createRouter` ni `mount` en ningún test.
- Fakes de red/stores: ver sección 7.

---

## 5. Textos en constantes y estilos

### Textos que hoy nombran las pestañas viejas (a cambiar, D-Discretion)

| Texto | Archivo:línea | Estado hoy |
|---|---|---|
| "Volver a la Guía" (`aria-label`) | `modules/anatomy/pages/TuCuerpoPage.vue:26` | literal en el template |
| `volverALaGuia()` → `router.push({ name: 'guia-inicio' })` | `TuCuerpoPage.vue:160-162` | nombre de ruta, no texto |
| "Ver en Planes" | `pages/ProfilePage.vue:107` | literal en el template (`profile-row__go`) |
| "Tu plan" (rótulo de la fila de Perfil) | `ProfilePage.vue:85` | no cambia, solo se mira |
| historia "Todo en tu bolsillo", bullet `bold: 'Planes'` | `modules/guia/empeza-aca-content.ts:211-213` | dato en el archivo de contenido |
| botón "Ver la Guía" del último slide | `empeza-aca-content.ts:225` (`secondaryCta: { label: 'Ver la Guía', routeName: 'guia' }`) | dato |
| `<h1 class="guia-home__sr">Guía</h1>` | `GuiaHomePage.vue:3` | literal |
| `label: 'Guía'` / `'Mi plan'` / `'Programas'` | los 3 `destinations.ts` | etiquetas del selector del admin |
| comentarios `la Guía ya tiene su propio tab` | `ProfilePage.vue:262`, comentario de `MainLayout.vue:588,619` | solo comentarios |

`empeza-aca-content.ts` es el patrón "archivo de datos único" (cabecera L2-6: "Reemplazar contenido es editar SOLO este archivo"). Los otros dos (`TuCuerpoPage`, `ProfilePage`) tienen el texto suelto en el template; el requisito (CONTEXT: "viven en constantes") pide moverlos. Análogos de constantes de copy de fase reciente: `constants/community-consent-copy.ts` (importado por `utils/community-consent-view.ts:8-13` y por su test) y `constants/encuentros-copy.ts`. Carpeta para el copy nuevo: `src/constants/oraculo-copy.ts` (nombres sugeridos: `ORACULO_TAB_LABEL`, `AGORA_TAB_LABEL`, `ORACULO_BACK_LABEL`, textos de cada situación de la tarjeta).

No existe un `*-copy.ts` para la Guía ni la barra hoy. `src/constants/route-labels.ts` es otra cosa (códigos de rutas de entrenamiento: FL, MU…); **no** tocar.

### Estilos
- `src/css/_premium-card.scss`: tokens (`$pd-surface #2c2318`, `$pd-cream`, `$pd-cream-2`, `$pd-cream-3`, `$pd-light-line`, `$pd-ink`, `$pd-ink-2`, `$pd-terra-ink`) y mixins (`pd-frame` L95, `pd-card` L134, `pd-line` L149, `pd-cta` L294, `pd-role-label` L395, `pd-sheen-keyframes` L359, `pd-chip-aura` L430). Uso: `@import 'src/css/premium-card';` dentro del `<style scoped lang="scss">` (`GuiaHomePage.vue:81-83`, `TuPlanCard.vue:107-108`).
- `src/css/_brand.scss`: paleta de marca (`$brand-terracotta`, `$brand-aged-gold`; `MainLayout.vue:665`). **Paleta cálida sin azul** (regla del proyecto). La variante B del sketch usa terracota llena: usar `$pd-btn-a`/`$pd-btn-b` (`_premium-card.scss:17-18`), que ya cumplen contraste con blanco encima (4.9:1 y 7.4:1).
- `src/constants/sceneVeil.ts`: `NOCHE_GRADIENT` y `sceneBackgroundStyle(gradient)` (L12, L30): foto de las barras con velo, usada por la tarjeta "Empezá acá" (`GuiaHomePage.vue:51,56`). No hace falta tocarlo.
- Punto de novedad: la clase global `.tab-dot` del layout (crema con aro `#7e4529`, `MainLayout.vue:985-991`). **Es `scoped` en el layout**: la tarjeta de Oráculo no la hereda; el punto dentro de la tarjeta (D-12) necesita su propio estilo (sketch: "al lado del rótulo", no en una esquina), con el mismo aria-label ("Novedad: …") para lectores de pantalla.

---

## 6. Interruptor `ANATOMIA_ALUMNOS_ENABLED`

Definición: `src/config/featureFlags.ts:58` `export const ANATOMIA_ALUMNOS_ENABLED = true` (constante, no variable de entorno). Comentario L52-57: con `false`, "la Guía abre las historias como antes y el cuerpo de Entrenar no es tocable".

| Dónde se lee | Línea | Qué hace con `true` / qué pasa con `false` |
|---|---|---|
| `layouts/MainLayout.vue` import / `mobileTabs` | 265, 600 | `to` del botón Guía: `'/training/guia/inicio'` (portada) / `'/training/guia'` (historias directo) |
| `modules/training/routes.ts` | 2, 108-129 | registra `guia-inicio`, `tu-cuerpo`, `tu-cuerpo-ficha` / no existen |
| `modules/training/components/semana/SemanaTab.vue` | 112, 207 | `tocable = ANATOMIA_ALUMNOS_ENABLED && props.interactive`: cuerpo de Entrenar tocable / no tocable |
| `modules/anatomy/pages/GuiaHomePage.vue` | 46 (solo comentario) | "solo existe con el flag" |
| `modules/anatomy/pages/TuCuerpoPage.vue`, `anatomy/stores/anatomyStore.ts` | 96, 16 (solo comentarios) | idem |

Con el flag **apagado hoy**: el botón de Guía va directo a las historias, la portada no existe y `TuCuerpoPage`/`SemanaTab` con links a `tu-cuerpo` (`SemanaTab.vue:296,301`) navegarían a una ruta inexistente (hoy están protegidos por `tocable`). Con Oráculo, la portada tiene que existir siempre (tiene la tarjeta de planes): o se **saca la condición de la ruta `guia-inicio`** del `...(ANATOMIA_ALUMNOS_ENABLED ? [...] : [])` (dejando solo `tu-cuerpo*` bajo el flag) o se elimina el flag del botón. No hay tests que fijen el valor del flag (`grep ANATOMIA_ALUMNOS_ENABLED` en `__tests__`/`test`: vacío). Decisión del plan.

---

## 7. Tests y verificación de la app

### Cómo corren los tests unitarios
- `el-templo-app/package.json`: `"test": "vitest run"`, `"test:watch": "vitest"`. Vitest `^4.0.18`, Pinia `^3.0.4`. Un archivo: `cd el-templo-app && timeout 300 pnpm exec vitest run <ruta>` (comando de `219.1-EJECUTORES.md`, tabla "Comandos de verificación"). Regla de la memoria: **en local se corre el typecheck, no la suite completa** ("tests: CI"); los ejecutores corren solo los archivos que tocan, nunca dos vitest a la vez.
- `vitest.config.ts` (14 líneas): `test: { globals: true, environment: 'node' }` y un único alias `src` → `./src`. **Sin plugin de Vue, sin `jsdom`/`happy-dom`, sin `@vue/test-utils`.** El alias `boot/*`, `stores/*`, `pages/*`, `components/*`, `layouts/*` de `tsconfig.json` y de Quasar **no** existe en Vitest.
- 127 archivos `*.test.ts` bajo `src/` más 17 en `test/`. **Cero tests de componente, de `MainLayout` ni de la barra.**

### Patrones para mockear
- **Stores Pinia** (composition): `setActivePinia(createPinia())` en `beforeEach`, `vi.mock('src/utils/logger', () => ({ createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }) }))` y `vi.mock('src/boot/axios', () => ({ api: { get: vi.fn(), post: vi.fn() } }))`; `vi.mocked(api.get).mockResolvedValue({ status: 200, data: {...} })`. Ejemplos: `stores/__tests__/user-store-plan-unseen.test.ts:1-30`, `novedades-store.test.ts:1-12`.
- **Store que importa `useAuthStore`:** también `vi.mock('boot/axios', ...)` (el alias de Quasar no resuelve en Vitest) — `community-consent-store.test.ts:9-17`; y `vi.mock('src/utils/app-version', ...)` si hace falta.
- **Respuesta en vuelo** controlable: helper `deferred<T>()` (`user-store-plan-unseen.test.ts:14-20`) para tests de carreras (`generation`).
- **Router:** objeto falso `{ push: vi.fn() } as unknown as Router` (`aviso-navigation.test.ts:6-8`). **No** hay `createRouter`/`createMemoryHistory` en ningún test.
- **Estructura de un `.vue`** (sin `mount`): "test de fuente": `readFileSync(fileURLToPath(new URL('../../components/X.vue', import.meta.url)), 'utf8')`, cortar `<script` / `<style`, quitar comentarios antes de buscar palabras (`utils/__tests__/community-consent-dialog-source.test.ts:7-21`; otro: `modules/conquer/styles/__tests__/conquer-tokens.test.ts`). Es el único camino sin dependencias nuevas. **Montar el layout requeriría instalar `@vue/test-utils` + un entorno DOM: pregunta para Franco, la memoria prohíbe instalar sin preguntar.**
- **Contador de apertura / punto / activo del layout:** extraer a funciones puras (sección 2) y probar con el estilo `baseInput(over)`.

### Typecheck (`vue-tsc`) y lint
- App typecheck (de `219.1-EJECUTORES.md`, tabla): `cd el-templo-app && /home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json`. `el-templo-app/node_modules/.bin` **no** trae `vue-tsc` (solo `tsc`, `eslint`, `vitest`, `eslint-config-prettier`); por eso se usa el del checkout principal (verificado: existe, `-rwxr-xr-x`). Si ese binario faltara, es "queda para CI" (la CI NO typechequea la app: memoria `reference_ci_no_typecheck_frontends`).
- **Línea base:** `.planning/phases/219.1-consentimiento-de-la-comunidad/219.1-TYPECHECK-BASELINE.md` (2026-11-30, HEAD `2e0996d22`). **20 errores** de la app, listados como `archivo(línea): TSxxxx` (p. ej. `src/boot/axios.ts(28/182/184/185): TS2339`, `src/boot/sentry.ts(55/61/61/67): TS2339`, `src/config/featureFlags.ts(40): TS2339`, `src/router/index.ts(1): TS2307`, `src/router/routes.ts(145): TS7016`, `src/utils/logger.ts(29): TS2339`, 3 en `axios-refresh-lock.test.ts`, etc.). Regla: "sin errores nuevos = ningún par **archivo + código** fuera de la lista (se compara por archivo y código, no por línea)". Es de la 219.1; la 220 puede reusarla tal cual, o generar `220-TYPECHECK-BASELINE.md` en el primer plan (la 219.1 lo hizo así), porque las líneas se mueven al editar `routes.ts`. Los pares a vigilar: `src/router/routes.ts` (TS7016, línea 145) y `src/config/featureFlags.ts` (TS2339): se tocan en esta fase y **no** son errores nuevos si siguen siendo el mismo código.
- Lint: `cd el-templo-app && node_modules/.bin/eslint <archivos tocados>` (0 errores). Script general: `eslint -c ./eslint.config.js "./src*/**/*.{js,ts,cjs,mjs,vue}"`.
- Formato: `el-templo-app/node_modules/.bin/prettier --write <archivos>` (rutas, nunca carpetas) antes de `git add`. Hooks de Husky/lint-staged hacen lo mismo al commitear.

---

## 8. Espejos de destinos y test de sincronía

### Los tres archivos

| Espejo | Ruta | Formato | `APP_SECTIONS` |
|---|---|---|---|
| Fuente | `el-templo-api/src/modules/communications/destinations.ts` | comillas dobles, `;` | L65-134 (11 entradas) |
| Admin | `el-templo-admin/src/config/destinations.ts` | comillas simples, `;` | misma lista |
| App | `el-templo-app/src/config/destinations.ts` | comillas simples, **sin** `;` | L29-96 |

Entradas relevantes hoy (idénticas en los 3, con `route` literal):
```ts
{ key: 'programas', label: 'Programas', route: '/planes' },
{ key: 'mi_plan',   label: 'Mi plan',    route: '/planes' },
{ key: 'guia',      label: 'Guía',       route: '/training/guia' },
{ key: 'empeza_aca',label: 'Empezá acá', route: '/training/guia' },
```
Y el tipo `AppSectionKey` (unión de literales) en cada archivo (app L10-22, API L32-49).

### Qué hay que tocar para sumar `oraculo`
1. **3 archivos**: sumar `| 'oraculo'` a `AppSectionKey` y una entrada nueva al final de `APP_SECTIONS` (después de `estirar`, para no mover los índices): `{ key: 'oraculo', label: 'Oráculo', route: '/training/guia/inicio' }` (la ruta: ver hallazgo 4). **Sin comentarios dentro de la tupla** (el regex del test exige key/label/route contiguos; lo advierte el comentario de `app/src/config/destinations.ts:45-48`).
2. **API** `destinations.ts`: `appSectionForRoute` (L191, `switch` de rutas) devuelve `mi_templo` por defecto: `"/training/guia/inicio"` hoy cae en `mi_templo`. Mapearla es opcional y **no** es regresión; solo afecta la semilla de plantillas de sistema (`seedTemplates`, migración 0239). También el comentario "Las 11 secciones curadas" encima de `AppSectionKey` (L28-31).
3. **Tests que cuentan 11 (3):**
   - `el-templo-api/test/communications/destinations.test.ts:22-24` — `expect(APP_SECTIONS).toHaveLength(11)` (con los comentarios de historia L20-21).
   - `el-templo-api/test/communications/destinations-sync.test.ts:64-75` — tres `toHaveLength(11)` ("la API / el espejo del admin / el espejo de la app tiene exactamente 11 secciones"), más L43-44 de comentarios. Los 3 `toEqual` de comparación profunda (L77-87) se arreglan solos si los tres archivos coinciden.
   - Agregar un caso nuevo con el estilo del de `estirar`/`conquer` (`destinations.test.ts:26-55`): `isAppSectionKey('oraculo')`, `resolveDestinationRoute`, `fallbackRouteFor`, `validateDestination` ok.
   - `el-templo-api/test/communications/destinations.test.ts:114` (el que CONTEXT cita para `/planes`) sigue verde: no cambia `mi_plan`.
4. **Test de la app que fija `/planes`**: `src/boot/__tests__/push-destination.test.ts:82` (`destination app_section sin destinationSection cae al route`) y `today-card.test.ts:594,673,702,703`: no cambian. Un caso nuevo `resolveTapRoute({ destination: 'app_section', destinationSection: 'oraculo' })` se agrega a `push-destination.test.ts` (patrón L60-70).
5. **Admin:** `DestinoSelector.vue:55` arma el selector con `APP_SECTIONS.map(...)`: la opción nueva aparece sola. Consumidores que usan los labels (`TarjetasTab.vue`, `AvisoEditorDialog.vue`, `PushRuleEditorDialog.vue`, `AvisosTab.vue`, `utils/novedades.ts:112`) leen la lista, no la enumeran. Sin test de admin que cuente secciones (grep vacío).

### ¿Migración o cambio de validación? **No**
- Columnas: `destination_section varchar(40)` NULL en `communications.ts:92,248`, `notifications.ts:145,255`, `member-notifications.ts:60`. `oraculo` (7) cabe.
- JSON Schema de `communications/schemas.ts`: `destinationSection` es string libre; el comentario L11-13 lo dice explícito. La única barrera es `validateDestination` → `isAppSectionKey` (L172 del API), que lee `APP_SECTIONS`, así que sumar la entrada alcanza.
- Datos viejos: `guia`, `empeza_aca`, `mi_plan`, `programas` se quedan con sus claves y rutas (las filas guardadas siguen resolviendo). Es la regla del propio archivo: "La key `empeza_aca` NO se borra".
- `resolveTapRoute` en la app (`boot/push-notifications.ts:43-47`) resuelve la clave por la lista de la app; clave desconocida → `data.route` (L49-51) → `/mi-templo` (L52): nunca 404 por clave.

---

## 9. Navegación entrante que la fase NO puede romper (NAV-04)

| Quién navega | Dónde | A dónde |
|---|---|---|
| Apertura automática | `MainLayout.vue:480` | `{ name: 'guia' }` (historias) |
| Tap de push / bandeja | `boot/push-notifications.ts:31-53` (`resolveTapRoute`), `utils/aviso-navigation.ts:13-20` (`router.push(destination.route)`) | la ruta guardada del aviso (`/planes`, `/training/guia`, …) |
| "¿Qué es X?" de Entrenar | `BlockChoiceCard.vue:116`, `BlockCard.vue:132`, `semana/BlockExercisesCard.vue:76`, `player/SummaryBlockCard.vue:109` | `{ name: 'guia', query: { slide } }` |
| "Tus músculos" | `semana/SemanaTab.vue:296,301`; `GuiaHomePage.vue:77` | `tu-cuerpo` |
| Perfil / patrocinadores / card de hoy | `ProfilePage.vue:77`, `SponsorSheet.vue:156`, `today-card.ts:301,348,349` | `/planes` |
| Redirect viejo | `routes.ts:42-45` | `/empeza-aca` → `/training/guia` |

Todos usan **nombres de ruta** (`guia`, `tu-cuerpo`, `planes`, `guia-inicio`) o paths (`/planes`, `/training/guia`). Mantener nombres y paths = ningún cambio en estos 12 puntos.

## Patrones compartidos

### Fail-open y esqueleto en pantallas que dependen de red
**Fuente:** `PlanesPage.vue:17-24` (error con Reintentar / esqueleto) y `planes-view.ts` (`resolvePlanesView`, pura). **Aplicar a:** la tarjeta de planes de Oráculo.

### Un store por dominio con `reset()` al desloguear
**Fuente:** `useEncuentrosStore.ts` y los `reset()` de `MainLayout.vue:329-351`. **Aplicar a:** `usePlanSummaryStore`.

### Reglas puras con la entrada plana y un `baseInput`
**Fuente:** `utils/community-consent-view.ts` + `utils/__tests__/community-consent-view.test.ts`; `modules/guia/new-member.ts`. **Aplicar a:** `nav-tabs.ts`, `intro-auto-open.ts`, `plan-card.ts`.

### Espera al pop-up de consentimiento
**Fuente:** `MainLayout.vue:360-366` y `453-484`. **Aplicar a:** cualquier acción automática nueva (`consentStore.gate === 'clear'`).

### Logging y TypeScript
Sin `console.*`: `createLogger('Nombre')` de `src/utils/logger` (`PlanesPage.vue:140`). `catch (err: unknown)` con `err instanceof Error ? err.message : String(err)` (`PlanesPage.vue:279-282`). Sin `any`.

## Sin análogo

| Archivo | Rol | Flujo | Motivo |
|---|---|---|---|
| Test que monte `MainLayout` o `GuiaHomePage` | test | n/a | No hay `@vue/test-utils` ni entorno DOM en la app; el patrón es función pura + test de fuente. Montar = instalar dependencias (pregunta para Franco) |
| Store/composable compartido de `plan-summary` | store | lectura | No existe: hay que crearlo (análogo de forma: `useEncuentrosStore`) |
| Punto de aviso dentro de una tarjeta (D-12) | componente | n/a | Hoy los puntos solo existen en la barra (`.tab-dot`, scoped en el layout) |

## Metadata

**Alcance de búsqueda de análogos:** `el-templo-app/src` (layouts, stores, modules/plan, modules/guia, modules/anatomy, modules/training, modules/progression, utils, config, constants, boot, router), `el-templo-app/test`, `el-templo-api/src/modules/communications`, `el-templo-api/src/db/schema`, `el-templo-api/test/communications`, `el-templo-admin/src/config` y `components/comunicaciones`.
**Archivos leídos:** ~35 (varios solo por rango). Total de archivos de test de la app contados: 127 + 17.
**Fecha de extracción de patrones:** 2026-11-30.
