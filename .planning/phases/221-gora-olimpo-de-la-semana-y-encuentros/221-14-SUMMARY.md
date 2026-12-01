---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 14
subsystem: app
tags: [agora, olimpo, store, view-model, copy, D-29]
requires: ["221-22"]
provides:
  - "types/agora.ts: espejo de las respuestas de encuentros y del Olimpo (con period y periods)"
  - "constants/agora-copy.ts: textos de la lista, la fila propia y lo que depende del período"
  - "utils/olimpo-view.ts y utils/agora-view.ts: modelo de vista puro"
  - "stores/useAgoraStore.ts: próximos, pasados, conteo de nuevos y tablas del Olimpo por combinación"
affects: [221-15, 221-16, 221-17, 221-18, 221-19, 221-20, 221-21]
key-files:
  created:
    - el-templo-app/src/types/agora.ts
    - el-templo-app/src/constants/agora-copy.ts
    - el-templo-app/src/constants/__tests__/agora-copy.test.ts
    - el-templo-app/src/utils/olimpo-view.ts
    - el-templo-app/src/utils/__tests__/olimpo-view.test.ts
    - el-templo-app/src/utils/agora-view.ts
    - el-templo-app/src/utils/__tests__/agora-view.test.ts
    - el-templo-app/src/stores/useAgoraStore.ts
    - el-templo-app/src/stores/__tests__/agora-store.test.ts
  modified: []
decisions: []
requirements: [COM-01, COM-02, COM-03, COM-04, COM-07]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 14: base de la app para Ágora Summary

Tipos, textos, modelo de vista y store de Ágora, sin ningún `.vue`. Se trabajó en la copia propia `/home/franco/projects/et-comunidad-2-app` (rama `feat/comunidad-2-app`, comprobada con `pwd` y `git rev-parse --abbrev-ref HEAD` antes de escribir y antes de cada commit). No se leyó ni escribió nada en `/home/franco/projects/et-comunidad-2` ni en `/home/franco/projects/el-templo` (de ahí solo se ejecutó el binario de `vue-tsc`).

## Commits

| Hash | Título |
|---|---|
| `ff57f1c13` | feat(221-14): tipos, textos y modelo de vista de Ágora |
| `e3a166821` | feat(221-14): store de Ágora |
| (este documento) | docs(221-14): resumen del plan |

## Comprobado al empezar

Las cinco claves de la API están en `el-templo-api/test/tenant-manifest.ts` de la copia: `GET /api/members/encuentros/unseen-count` (L1246), `POST .../seen` (L1247), `GET .../past` (L1251), `GET .../upcoming` (L1255) y `GET /api/members/aura/olimpo` (L2237). HEAD de partida `b343f504e`, árbol limpio.

## Tipos contra los ejemplos reales

Se compararon campo por campo `OlimpoResponse` con el ejemplo de `221-22-SUMMARY.md` (tabla `mes`, `periods`, `selected.period`, `tables[].period`), `UpcomingEncuentrosResponse` con el de `221-11-SUMMARY.md`, `PastEncuentro` con el de `221-09-SUMMARY.md` (`{id,title,date,cover{kind,key,url},count,countKind}`) y las dos rutas de conteo con `221-08-SUMMARY.md` (`{count}` y 204). **No hay ninguna diferencia de nombre entre los ejemplos reales y el contrato del plan.** Lo único del `221-04-SUMMARY.md` que NO se tomó es `weeks` / `monday` / `selected.week`, que el plan 22 reemplazó (el ejemplo de 04 quedó viejo; mandan los de 22).

## Resultado exacto de cada comando

