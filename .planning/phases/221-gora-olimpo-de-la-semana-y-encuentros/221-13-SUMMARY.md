---
phase: 221-gora-olimpo-de-la-semana-y-encuentros
plan: 13
subsystem: admin
tags: [encuentros, country, wizard, copy, pure-functions]
requires: ["221-12"]
provides:
  - "WizardForm sin scopeBranchIds y con country: 'AR' | 'ES' | null"
  - "branchCountries, needsCountryQuestion, encuentroCountryOf, countryLabel, withCountryReset (utils/encuentro-wizard.ts)"
  - "paso 'Para quiénes' sin selector de sedes, con la pregunta '¿En qué país?' solo cuando hace falta"
key-files:
  modified:
    - el-templo-admin/src/types/encuentros.ts
    - el-templo-admin/src/constants/encuentros-copy.ts
    - el-templo-admin/src/utils/encuentro-wizard.ts
    - el-templo-admin/src/utils/__tests__/encuentro-wizard.test.ts
    - el-templo-admin/src/components/comunidad/wizard/WizardStepQuienes.vue
    - el-templo-admin/src/components/comunidad/wizard/WizardStepAvisos.vue
    - el-templo-admin/src/components/comunidad/EncuentroWizard.vue
    - el-templo-admin/src/config/templo-config.ts
requirements: [COM-07]
metrics:
  completed: 2026-12-01
---

# Phase 221 Plan 13: Panel de gerencia sin sedes convocadas y con el país Summary

El alta de encuentros del panel ya no tiene selector de sedes ni manda `scopeBranchIds`. El paso "Para quiénes" muestra solo "Quién puede anotarse" y, con "En otro lugar" cuando quien crea ve sedes de más de un país, la pregunta "¿En qué país?" (Argentina o España). Los textos del paso, del interruptor de avisos, de los avisos que salen solos y de la frase resumen hablan de "todas las sedes de {país}" y "a quienes no se anotaron".

## Qué se hizo

- Comprobado al empezar: la API acepta `country` en el alta y lo devuelve en el detalle (`el-templo-api/src/modules/encuentros/schemas.ts`: `country?: "AR" | "ES"` en el alta L50, `country: string` en el detalle L117, enum `["AR","ES"]` L437). HEAD de partida `8bff773bc`, árbol limpio.
- `types/encuentros.ts`: el cuerpo del alta pierde `scopeBranchIds` y suma `country?: 'AR' | 'ES'`; los campos editables pierden `scopeBranchIds`; el detalle deja `scopeBranchIds?: number[]` opcional (la API lo sigue mandando) y suma `country: string`.
- `constants/encuentros-copy.ts`: ver la lista de textos de abajo. Se borran `scopeOnlyAdd`, `summary.missingSedes` y `errors.scope`.
- `utils/encuentro-wizard.ts`:
  - `WizardForm` pierde `scopeBranchIds` y suma `country: EncuentroCountry | null` (`emptyWizardForm` en `null`; `formFromDetail` lo toma del detalle, y un código que no es AR ni ES queda en `null`).
  - `WizardContext.branches` acepta `country?` e `isVirtual?`.
  - Funciones puras nuevas: `branchCountries(branches)` (AR y ES sin repetir, en ese orden, sede sin país = AR, ignora virtuales y códigos desconocidos), `needsCountryQuestion(form, branches)` (solo "otro lugar", modo "asisto" y sedes de más de un país), `encuentroCountryOf(form, ctx)` (sede elegida → su país; reservable → país de la sede del horario; "otro lugar" → el elegido, o el único país de las sedes; si no, `null`), `countryLabel(code)` y `withCountryReset(form, patch)` (agregada, ver desviación 3).
  - `stepErrors` caso 5: el error del país solo cuando hace falta la pregunta y `country` es `null`, y nunca en edición.
  - `toCreateBody(form, ctx)`: sin `scopeBranchIds`; `country` solo con "otro lugar" (T-221-52). `toUpdateBody`: nunca manda `scopeBranchIds` ni `country`.
  - `autoNotices(form, countryName)` y la frase resumen (`countrySummary`) usan el país; se borraron `scopeSummary` y `sameSet`. `joinSpanish` sigue en uso (lista de fechas).
