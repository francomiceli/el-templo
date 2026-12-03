# Sketch 051 · Plan de implementación (dirección D · Los laureles, nombres del juego 1)

**Dirección elegida por Franco el 2026-12-02:** el podio de medallones de la B sobre el terracota de la A, con el podio alineado. En el sketch es la D (`index.html#dir=D`).

Solo el documento: no se tocó código. Entra en la app **1.9.10** (está en master sin build). Sin migraciones, sin dependencias nuevas, sin recursos nuevos (la foto `agora-olimpo.webp` ya está en `public/`).

Todo lo que dice "recomendada" depende de la lista del final, **Decisiones para Franco**.

## Resumen

| Parte | Qué cambia |
|---|---|
| API | Una tabla nueva (`recibida_mes`), el orden nuevo, los nombres nuevos y dos campos nuevos por tabla (`measure`, `measureName`). Nada más |
| App | El detalle del Olimpo: fondo, dos selectores, sede en una hoja, podio, tu fila pegada abajo, la pieza quieta. Se van las flechas de período y el enlace "Ver la semana pasada" |
| Aviso del lunes | No cambia nada en el servidor. La app nueva lo recibe y muestra la pieza quieta |
| Textos de Ágora | Ninguno dice "alumno" (punto 6, más abajo) |

**Orden de despliegue:** primero la API. Es compatible con la 1.9.9 de las tiendas, que va a mostrar cuatro pestañas con los nombres nuevos. Después la app.

---

## 1. API

### 1.1 `el-templo-api/src/modules/aura/olimpo-tables.ts`

- Sumar a `OlimpoTableDef` dos campos: `measure: OlimpoMeasure` (`"sumada" | "recibida"`) y `measureName: string` (la palabra del selector).
- Reordenar `OLIMPO_TABLES` y sumar la cuarta. Las claves que existen **no cambian** (`semana`, `recibida`, `mes`): van en la dirección del aviso, en el caché de la app y en la portada (`COVER_REQUEST = { table: 'mes' }`).

| Orden | `key` | `measure` | `measureName` | `name` | `period` | `filter` |
|---|---|---|---|---|---|---|
| 1 | `semana` | `sumada` | Sumada | Sumada · semana | `week` | `weekFilter` |
| 2 | `mes` | `sumada` | Sumada | Sumada · mes | `month` | `weekFilter` |
| 3 | `recibida` | `recibida` | Recibida | Recibida · semana | `week` | `receivedFilter` |
| 4 | `recibida_mes` (nueva) | `recibida` | Recibida | Recibida · mes | `month` | `receivedFilter` |

- La primera sigue siendo `semana`: es la que el servidor elige por defecto (`OLIMPO_TABLES[0]`, `olimpo-service.ts`) y no cambia.
- `name` no lleva la palabra "Aura" para entrar en los 18 caracteres que exige el test de hoy (el más largo, "Recibida · semana", mide 17). La 1.9.9 lo muestra como pestaña.
- Bajadas y reglas, todas [BORRADOR]:

| Tabla | `blurb` | `rule` |
|---|---|---|
| `semana` | Toda el Aura: clases, entrenamientos, encuentros y la que te regalan | (la de hoy) Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Los premios de una sola vez no cuentan. |
| `mes` | Toda el Aura: clases, entrenamientos, encuentros y la que te regalan | (la de hoy) Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros del mes, más la que te regalan. Los premios de una sola vez no cuentan. |
| `recibida` | Solo la que te regalaron tus profes y tus compañeros | (la de hoy) Suma el Aura que te regalaron tus profes y tus compañeros en la semana. |
| `recibida_mes` | Solo la que te regalaron tus profes y tus compañeros | Suma el Aura que te regalaron tus profes y tus compañeros en el mes. |

- `recibida_mes` comparte a propósito el filtro de `recibida`, igual que `mes` comparte el de `semana`: una sola definición de qué cuenta. Actualizar el comentario de cabecera (D-29) para decirlo.

### 1.2 `olimpo-schemas.ts` y `olimpo-service.ts`

- `olimpo-schemas.ts`: en el `strictObject` de `tables.items`, sumar `measure: { type: "string", enum: ["sumada", "recibida"] }` y `measureName: { type: "string" }`. El `enum` de `tabla` en la query sale de `OLIMPO_TABLE_KEYS`: toma `recibida_mes` solo.
- `olimpo-service.ts`: en el tipo `OlimpoResponse.tables` y en el `map` del final, copiar los dos campos. Nada más: la suma (`weeklyAuraTotals`), la ventana del mes (`olimpoPeriodWindow`) y los puestos (`rankOlimpo`) ya sirven para cualquier tabla.
- `olimpo-period.ts`, `olimpo-push.ts`, `olimpo-routes.ts`: **sin cambios**.