| Comando | Resultado |
|---|---|
| `vitest run src/utils/__tests__/olimpo-view.test.ts` | 53 de 53 verdes |
| `vitest run src/utils/__tests__/agora-view.test.ts` | 13 de 13 verdes |
| `vitest run src/constants/__tests__/agora-copy.test.ts` | 31 de 31 verdes (incluye "toda clave se usa" y la palabra prohibida) |
| `vitest run src/stores/__tests__/agora-store.test.ts` | 35 de 35 verdes |
| Suite completa (`vitest run --exclude test/level-display.test.ts`, 36,8 s) | **168 archivos verdes, 3057 tests verdes**, 0 rojos |
| `vue-tsc` por pares (tras la tarea 1 y tras la tarea 2) | salida IGUAL al bloque "Pares de la app" de la línea de base: 11 pares, 20 errores, mismo archivo, mismo código y misma cantidad |
| eslint (los 9 archivos) | 0 errores, 0 avisos |
| prettier `--write` | aplicado antes de cada `git add` (reformateó mis archivos; los tests se corrieron otra vez después) |
| grep `sort(` / `getBoundingClientRect` / `import.meta.env` (sin líneas de comentario) en `olimpo-view.ts` y `agora-view.ts` | 0 |
| grep `console.` / `: any` / `as any` en `useAgoraStore.ts` | 0 |
| grep `members/aura/olimpo` y `members/encuentros/seen` en el store | presentes |
| `git diff --stat b343f504e HEAD` | 9 archivos, todos en `el-templo-app/src`, todos nuevos; sin `.vue`, sin `el-templo-api/`, sin `el-templo-admin/` |

Sobre el conteo de la línea de base: `221-TYPECHECK-BASELINE.md` dice "164 archivos, 2939 tests" para la suite sin `level-display`. Esos 2939 son los verdes de la suite COMPLETA (incluyen los 14 verdes de `level-display`); sin ese archivo son 2925. Hoy: 2925 + 132 nuevos = 3057. Cuadra.

## Mutaciones (copia al scratchpad antes, restauración comprobada con `cmp` en todas)

| # | Mutación | Resultado |
|---|---|---|
| (a) | `olimpoRowViews`: atenuar por `repeat` también en el puesto 1 | **mordió**: 1 rojo, "varios primeros: si las dos primeras filas son puesto 1, ninguna se atenúa" |
| (b) | `olimpoRowViews`: invertir las filas | **mordió**: 6 rojos (orden, tono, separador, varios primeros, aria, no reordena) |
| (b2) | `olimpoRowViews`: ordenar las filas por Aura de mayor a menor (la mutación literal del plan) | **mordió**: 1 rojo, "no reordena: conserva el orden recibido aunque no sea el de los puestos" |
| (c) | `pastCountView`: palabra de "fueron" para los dos tipos | **mordió**: 3 rojos (los tres casos de `anotados`) |
| (g) | `periodBarView`: título de semana siempre | **mordió**: 5 rojos (mes esta, mes pasada y los tres de "períodos sin cargar") |
| (d) | `refreshEncuentro`: `isNew: false` fijo | **mordió**: 1 rojo, "pide ESA tarjeta y la reemplaza en su misma posición, conservando su isNew" |
| (e) | `loadOlimpo`: pedir siempre aunque la combinación esté cargada | **mordió**: 1 rojo, "una combinación ya cargada vuelve sin pedido" |
| (f) | `reset()`: sin `generation++` | **mordió**: 2 rojos, "reset() con un pedido en vuelo..." y "una respuesta que llega después de un reset se descarta" |
| (h) extra | `runUpcoming`: aplicar `unseenCount` sin mirar `unseenSeq` | **mordió**: 1 rojo, "un conteo que llega de un pedido anterior a markSeen no vuelve a prender el punto" |
| (i) extra | `runOlimpo`: `isLatest = true` siempre | **mordió**: 1 rojo, "dos respuestas desordenadas..." |

Todas mordieron a la primera; ninguna se dio por equivalente. Después de cada una se restauró desde la copia y se verificó con `cmp` (`RESTORED`); al final `git status --short` limpio.

## Desviaciones y decisiones