- `WizardStepQuienes.vue`: se borró el `NovedadSedesSelector` (import, plantilla, `removalBlocked`, `sameIds`, `onScopeChange`), el `<hr>` que lo separaba y la prop `initialScope`. Queda la ayuda del paso (`COPY.audience.help(país)`), la pregunta del país (`v-if="askCountry"`, un `q-btn-toggle` Argentina/España con el mismo aspecto que "Quién puede anotarse", deshabilitado en edición con "No se puede cambiar después de publicar.") y "Quién puede anotarse". Recibe `branches` y `schedules` para resolver el país. Solo emite parches.
- `EncuentroWizard.vue`: se sacaron `initialScope` y el cálculo de nombres de sedes del resumen del riel (ahora muestra el país); `applyPatch` pasa por `withCountryReset`; el alta usa `toCreateBody(form, ctx)`; calcula `countryName` y se lo pasa al paso de avisos y al de "Para quiénes".
- `WizardStepAvisos.vue` (no estaba en la lista del plan, ver desviación 2): recibe `countryName` para el texto del interruptor y de los avisos que salen solos.
- `config/templo-config.ts`: solo el comentario del rol.

## Textos [BORRADOR] (cambiados o nuevos)

| Clave | Texto |
| --- | --- |
| `wizard.steps[4].question` | "¿Para quiénes es?" (antes "¿A quiénes convocás?") |
| `audience.help(país)` | "Lo ven los alumnos de todas las sedes de {país}." / sin país: "Lo ven los alumnos de todas las sedes del país del encuentro." |
| `audience.countryQuestion` | "¿En qué país?" |
| `countries` | AR "Argentina", ES "España" |
| `publish.notifyOnPublishHelp(país)` | "Notificación a los alumnos de todas las sedes de {país}." / sin país: "…del país del encuentro." |
| `autoNotices.onPublish(país)` | "Al publicar, a los alumnos de todas las sedes de {país}" / sin país: "…del país del encuentro" |
| `autoNotices.lastCall` | "Último llamado unos días antes, a quienes no se anotaron" |
| `summary.missingCountry` | "falta el país" |
| `errors.country` | "Elegí el país." |

Borrados: `audience.scopeOnlyAdd` ("Las sedes convocadas solo se pueden sumar."), `summary.missingSedes`, `errors.scope` ("Elegí al menos una sede.").

## Commits

- `ef356ec8c` feat(221-13): el panel crea encuentros sin sedes convocadas y pregunta el país cuando hace falta (8 archivos, todos en `el-templo-admin/src/`)
- el commit de este SUMMARY: `docs(221-13): resumen del plan`

## Resultado exacto de cada comando

| Comando | Resultado |
| --- | --- |
| Tests del admin con el vitest de la app y una config temporal en el scratchpad (`vitest.admin-check.config.mjs`, objeto plano sin imports, `root` y `resolve.alias.src` al admin, `include` solo `encuentro-wizard.test.ts`), `cd el-templo-app && timeout 300 pnpm exec vitest run --config <scratchpad>/vitest.admin-check.config.mjs` | 1.ª corrida 75 de 76 (una aserción de mi test estaba mal: `not.toContain('Mario Bravo.')` chocaba con "en Mario Bravo."; corregida a `'activos de Mario Bravo'`). Después **76 de 76**, 0,26 a 0,55 s. Levantó a la primera, sin instalar nada |
| `vue-tsc --noEmit -p tsconfig.json` del admin (binario del checkout principal, solo lectura), salida de pares | termina con salida 2 (errores de base), 38 errores, 30 líneas de pares. **`diff` contra el bloque "Pares del admin" de `221-TYPECHECK-BASELINE.md`: vacío.** Ningún `TS2307` nuevo (no se creó ningún archivo de test: se amplió el existente). El bloque de la línea de base dice "29 pares" pero lista 30 líneas: se comparó contra las líneas |
| `eslint` de los 8 archivos tocados | 0 errores, 0 advertencias |
| `prettier --check` de los 8 archivos | todos con estilo Prettier |
| `220-scss-check.cjs` de los 3 `.vue` (corrido desde el admin con su `node_modules`) | `OK` los tres, salida 0 |
| Greps de aceptación | ver abajo |