### 1.3 Tests de la API

Se actualizan (hoy fijan tres tablas en el orden viejo):

| Archivo | Qué |
|---|---|
| `test/unit/olimpo-tables.test.ts:36-42` | "tiene exactamente tres tablas…" pasa a cuatro: `["semana", "mes", "recibida", "recibida_mes"]` |
| `test/unit/olimpo-tables.test.ts:44-50` | Los pares clave y período: `semana week`, `mes month`, `recibida week`, `recibida_mes month` |
| `test/unit/olimpo-tables.test.ts:53-72` | El desarmado `[semana, recibida, mes]` cambia de orden; los nombres, bajadas y reglas literales pasan a los nuevos |
| `test/unit/olimpo-tables.test.ts:86-89` | `OLIMPO_TABLE_KEYS` con las cuatro |
| `test/aura/olimpo-route.test.ts:1154-1158` | La lista `[key, period]` de la respuesta, con las cuatro |

Se suman:

1. **Unitario (`olimpo-tables.test.ts`):** cada tabla tiene `measure` y `measureName`; las cuatro forman la grilla completa (2 medidas × 2 períodos, sin repetir); `recibida_mes` usa el mismo filtro que `recibida` (mismo SQL) y su regla no dice "semana" ni "lunes"; ningún texto contiene "alumn" (ver punto 6).
2. **Suma (`test/aura/olimpo-totals.test.ts`):** con `recibida_mes`: un regalo de este mes cuenta; uno del mes pasado no; regalo más anulación en el mes dan cero y la persona no figura; el punto de quien regala (`aura_gift_giver`) no cuenta; una asistencia no cuenta. Y el `EXPLAIN` que ya existe para `mes` (línea 828), repetido para `recibida_mes`.
3. **Ruta (`test/aura/olimpo-route.test.ts`):** `tabla=recibida_mes` responde 200 con `periods` de mes (día 1 y último día) y `selected.table === "recibida_mes"`; `tabla=recibida_mes&periodo=pasada` trae el mes anterior; la respuesta trae `measure` y `measureName` en cada tabla; quien no puede ver el Olimpo sigue sin recibir nada con esa tabla.
4. **Compatibilidad con la 1.9.9:** un test que afirme, con nombre propio, que `periodo=pasada` sigue respondiendo en las cuatro tablas y que `OLIMPO_NOTICE_ROUTE` sigue siendo exactamente `/agora?semana=pasada&sedes=todas`. Si alguien lo cambia, que el test diga por qué no se puede.

No hay ruta nueva ni tabla nueva en la base: no se disparan los controles de tenancy.

---

## 2. `periodo=pasada` y el aviso del lunes

| Pieza | Hoy | Después |
|---|---|---|
| API `periodo=pasada` | La usan las flechas | **Queda igual.** La usa la 1.9.9 (flechas) y la app nueva (pieza quieta) |
| Dirección del aviso | `/agora?semana=pasada&sedes=todas` | **Queda igual.** La 1.9.9 la valida con una expresión exacta |
| Texto del aviso | "Terminaste la semana en el puesto 3 entre todas las sedes, con 29 de Aura. Mirá cómo quedó." | Queda igual. La pieza quieta dice lo mismo: "Terminaste 3.º entre todas las sedes, con 29 ✦" |
| App 1.9.9 al tocar el aviso | Abre la tabla semanal, la semana pasada, todas las sedes | Igual |
| App 1.9.10 al tocar el aviso | — | Abre Sumada · Semana, todas las sedes, **esta** semana, con la pieza quieta primero |

En la app:

- `src/utils/agora-deep-link.ts`: **sin cambios** (sigue devolviendo `{ table: 'semana', period, scope: 'todas' }`).
- `AgoraOlimpoPage.vue`: con aviso, `initial = { table, scope, period: 'esta' }` y una bandera `closedFirst = deepLink.period === 'pasada'` que se le pasa al panel. Lo mismo en el `watch` de `route.query` (el aviso tocado estando ya en la pantalla). El foco va al título de la pieza quieta (`tabindex="-1"`, sin desplazar), que reemplaza al foco en el título "Olimpo".
- El panel pide la lista cerrada (`periodo=pasada`, misma tabla y sede) en dos casos: llegó con `closedFirst`, o la lista de ahora vino vacía. Es un pedido aparte que **no cambia la selección**.