1. **Orden RED/GREEN.** En la tarea 1 escribí la implementación (copy, vistas, tipos) antes que los tests, y en la tarea 2 el store antes que su test; el plan pide los tests primero. Compensado con las 10 mutaciones de arriba, todas mordieron.
2. **`upcomingCountLabel(n)` extra en `agora-view.ts`.** El plan quiere `upcomingCount(n)` en `agora-copy.ts` pero ninguna función de este plan lo usaba, y el test "toda clave se usa" exige un uso en `src/`. `agora-view.ts` exporta `upcomingCountLabel(n): string | null` (`null` con 0, si no `upcomingCount(n)`). El test del plan (`upcomingCount(1)` da "1 próximo", `(3)` da "3 próximos") está en `agora-view.test.ts` y en `agora-copy.test.ts`. La decisión de ocultar el contador con 0 es mía y conservadora (el UI-SPEC no dice qué va con 0; el cuadro "No hay encuentros próximos" ya lo cubre): el plan 16 puede ignorar la función.
3. **`upcomingStatus` con datos ya cargados.** Si la fila ya está en `'ok'`, un refresco NO la pasa a `'loading'` (no vuelve al esqueleto), y si ese refresco falla sigue en `'ok'` con las tarjetas viejas; `loadUpcoming()` igual devuelve `'error'`. Solo pasa a `'error'` cuando no había datos (`idle`, `loading` o `error` antes). Es más conservador para el UI-SPEC (error = cuadro que reemplaza la fila) y es compatible con todos los casos del plan.
4. **`olimpoStatus` extra en el store** (`'idle' | 'loading' | 'ok' | 'error'`): estado de la primera carga del Olimpo. Hace falta porque cuando la primera carga falla no hay combinación (ni clave) donde guardar el error y el panel no tendría cómo mostrar "No pudimos cargar el Olimpo." con "Reintentar". Con tablas ya cargadas queda en `'ok'`; los errores de una combinación van en `boards[clave].status`.
5. **Conteo de nuevos con orden.** `unseenSeq` (privado) hace que un conteo viejo no pise a uno más nuevo: un `loadUpcoming()` que arrancó antes de `markSeen()` no vuelve a prender el punto (sus ítems sí se aplican). Cubierto por test y mutación (h).
6. **`refreshEncuentro(id)` con un id que no está en la lista** devuelve `'ok'` sin pedir nada.
7. **Funciones del contrato que este plan NO crea** (el plan no las pide y llevan claves de texto que suma el plan que las dibuja): `olimpoGateView`, `olimpoEmptyView`, `boardAnnounceText` (utils/olimpo-view), `shouldMarkAgoraSeen` (utils/agora-view) y `utils/agora-deep-link.ts`. Quedan para los planes 15 a 19.
8. **Texto de `meNoRankAria` en el período pasado (para revisar, [BORRADOR]).** El plan fija `meNoRankAria(kind)` sin la clave del período, así que mirando la semana pasada (o el mes pasado) sin Aura el lector de pantalla dice "Todavía no tenés puesto esta semana" (o "este mes"), que es inexacto. Se dejó tal cual el contrato del plan; si el UAT lo marca, la corrección es darle a la función la clave del período y un texto para `pasada` ("No tuviste puesto esa semana") en `agora-copy.ts` y en el caso `sin_aura` de `olimpoMeView`.
9. **Rama.** HEAD está en `feat/comunidad-2-app` (la que pide el orquestador), no en `worktree-agent-*`: se comprobó que no es una rama protegida ni está desprendida antes de cada commit.
10. Los nombres de funciones y claves sin uso de la 220 (`AGORA_TAB_LABEL`, etc.) no se tocaron.

## Known Stubs

Ninguno. Nada de esto dibuja datos: son tipos, textos y funciones puras, y el store solo guarda lo que manda el servidor.

## Threat Flags