Greps de aceptación (acotados a los archivos de encuentros):

- `grep -rn "scopeBranchIds|initialScope|scopeOnlyAdd|missingSedes"` sobre `utils/encuentro-wizard.ts`, `types/encuentros.ts`, `constants/encuentros-copy.ts` y `components/comunidad`: **una sola línea**, `types/encuentros.ts:50` (el tipo opcional del detalle).
- `grep -rn "NovedadSedesSelector" components/comunidad`: sin líneas. `components/comunicaciones/NovedadSedesSelector.vue` sigue existiendo y no está en el diff.
- Sin comentarios: `convocad|Elegí al menos una sede` en `encuentros-copy.ts` = 0; `scopeBranchIds` en `encuentro-wizard.ts` = 0. Las únicas apariciones de "convocadas" están en dos comentarios de cabecera de `.vue` que explican el cambio.
- La palabra prohibida: 0 apariciones en los archivos tocados.
- `git diff --stat`: 8 archivos, ninguno de `components/comunicaciones/`, `useCommunicationsApi.ts`, `comunicaciones-audience.ts` ni `novedades.ts`; ninguno fuera de `el-templo-admin/src/`.

## Mutaciones (copia al scratchpad antes, restaurada con `cp` y `cmp` idéntico después de cada una; las tres corridas contra el mismo archivo `encuentro-wizard.ts`)

| # | Mutación | Resultado |
| --- | --- | --- |
| (a) | `needsCountryQuestion` verdadero también con `placeKind: 'sede'` (la del plan) | MORDIÓ: falla "needsCountryQuestion: verdadero solo con 'otro lugar', 'Asisto' y sedes de más de un país" (1 de 76) |
| (b) | extra: `toCreateBody` manda el país también con una sede elegida | MORDIÓ: falla "con una sede elegida no manda el país, aunque el formulario haya quedado con uno" (1 de 76) |
| (c) | extra: `withCountryReset` no limpia el país al pasar a una sede o a un reservable | MORDIÓ: falla "withCountryReset: al pasar a una sede o a un reservable se limpia el país elegido" (1 de 76) |

Las tres quedaron restauradas, comprobado con `cmp`.

## Cobertura de los casos pedidos (en `encuentro-wizard.test.ts`)

`emptyWizardForm` sin la clave `scopeBranchIds` y con `country: null`; `formFromDetail` con país "ES" y con un código desconocido; `branchCountries` (dos países sin repetir y en orden, sede sin país = AR, virtuales y códigos desconocidos ignorados, lista vacía); `needsCountryQuestion` (los cuatro casos del plan más "una virtual de otro país no hace preguntar"); `encuentroCountryOf` (sede elegida, la sede manda sobre un país que quedó en el formulario, sin sede todavía, reservable con los dos países y sin horario, "otro lugar" con país elegido, con un solo país y con dos sin elegir); `countryLabel`; `stepErrors(5)` (sin errores, con el error del país, con el país elegido y en edición); cuerpo del alta (sin `scopeBranchIds`, `country` con "otro lugar" elegido, no con sede, no con reservable, el único país sin preguntar, dos países sin elegir no manda); cuerpo de la edición (nunca `scopeBranchIds` ni `country`); frase resumen ("de Argentina", "de España", "falta el país" marcada como faltante y que lleva al paso 5, "toda la comunidad de Argentina"); `autoNotices` con y sin país; y un test que recorre TODO `ENCUENTROS_ADMIN_COPY` (textos y resultados de las funciones con varios argumentos de ejemplo: más de 80 textos) y exige que ninguno diga "convocad", "elegí al menos una sede", "faltan las sedes" ni "sedes que marques", ni la palabra prohibida, y que los textos nuevos estén entre los recorridos (para que no sea un falso verde). Los tres casos viejos (L58, L87, L203) se actualizaron.