**Regla de la pieza quieta (una sola):** se muestra, arriba de todo, si la lista cerrada tiene al menos una persona y además (a) se llegó por el aviso o (b) la lista de ahora está vacía. En cualquier otro caso no existe. Vale igual para las tablas del mes ("Así terminó noviembre").

---

## 3. App

### 3.1 Archivos

| Archivo | Cambio |
|---|---|
| `src/types/agora.ts` | `OlimpoTable` suma `measure?: 'sumada' \| 'recibida'` y `measureName?: string` (opcionales: si el servidor no los manda, se usan las pestañas de hoy) |
| `src/utils/olimpo-view.ts` | Funciones nuevas (abajo). Se va `periodBarView` |
| `src/constants/agora-copy.ts` | Textos nuevos y bajas (abajo) |
| `src/stores/useAgoraStore.ts` | `loadClosedBoard()`: pide `periodo=pasada` de la tabla y la sede elegidas y guarda el resultado en `boards` sin tocar `selection` ni `olimpoRequestSeq`. Sale de separar de `loadOlimpo` la parte que pide (hoy `loadOlimpo` siempre marca la selección) |
| `modules/agora/pages/AgoraOlimpoPage.vue` | Fondo propio (hoy es transparente), `closedFirst`, foco |
| `modules/agora/components/AgoraDetailHeader.vue` | Prop `tone: 'light' \| 'terra'` (texto blanco sobre terracota) y un lugar a la derecha para el botón de sede. La pantalla de encuentros lo sigue usando en claro |
| `components/OlimpoPanel.vue` | Sin el `h2` visible (queda uno solo para el lector de pantalla, que nombra la sección). Arma: selectores, texto del tiempo, bajada, pieza quieta, podio, lista, tu fila |
| `components/OlimpoAxes.vue` (nuevo) | Los dos selectores. Dos `radiogroup` con teclado (`rovingIndex`, el que ya existe) |
| `components/OlimpoTables.vue` | Queda como respaldo: se usa solo si las tablas no forman la grilla completa |
| `components/OlimpoScopes.vue` | Pasa de fila de pills a un botón ("Mario Bravo ▾") que abre `OlimpoScopeSheet.vue` (nuevo): hoja clara con la lista como `radiogroup`. Con una sola sede no existe, como hoy |
| `components/OlimpoPodium.vue` (nuevo) | Los medallones, con el laurel del 1.º como SVG dentro del componente (sin archivo nuevo). Presentacional: recibe lo que arma `olimpoPodium` |
| `components/OlimpoBoard.vue` | La lista arranca donde termina el podio; tu fila pegada abajo con la distancia al puesto de arriba; se va el enlace `see-last-week` |
| `components/OlimpoClosed.vue` (nuevo) | La pieza quieta. Sin botones ni enlaces |
| `components/OlimpoRuleTip.vue` | Suma el renglón del tiempo arriba de la bajada. La "i" y el globo no cambian |
| `components/OlimpoGate.vue` | Colores sobre terracota y el podio vacío de fondo (`aria-hidden`) |
| `components/OlimpoPeriodBar.vue` | **Se borra**, con sus tests |

### 3.2 Funciones nuevas en `olimpo-view.ts` (puras, con tests)

- `olimpoAxes(tables)`: devuelve las medidas, los períodos y cómo encontrar la tabla de cada cruce, o `null` si no hay grilla completa (falta `measure`, hay un cruce repetido o falta uno). Con `null` se usan las pestañas.
- `olimpoPodium(board)`: la regla del podio. Tres lugares; se recorre cada puesto en el orden del servidor; si entra entero, uno por uno; si no, grupo y fin. Devuelve `{ seats, group, emptySeats, listRows }`. Para saber si el corte (`cut`) es de un puesto usa lo mismo que la portada: `board.cut.aura === row.aura`. No ordena ni calcula puestos.
- `olimpoWhenView(kind, periods, isEmpty)`: "Esta semana" + "cierra el domingo", o el nombre del mes + "cierra el 31". El 31 se lee de `periods[esta].end`; no se calcula ninguna fecha.
- `olimpoClosedView(kind, periods, scopeName, board, fromNotice)`: título, fechas, los tres primeros y tu resultado.
- `showClosedPiece({ closedFirst, currentRows, closedRows })`: la regla de la sección 2.
- `olimpoMeView` suma `gapText` ("A 1 de Aura del puesto de arriba") cuando el servidor manda `me.above`. La API ya lo manda.