Ninguno nuevo: no hay rutas, almacenamiento persistente ni archivos nuevos fuera de `el-templo-app/src`. T-221-55 (datos de un alumno en memoria para el siguiente): `reset()` y `cleanup()` vacían todo y descartan lo que esté en vuelo (casos y mutación (f)); el plan 19 tiene que llamarlo al cerrar sesión. T-221-56 (la app muestra otro puesto): el modelo de vista no ordena ni calcula; caso "no reordena" y mutaciones (b) y (b2). T-221-57 (una respuesta vieja pisa a la nueva): cada respuesta se guarda bajo su clave y `selection` es la del último pedido; caso de respuestas desordenadas y mutación (i). T-221-58 (aceptado): nada va a disco.

## Para el orquestador

### Tipos (`el-templo-app/src/types/agora.ts`)

`UpcomingEncuentroItem`, `UpcomingEncuentrosResponse`, `PastCountKind` (`'anotados' | 'fueron'`), `PastEncuentro`, `PastEncuentrosResponse`, `UnseenCountResponse`, `OlimpoPeriodKind` (`'week' | 'month'`), `OlimpoPeriodKey` (`'esta' | 'pasada'`), `OlimpoPeriod { key, start, end }`, `OlimpoAccessReason`, `OlimpoAccess`, `OlimpoTable { key, name, blurb, rule, period }`, `OlimpoScope`, `OlimpoRow`, `OlimpoMeKind`, `OlimpoMe`, `OlimpoCut`, `OlimpoBoardData { rows, cut, me }`, `OlimpoSelection { table, scope, period }`, `OlimpoResponse { access, tables, scopes, periods, selected, board }` y `OlimpoBoardEntry { status: 'loading' | 'ok' | 'error'; data: OlimpoBoardData | null }` (extra).

### Textos (`constants/agora-copy.ts`)

- Objeto `AGORA_COPY`: `me` ("Vos"), `ruleTie`, `ruleCut`.
- `rankLabel(n)`, `moreTied(n, aura)`, `rowAria({ rank, name, aura, shared })`, `meTied(n)`, `meOtherBranch(sede)`, `meAria({ rank, aura, tiedWith })`.
- D-29 (por tipo de período): `periodTitle(kind, key)`, `periodGroupAria(kind)`, `periodPrevAria(kind)`, `periodNextAria(kind)`, `periodRuleReset(kind)`, `meNoAura(kind, key)`, `meNoRankAria(kind)`.
- `upcomingCount(n)`, `pastCountText(kind, n)`.
- No existen `cardAura`, `cardAuraAria`, `weekEsta`, `weekPasada`, `weekGroupAria`, `weekPrevAria`, `weekNextAria`, `ruleReset`, `meNoAuraEsta`, `meNoAuraPasada`, `meAriaSinPuesto` (un test lo exige). Todo lo demás del UI-SPEC lo suma el plan que lo dibuja (cada clave tiene que quedar usada en `src/`).

### Modelo de vista (`utils/olimpo-view.ts`)

```ts
type OlimpoRowTone = 'first' | 'dim' | 'normal'
interface OlimpoRowView { rankLabel; tone; separator; name; firstName; lastInitial; photoUrl; isMe; auraText; aria }
interface OlimpoMeView { kind: OlimpoMeKind; rankText: string | null; name: string; detail: string | null; auraText: string | null; branchText: string | null; aria: string }
interface OlimpoPeriodBarView { title; dates; prev: OlimpoPeriodKey | null; next: OlimpoPeriodKey | null; groupAria; prevAria; nextAria }
olimpoRowViews(board: OlimpoBoardData): OlimpoRowView[]
olimpoCutLine(board: OlimpoBoardData): string | null
olimpoMeView(me: OlimpoMe | null, kind: OlimpoPeriodKind, period: OlimpoPeriodKey): OlimpoMeView | null
olimpoTablesMode(count: number): 'none' | 'pair' | 'scroll'
rovingIndex(current: number, count: number, key: string): number | null
olimpoComboKey(sel: OlimpoSelection): string            // `${table}|${scope}|${period}`
olimpoBoardState(entry: OlimpoBoardEntry | null | undefined): 'loading' | 'error' | 'empty' | 'board'
skeletonRowCount(previousRows: number): number          // mínimo 3
ruleSentences(rule: string, kind: OlimpoPeriodKind): string[]   // 4 frases
periodBarView(kind, periods: readonly OlimpoPeriod[] | null | undefined, selected: OlimpoPeriodKey): OlimpoPeriodBarView
```