## Deviaciones del plan

1. **Test después de la implementación, no antes (RED).** El plan pedía reescribir primero el test y recién después la implementación. Escribí las reglas y el test en la misma pasada y corrí el test por primera vez ya contra la implementación (75 de 76, luego 76 de 76). No hay RED observado. Compensado con las mutaciones (a), (b) y (c), que mordieron. Además el test no podía correrse antes: importa funciones que no existían.
2. **Se tocó `WizardStepAvisos.vue` (no estaba en `files_modified`).** El paso 7 es quien dibuja el interruptor "Avisar al publicar" y la lista de avisos que salen solos; sin tocarlo seguía llamando `COPY.publish.notifyOnPublishHelp` como string (ahora es función) y `autoNotices(form)`. Cambio mínimo: una prop `countryName: string | null`. Está dentro de `components/comunidad/`, la carpeta permitida.
3. **Funciones y parámetros extra (más conservadores que el plan).**
   - `withCountryReset(form, patch)` es una función pura exportada con sus tests, en lugar de una condición suelta dentro del contenedor (el admin no tiene vitest de componentes: así la regla queda cubierta). También limpia el país al pasar a un reservable.
   - `toCreateBody(form, ctx = {})` recibe el contexto. Con "En otro lugar" y país sin elegir, manda el único país de las sedes que ve quien crea (porque en ese caso el panel no pregunta). Sin esto, un dueño sin país en su usuario que ve sedes de un solo país recibiría 400 "Elegí el país del encuentro." de la API (regla DP-11 del plan 05). El plan decía "country solo con otro lugar y país elegido": acá sigue siendo solo con "otro lugar" y nunca con sede ni reservable.
   - `stepErrors(5)` no pide el país en edición (el país no se edita; no tiene que impedir guardar).
4. **La ayuda del paso 5 la dibuja el paso, no el contenedor.** `wizard.steps[4].help` quedó en `''` y `WizardStepQuienes` muestra `COPY.audience.help(país)` arriba de "Quién puede anotarse", como pide la Task 2. Se ve igual que antes (justo debajo de la pregunta).
5. **Frase resumen mientras falta el lugar.** Con una sede sin elegir (o un reservable sin horario) el país tampoco se puede resolver, así que la frase muestra "Para alumnos activos de falta el país." en rojo hasta elegir el lugar. Es el mismo tipo de lectura rara que ya tenían "falta la fecha" o "falta la hora". No agrega un error al paso 5 (ese caso ya lo marca el paso 4). Para el UAT.
6. **Rama.** La rama es `feat/comunidad-2` (la que pide el orquestador), no `worktree-agent-*`: se verificó que HEAD no estaba en una rama protegida ni detached antes de commitear.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo. T-221-52 (país que contradice al lugar): mitigado, el país solo viaja con "En otro lugar" (mutación b), se limpia al pasar a una sede o a un reservable (mutación c) y la API igual hace ganar al lugar (plan 05). T-221-53 (país ajeno): lo corta la API con 403; el panel pregunta solo si quien crea ve sedes de más de un país (mutación a); `/admin/members/branches` ya devuelve a un administrador solo las sedes de su país. T-221-54 (texto de sedes convocadas): mitigado con el test que recorre todo `ENCUENTROS_ADMIN_COPY`.