### 3.3 Textos exactos (todos [BORRADOR] hasta que Franco los confirme)

Nuevos en `agora-copy.ts`:

| Clave | Texto |
|---|---|
| `periodShort('week')` / `('month')` | Semana / Mes |
| `axesWhatAria` / `axesWhenAria` | Qué Aura / Cuándo |
| `whenNow('week')` | Esta semana |
| `whenNow('month', mes)` | Diciembre (el mes que manda el servidor) |
| `whenCloses('week')` | cierra el domingo |
| `whenCloses('month', día)` | cierra el 31 |
| `whenJustStarted` | recién empieza |
| `podiumFree` | Libre |
| `podiumGroup(nombre, n)` | Lucía y 13 más |
| `podiumAllShare(n, puesto)` | 35 comparten el 1.º |
| `podiumRoom('sumada')` | **Hay lugar en el podio.** Tu próxima clase te sube. |
| `podiumRoom('recibida')` | **Hay lugar en el podio.** Regalá Aura: quien la recibe sube acá. |
| `meFirst` | **Vas primero.** (sigue con el "Le llevás 3 de Aura a quien te sigue." que ya existe, `coverLeadParts`) |
| `meGap(n)` | A 1 de Aura del puesto de arriba |
| `emptyBody(sede)` | Tu próxima clase te deja **1.º en Mario Bravo**. (ya existe como `coverEmptyParts`: se reusa) |
| `closedTitle('week')` | Así terminó la semana pasada |
| `closedTitle('month', mes)` | Así terminó noviembre |
| `closedDates(fechas, sede)` | 23 al 29 de noviembre · Mario Bravo |
| `closedMe(puesto, aura)` | Terminaste **12.º** con 14 ✦ |
| `closedMeNotice(puesto, aura)` | **Terminaste 3.º** entre todas las sedes, con 29 ✦ |
| `closedMeNone('week')` / `('month')` | No sumaste Aura esa semana. / No sumaste Aura ese mes. |
| `nowLabel('week')` / `('month')` | Esta semana / Este mes (el rótulo sobre la tabla cuando arriba va la pieza quieta) |
| `scopeButtonAria(sede)` | Sede: Mario Bravo. Cambiar |
| `scopeSheetTitle` | Sede |
| `scopeMine` | tu sede |
| `podiumAria` | Los tres primeros |

Cambia: `meNoAura('week', 'esta')` pasa a "sin Aura esta semana, todavía" (y "este mes, todavía"), porque ya no hay un título que diga de qué período se habla.

Se van (un test exige que toda clave tenga un uso): `periodGroupAria`, `periodPrevAria`, `periodNextAria`, `seeLastPeriod`, `emptyLastPeriod` y la variante `'pasada'` de `periodTitle` y `periodAnnounce`. `olimpoTitle` **queda**: lo usa la portada (`AgoraPage.vue:66`) y el `h2` oculto del panel.

Los nombres, las bajadas y las reglas de las tablas no están en la app: llegan de la API (sección 1.1).

### 3.4 Estilos (con lo que ya existe en `_premium-card.scss`)

Tokens nuevos, tres, en `_premium-card.scss`, junto a los del tono terracota:

```scss
// Sketch 051: el terracota como página (detalle del Olimpo). Texto encima: $pd-terra-text 5,7:1 o más.
$pd-terra-page-a: #78412a;
$pd-terra-page-b: #6d3a21;
$pd-terra-page-c: #54301c;
```