En la fila propia: `rankText` "34.º" / "—" (sin Aura) / `null` (otra sede); `auraText` `null` cuando no hay Aura que dibujar; `branchText` solo en `otra_sede`. En la fila de un alumno `auraText` ya viene con separador de miles. La foto de la fila propia no está en el modelo (la pone el componente con `profile.photoUrl`).

### `utils/agora-view.ts`

`railKicker(e: MemberEncuentro, now: Date): string`, `pastDateLine(date: string): string`, `pastCountView(item: PastEncuentro): { strong: string | null; text: string }`, `upcomingCountLabel(n: number): string | null` (extra).

### Store (`stores/useAgoraStore.ts`, Pinia con setup, id `'agora'`)

```ts
type AgoraLoadResult = 'ok' | 'error' | 'stale'      // las cargas no lanzan
type AgoraListStatus = 'idle' | 'loading' | 'ok' | 'error'
interface OlimpoMeta { access: OlimpoAccess; tables: OlimpoTable[]; scopes: OlimpoScope[] }
// estado
upcoming: UpcomingEncuentroItem[]            upcomingStatus: AgoraListStatus
past: PastEncuentro[]                        unseenCount: number
olimpoMeta: OlimpoMeta | null                olimpoStatus: AgoraListStatus   // estado de la primera carga
olimpoPeriods: Record<string, OlimpoPeriod[]>  // por clave de tabla; undefined hasta que esa tabla llega
selection: OlimpoSelection | null            boards: Record<string, OlimpoBoardEntry>  // por olimpoComboKey
// acciones
loadUpcoming(): Promise<AgoraLoadResult>     loadPast(): Promise<AgoraLoadResult>
refreshEncuentro(id: number): Promise<AgoraLoadResult>
refreshUnseenCount(): Promise<AgoraLoadResult>    markSeen(): Promise<AgoraLoadResult>
loadOlimpo(partial?: Partial<OlimpoSelection>): Promise<AgoraLoadResult>
resetOlimpo(): void    reset(): void    cleanup(): void   // cleanup = reset
```

- `loadOlimpo` completa lo que falta con la selección actual; sin selección previa manda solo lo recibido (`params` vacío si no se pasa nada) y el servidor elige el resto. Con la combinación completa ya cargada devuelve `'ok'` sin pedir. `selection` cambia antes de la respuesta cuando la combinación es completa, y la entrada pasa a `loading`. Con `access.canSee === false` queda `olimpoMeta.access.reason`, `selection` en `null` y `boards` vacío.
- Lo que el panel lee de un tablero: `olimpoBoardState(boards[olimpoComboKey(selection)])`, y para la barra `periodBarView(kind, olimpoPeriods[selection.table], selection.period)` con `kind` sacado de `olimpoMeta.tables.find(t => t.key === selection.table)?.period`.
- El plan 19 debe llamar `reset()` al cerrar sesión (T-221-55) y `resetOlimpo()` al montarse el panel (Propuesta 23). El store NO mira el consentimiento ni decide cuándo marcar visto.

## Self-Check: PASSED

- Existen los 9 archivos nuevos (`git diff --stat b343f504e HEAD`: 9 archivos, 2291 inserciones, todos en `el-templo-app/src`).
- Existen en `feat/comunidad-2-app` los commits `ff57f1c13` y `e3a166821`.
- Las diez mutaciones restauradas con `cmp`; `git status --short` sin cambios pendientes antes de este documento.