## Para el orquestador

1. **El plan 13 cierra la parte del panel de D-22.** Quedan fuera, a propósito: `components/comunicaciones/` (Novedades, avisos, TV y push usan `scopeBranchIds` con otro sentido), `useCommunicationsApi.ts`, `comunicaciones-audience.ts` y `novedades.ts`.
2. **Quién ve la pregunta.** `GET /admin/members/branches` devuelve a un administrador de país solo las sedes de su país (más las virtuales, que el panel ignora), así que la pregunta "¿En qué país?" la ve en la práctica el dueño (que ve las sedes de Argentina y de España). Un administrador de una sola sede de España con "En otro lugar" no ve pregunta y el alta sale con `country: 'ES'` (el único país de sus sedes).
3. **Un alta de reservable o con sede no manda `country`.** La API lo deduce de la sede del lugar o del horario.
4. **`scopeBranchIds` del detalle:** el tipo lo declara opcional y nadie del panel lo lee. Si la API algún día deja de mandarlo no se rompe nada.
5. **Para el plan 21 (cierre):** `221-TYPECHECK-BASELINE.md` dice "29 pares" y lista 30 líneas; el criterio efectivo es el `diff` vacío por líneas.
6. **Rojos previos sin tocar:** `gifts-push` (7), `gift-eligibility` (1) y `level-display` de la app (2). No se corrieron (este plan solo toca el admin).
7. **Archivos temporales** (la config `vitest.admin-check.config.mjs`, la copia de la mutación y la salida cruda de `vue-tsc`) quedaron en el scratchpad de la sesión, no en el repo.
8. No se tocaron `ROADMAP.md`, `STATE.md`, la versión de la app ni nada en `/home/franco/projects/el-templo`.

## Para el UAT

En el panel, pestaña Encuentros → "Nuevo encuentro" (con un usuario dueño, que ve sedes de Argentina y de España):

1. Paso 5 "Para quiénes": se llama "¿Para quiénes es?", dice "Lo ven los alumnos de todas las sedes de Argentina." (o de España, según la sede elegida en el paso 4) y NO tiene selector de sedes ni la leyenda de sedes convocadas. Solo está "Quién puede anotarse".
2. Con "En una sede" (paso 4) no aparece "¿En qué país?". Con "En otro lugar" aparece, con Argentina y España; mientras no se elige, la frase de arriba dice "falta el país" en rojo y el paso 7 no deja publicar ("Elegí el país."). Al elegir, la frase dice "Para alumnos activos de España." y la ayuda del paso nombra al país.
3. Elegir "En otro lugar" + España, volver al paso 4, pasar a "En una sede" de Argentina: el país elegido se limpia y la ayuda dice "Argentina".
4. Paso 7: el interruptor dice "Notificación a los alumnos de todas las sedes de {país}." y la lista de avisos que salen solos dice "Al publicar, a los alumnos de todas las sedes de {país}" y "Último llamado unos días antes, a quienes no se anotaron".
5. Con un usuario administrador de un solo país: "En otro lugar" no pregunta nada y el encuentro sale en su país.
6. Editar una fecha de un encuentro "en otro lugar" de España: el país aparece deshabilitado con "No se puede cambiar después de publicar." y guardar funciona sin tocarlo.
7. Un administrador de sede ve en el calendario los encuentros de todas las sedes de su país (plan 07), y el panel no pide elegir sedes en ningún momento.

## Self-Check: PASSED

- Existen los 8 archivos modificados (`git diff --stat HEAD~1 HEAD` del commit `ef356ec8c`: 8 archivos, todos en `el-templo-admin/src/`) y no hay borrados.
- Existe en `feat/comunidad-2` el commit `ef356ec8c`.
- Las tres mutaciones restauradas (`cmp` idéntico); `git status --short` sin cambios míos pendientes antes de este SUMMARY.