| Pieza | Con qué |
|---|---|
| Fondo de la página | `linear-gradient(180deg, $pd-terra-page-a 0, $pd-terra-page-b 420px, $pd-terra-page-c 100%)` |
| Foto y velo | La misma receta que `.agora-cover__photo` y `__veil` de `AgoraCoverOlimpo.vue` (misma foto, mismo `filter`, misma posición), en un bloque de 430 px de alto arriba, recortado. El velo es un poco más cerrado que el de la tarjeta (0,93 → 0,89 → 0,96): con el de la tarjeta la bajada daba 4,55:1 a 412 |
| Texto | `$pd-terra-text-strong` (nombres, números de puesto) y `$pd-terra-text` (bajada, secundarios) |
| Renglón del tiempo | Los valores de `.agora-cover__lbl` (Montserrat 800, 11 px, 0,1em, mayúsculas) con `$pd-terra-text` |
| Selectores | Pista `rgba(60, 28, 12, 0.38)`; opción encendida `$pd-terra-btn-bg` con texto `$pd-btn-b`; 38 px de alto dentro de una pista de 44 |
| Botón de sede | `pd-hit-44`; pastilla de 32 px con borde `rgba(246, 220, 192, 0.45)` |
| Podio: la alineación | Ver "El podio" abajo. Es la corrección que pidió Franco |
| Penumbra detrás del podio | `radial-gradient(ellipse 64% 72% at 50% 62%, rgba(48, 22, 9, 0.52) 0, rgba(48, 22, 9, 0.44) 60%, transparent 100%)`, de borde a borde de la pantalla, detrás de los medallones. No es adorno: sin ella el dorado del Aura da 3,3:1 sobre la foto, y con ella 5,6:1 |
| Línea luminosa bajo el podio | 1,5 px: `linear-gradient(90deg, transparent, #e9bf9b, #fff2de, #e9bf9b, transparent)` (la misma de la pieza quieta) |
| Laurel del 1.º | SVG de 124 × 104, dos ramas de 8 hojas, relleno `#f6dcc0`, `aria-hidden`. Solo cuando el 1.º es de una o dos personas |
| Cara del 1.º | Filete de 3 px `#5e3620` alrededor, para separarla del laurel (los dos son marfil). Si sos vos, el doble aro blanco de siempre |
| Rótulo de puesto | Pastilla de 20 px de alto, Cinzel 700 de 11 px: fondo `#4a2414`, borde `rgba(246, 220, 192, 0.6)`, texto blanco. La del 1.º: 22 px, fondo `$pd-terra-btn-bg`, texto `$pd-btn-b`, borde blanco |
| Nombre y Aura del podio | Nombre: Geologica 600 de 13 px (16 el 1.º), `$pd-terra-text-strong`. Aura: Montserrat 800 de 18 px (28 el 1.º, 24 si son tres en el 1.º), `$pd-gold-bright` |
| Aura (podio, lista, pieza quieta) | `$pd-gold-bright`. Es el único dorado de la pantalla |
| Caras | `MemberAvatar` con `tone="ivory"`: 64 el 1.º (56 cuando son tres en el 1.º), 52 el 2.º y el 3.º, 40 las del grupo y las de la lista, 32 las de la pieza quieta. Son tamaños que el componente ya tiene |
| Lista | Fondo `rgba(48, 22, 9, 0.42)`, borde `rgba(246, 220, 192, 0.2)`, radio 16 |
| Tu fila en la lista | `rgba(246, 236, 221, 0.12)` y filete `$pd-terra-btn-bg` |
| Tu fila pegada abajo | Ficha `$pd-terra-btn-bg`; texto `$pd-ink` y `$pd-ink-2`; puesto `$pd-kicker-ink`; Aura `$pd-aura-deep` con chispa `$pd-aura-spark` |
| Pieza quieta | Fondo `rgba(40, 18, 7, 0.5)`; abajo, `pd-line` + `pd-line-terracota`; título con los valores de `pd-kicker-light` en `#f6dcc0` |
| Cartel | El mismo fondo que la pieza quieta; botón como `.agora-cover__cta` |
| Hoja de sedes | `pd-sheet-light`, `pd-sheet-grabber`, `pd-sheet-drag-handle` y `useSheetSwipeDismiss` |
| Foco visible | `outline: 2px solid $pd-terra-text-strong` (sobre terracota el de hoy, `$pd-terra-ink`, no se ve) |
| Movimiento | Un `@keyframes` como `agora-cover-rise`, solo dentro de `@media (prefers-reduced-motion: no-preference)` |
| 360 | `@media (max-width: 389px)`: 14 px de margen y el medallón del 1.º de 108 × 92 en vez de 116 × 96 |

**El podio (la corrección de Franco: "a veces el 2 parece más arriba que el 1").** La regla es una sola y hay que respetarla tal cual:

- El podio es una fila (`display: flex`) con `align-items: flex-end`: todos los lugares **apoyan abajo**. Nada cuelga desde arriba y ningún lugar lleva un escalón propio (`padding-top` o `margin-top` distinto por puesto).
- Cada lugar tiene tres pisos de alto fijo, iguales en todos: el medallón con su rótulo, el nombre (un renglón de 20 px) y el Aura (un renglón de 32 px). Así los rótulos, los nombres y los números quedan cada uno en su renglón, a lo ancho de los tres lugares.
- Lo único que cambia de alto es el medallón: el del 1.º es más grande (116 × 96 con laurel, cara de 64) y por eso sobresale **hacia arriba**. El 2.º y el 3.º son iguales (cara de 52) y van a la **misma altura**.
- Los números de Aura comparten la línea de base aunque sean de distinto tamaño: el chico lleva 7 px de relleno arriba y 25 px de interlínea, y el grande 32 px de interlínea.
- El lugar libre lleva los mismos tres pisos (el del Aura, vacío) para no desalinearse.
- Orden en pantalla con tres lugares: 2.º, 1.º, 3.º. Con uno o dos, en el orden en que llegan.
- Los valores exactos están en el CSS del sketch, bloque `.podB` y bloque `.ol[data-dir="D"]` de `index.html`.

**Tu fila pegada abajo.** Es lo otro delicado. En el sketch es `position: sticky; bottom: 0` porque el teléfono dibujado tiene su propio desplazamiento. En la app desplaza la ventana y la barra de abajo es fija, así que va con `q-page-sticky position="bottom" expand` (lo resuelve Quasar con las medidas del layout que ya toma) y un margen abajo en la lista para que la ficha no tape la última fila. Nada de medir con código propio: en iPhone eso puede colgar la app. **Hay que verla en un iPhone antes del build.** Si falla, tu fila vuelve al final de la lista, como hoy, y el resto del diseño no cambia.

Sin azul. El estado de error de la lista hoy usa `$info` para el ícono: sobre terracota pasa a `$pd-terra-text`.

### 3.5 Tests de la app

Se actualizan o se borran:

| Archivo | Qué |
|---|---|
| `components/__tests__/olimpo-controls-source.test.ts:37, 73, 107-152` | Sale todo lo de `OlimpoPeriodBar` (al borrar el archivo, el test entero se cae al importar) |
| `components/__tests__/olimpo-panel-source.test.ts:128-132, 248, 295` | Sale `see-last-week` y `<OlimpoPeriodBar`. El test del título (`:200`) pasa a "el `h2` existe solo para el lector de pantalla" |
| `components/__tests__/olimpo-panel-source.test.ts:306` | Se mantiene: el panel no escribe `'semana'`, `'recibida'`, `'mes'`, `'week'` ni `'month'` |
| `utils/__tests__/olimpo-view.test.ts:353-430` | Salen los de `periodBarView` |
| `utils/__tests__/olimpo-view.test.ts:465-490` | `olimpoEmptyView` ya no tiene enlace |
| `constants/__tests__/agora-copy.test.ts:113-130, 167-173` | Salen los textos que se van |
| `components/__tests__/agora-portada-source.test.ts:382-395` | El aviso pide `period: 'esta'` y prende `closedFirst` |

Se suman:

1. **`olimpoPodium`** (el que más importa), con las formas del sketch: normal (1, 2, 3); empate en el 1.º (1, 1, 3); (1, 2, 2); tres en el 1.º; cuatro en el 1.º (grupo en el 1.º); 1, 2 y ocho en el 3.º con corte (grupo de 14, la lista arranca en el 3.º); 1 y cuatro en el 2.º (grupo en el 2.º); todos empatan con corte ("35"); una persona; dos personas; vacía; el que mira en un lugar; el que mira dentro del grupo; un corte cuyo Aura no es el del último puesto (no se suma).
2. **`olimpoAxes`**: grilla completa; falta `measure`; cruce repetido; cruce faltante; el orden sale del servidor.
3. **`olimpoWhenView`** y **`olimpoClosedView`**: semana y mes; sin fechas todavía; con y sin aviso; sin Aura ese período.
4. **`showClosedPiece`**: las cuatro combinaciones más "la cerrada vino vacía".
5. **Store (`agora-store.test.ts`)**: `loadClosedBoard` no cambia `selection`; no pide dos veces; un error de la cerrada no pone en error la lista de ahora; al cambiar de tabla la pieza de la tabla anterior no se muestra.
6. **Fuente de los componentes** (al estilo de los que hay): `OlimpoClosed` no tiene `button`, `a` ni `@click`; `OlimpoPodium` no ordena ni compara Aura, alinea con `align-items: flex-end` y no pone `padding-top` ni `margin-top` por puesto (la corrección de Franco, fijada por test); `OlimpoAxes` no escribe ningún nombre de tabla; el podio del cartel va con `aria-hidden`; el dorado aparece solo en el Aura; no hay azul; la animación está dentro de `prefers-reduced-motion: no-preference`.
7. **Barrido de textos**: ningún texto de `agora-copy.ts` contiene "alumn" (punto 6).

CI no revisa los tipos de la app: correr `vue-tsc` a mano.

---

## 4. Punto 6: ningún texto de Ágora dice "alumno"

Barrido hecho con `grep -in "alumn"` sobre las constantes de la app, los módulos de Ágora y de encuentros, y en la API sobre encuentros, Olimpo, regalos y avisos. Los avisos (`notifications/types.ts`, `encuentros/notices.ts`, `encuentros/push.ts`, `olimpo-push.ts`, `gift-push.ts`) y las tablas del Olimpo **ya están limpios**. No hay ninguno escrito en un `<template>` ni en un `aria-label`.

### Reemplazos exactos

| # | Dónde | Hoy | Reemplazo | Tests que lo fijan |
|---|---|---|---|---|
| 1 | `el-templo-app/src/constants/agora-copy.ts:174` `sinPlanTitle` | El Olimpo es para alumnos con plan vigente | Para ver el Olimpo necesitás un plan vigente | Ninguno hoy. Sumar el literal en `constants/__tests__/agora-copy.test.ts` (junto a `:182-190`) |
| 2 | `agora-copy.ts:283` `coverGroupName(n)` | 21 alumnos | 21 comparten (ver decisión 9; la otra opción es "21 más") | `utils/__tests__/agora-cover.test.ts:180-183` (el título del test y `name: '21 alumnos'`) y `:191` (`'8 alumnos'`) |
| 3 | `el-templo-app/src/constants/encuentros-copy.ts:34` `notAllowedNote` | Este encuentro es solo para alumnos activos. | Este encuentro es solo con plan activo. | `utils/__tests__/encuentro-view.test.ts:1063-1065` |
| 4 | `encuentros-copy.ts:48` `noPlanNoticeNoCount` | La lista con nombres la ven los alumnos con plan vigente. | Para ver los nombres necesitás un plan vigente. | `utils/__tests__/attendees-view.test.ts:182` |
| 5 | `encuentros-copy.ts:57` `whoActive` | Solo alumnos activos | Solo con plan activo | `utils/__tests__/encuentro-view.test.ts:865` |
| 6 | `encuentros-copy.ts:208` `noPlanNotice(n)` | Van 12. La lista con nombres la ven los alumnos con plan vigente. | Van 12. Para ver los nombres necesitás un plan vigente. | `encuentro-view.test.ts:913-915` y `attendees-view.test.ts:196` |
| 7 | `el-templo-api/src/modules/encuentros/errors.ts:41` `ENCUENTRO_NO_HABILITADO` | Este encuentro es solo para alumnos activos. | Este encuentro es solo con plan activo. | Ninguno fija el mensaje (`test/encuentros/signup.test.ts:512-513` mira solo el código). Sumar ahí `expect(denied.json().message).toBe(...)` |
| 8 | `el-templo-app/src/components/AttendeesSheet.vue:362` (texto suelto, no está en las constantes) | Hay 12 anotados. La lista con nombres la ven los alumnos con plan vigente. | Hay 12 anotados. Para ver los nombres necesitás un plan vigente. | Ninguno. Ver decisión 10 |

Sobre el 7: la app **no muestra** ese mensaje. Decide el texto por el código del error (`errorMessageForCode` → `notAllowedNote`, que es el 3). Se cambia igual para que no quede distinto.

Sobre el 8: es la misma hoja de anotados, pero esa rama es la de una **clase** (se ve en Reservas, no en Ágora). La de un encuentro usa las constantes 4 y 6.

### Lo que encontré y recomiendo no tocar

- **El texto del consentimiento de la comunidad** (`community-consent-copy.ts:28` y su copia en la API, `scheduling/community-consent-text.ts:23`): "…los demás alumnos ven tu…". Su rótulo es "Ágora", pero es un texto legal con versión y huella fija. Los dos tests lo dicen: "si cambia una palabra, hay que pasar a v2… nunca actualizar este valor". Cambiarlo es hacer una versión 2 y volver a preguntarle a todos. Ver decisión 11.
- `scheduling/community-service.ts:567` ("Solo los alumnos responden este aviso."): lo recibe solo alguien del equipo. No es una pantalla de Ágora.
- Comentarios, nombres internos, mensajes de registro y el valor `'alumno'` de `giverKind` (lo compara la app con lo que manda la API): no se tocan.
- El admin: no se toca.

### Para que no vuelva

- App: en `agora-copy.test.ts` y en el test de textos de encuentros, un barrido como los que ya hay para "ocult" y "evento": ningún valor ni salida de función de `AGORA_COPY`, `AGORA_COVER_COPY`, `OLIMPO_GATE_COPY` y `ENCUENTROS_COPY` contiene `/alumn/i`.
- API: un unitario que recorra los mensajes de `encuentros/errors.ts` y los textos de `OLIMPO_TABLES` con la misma expresión.

---

## 5. Decisiones para Franco

Cada una con mi recomendada primero. Mientras no haya respuesta, el plan sigue con la recomendada.

1. **Dirección.** ✅ Decidida por Franco el 2026-12-02: **D · Los laureles** (el podio de la B sobre el terracota de la A, con el podio alineado). Ya no es una pregunta.
2. **Nombres.** Juego 1, Sumada / Recibida × Semana / Mes (recomendado: es el único que se entiende sin explicación). Juego 2, Constancia / Respeto. Juego 3, Cumbre / Elegidos.
3. **Sedes.** Un botón que abre una hoja (recomendada: una fila menos, sirve con dos sedes o con muchas; cuesta un toque más para cambiar). O dejar las pills como hoy, debajo de los selectores (2 controles más, o uno por sede).
4. **Cuándo aparece la pieza quieta.** Solo con la tabla vacía o al llegar por el aviso (recomendada: una regla sola). O también cuando hay 1 o 2 personas. O siempre, al pie.
5. **En qué tabla abre al venir de la portada.** Sumada · Mes (recomendada: es lo que muestra la tarjeta que se acaba de tocar, "Tu Aura de diciembre", y no hace falta otro pedido). O siempre Sumada · Semana, que es la primera del orden.
6. **Tu fila pegada abajo.** Sí (recomendada), con la condición de verla antes en un iPhone. O al final de la lista, como hoy.
7. **Recibida con lugares libres.** Solo la frase que invita a regalar (recomendada: no suma un control ni una pantalla más antes del build). O un botón "Regalar Aura" que abra la hoja de regalar (`GiveAuraSheet`, hoy vive en Mi Templo).
8. **Los del grupo, ¿también en la lista?** Sí (recomendada: el podio muestra "Lucía y 13 más" y la lista los nombra). O solo en el grupo, y la lista sigue desde el puesto siguiente.
9. **El empate de la portada, hoy "21 alumnos".** "21 comparten" (recomendada: se entiende aunque arriba no haya nadie nombrado, entra en un renglón y es la misma palabra del detalle). O "21 más", la forma que nombraste: queda rara cuando el grupo es todo el puesto ("3.º · 21 más": ¿más que quién?).
10. **El texto suelto de la hoja de anotados de una clase** (`AttendeesSheet.vue:362`, se ve en Reservas). Cambiarlo también (recomendada: es la misma hoja y la misma frase). O dejarlo, porque no es Ágora.
11. **El texto del consentimiento.** No tocarlo (recomendada: es un texto legal con versión; cambiar "alumnos" obliga a una versión 2 y a volver a preguntar). O hacer la versión 2 como trabajo aparte.
12. **La bajada.** Texto liso, como llega de la API (recomendada). En el sketch el arranque va en negrita ("**Toda el Aura**: …"); para eso hay que mandar la bajada partida en dos campos.
13. **Correr la consulta de solo lectura en producción antes de programar.** Sí (recomendada: es una sola consulta). Si muestra que la recibida de la semana casi nunca llega a tres personas, conviene que el selector abra Recibida en "Mes" y revisar la decisión 4.
14. **Unificar la regla del podio con la de la portada.** Después (recomendada: la portada está en producción y hace algo parecido con otra regla; juntarlas ahora es tocar lo que anda). O ahora.
15. **Versión.** Entra en la 1.9.10, sin subir el número (recomendada: todavía no hay build). O 1.9.11.

---

## 6. Qué no se toca

- La portada de Ágora (salvo el texto de la decisión 9), los encuentros y Mi Templo.
- La suma del Aura, los puestos, los empates y la privacidad: todo eso sigue en el servidor.
- El aviso del lunes: ni el texto, ni la hora, ni la dirección.
- La base de datos.
