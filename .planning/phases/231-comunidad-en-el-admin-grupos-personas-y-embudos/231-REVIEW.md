---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
reviewed: 2026-12-22T00:00:00Z
depth: standard
files_reviewed: 33
files_reviewed_list:
  - el-templo-api/src/modules/analytics/community-class-funnels.ts
  - el-templo-api/src/modules/analytics/community-comeback.ts
  - el-templo-api/src/modules/analytics/community-cuts.ts
  - el-templo-api/src/modules/analytics/community-definitions.ts
  - el-templo-api/src/modules/analytics/community-encuentros-funnel.ts
  - el-templo-api/src/modules/analytics/community-groups.ts
  - el-templo-api/src/modules/analytics/community-lists.ts
  - el-templo-api/src/modules/analytics/community-loader.ts
  - el-templo-api/src/modules/analytics/community-near.ts
  - el-templo-api/src/modules/analytics/community-numbers-service.ts
  - el-templo-api/src/modules/analytics/community-people.ts
  - el-templo-api/src/modules/analytics/community-share-funnel.ts
  - el-templo-api/src/modules/analytics/community-traits.ts
  - el-templo-api/src/modules/analytics/community-types.ts
  - el-templo-api/src/modules/analytics/community-unmeasured.ts
  - el-templo-api/src/modules/analytics/routes.ts
  - el-templo-api/src/modules/analytics/schemas.ts
  - el-templo-api/src/modules/aura/gift-admin-queries.ts
  - el-templo-api/src/modules/aura/gift-admin-routes.ts
  - el-templo-api/src/modules/aura/gift-rules.ts
  - el-templo-api/src/modules/aura/gift-schemas.ts
  - el-templo-api/src/db/scripts/community_verification/compare.ts
  - el-templo-api/src/db/scripts/community_verification/compare-lib.ts
  - el-templo-admin/src/components/analytics/ComunidadTab.vue
  - el-templo-admin/src/components/analytics/comunidad/ComunidadPersonasPanel.vue
  - el-templo-admin/src/components/analytics/comunidad/ComunidadNucleo.vue
  - el-templo-admin/src/components/analytics/comunidad/ComunidadAUnPaso.vue
  - el-templo-admin/src/components/analytics/comunidad/ComunidadEmbudos.vue
  - el-templo-admin/src/components/analytics/comunidad/ComunidadCortes.vue
  - el-templo-admin/src/composables/useCommunityAnalyticsApi.ts
  - el-templo-admin/src/pages/AnaliticasPage.vue
  - el-templo-admin/src/components/comunidad/RegalosTab.vue
  - el-templo-admin/src/types/community-analytics.ts
findings:
  critical: 0
  warning: 4
  info: 4
  total: 8
status: issues_found
---

# Fase 231: reporte de revisión

**Alcance:** `git diff origin/master...HEAD` en `feat/comunidad-analiticas`. Solo lectura: no se corrió nada.

## Resumen

No encontré nada grave en los tres primeros puntos que pediste. Lo único que merece arreglo antes de subir es el peso de dos consultas de `member_logins` y que cada lista repita la carga completa (puntos 4).

**1. Quién ve qué: sin hallazgos.** Lo verifiqué así:

- Las dos rutas encadenan rol, `requireBranchAccess`, `enforceBranchScope` (que le inyecta su sede a `admin_sede`) y `requireCountryUnlessBranch`. El país sale de `request.scope`, nunca del cliente.
- Todos los bloques y todas las listas salen de fichas ya recortadas por `inScope`, que compara la sede de la persona en la quincena y su país.
- `previousByUser` (la quincena anterior sin recorte) solo se consulta para personas que ya están dentro del alcance, y nunca se lista.
- `cut.branch.<id>` con una sede ajena da lista vacía. El título sale de las personas de la selección, así que no revela el nombre de una sede fuera de alcance.
- `quincena` se valida contra `options`. `list` pasa por una lista cerrada, con regex para el id de sede.
- Todas las consultas llevan `tenantWhere`, incluido el SQL crudo de plataforma.

**2. Cálculos: sin hallazgos.** Para cada número revisé que sea el largo de la selección que abre su lista: grupos, movimiento, a un paso y cortes. Recorrí con casos de borde la comparación ajustada, el redondeo, `markOf`, los embudos encadenados y `worst`. También el desempate de sede, el plan vigente, la antigüedad y los umbrales de 30, 8 y 10 puntos. El schema de respuesta declara todos los campos (fast-json-stringify descarta lo que no está), y `attendance_status` solo tiene `confirmado`.

**3. Roturas de pantalla: un hallazgo (WR-04).** Quincena o sede sin gente, `denominator` 0, `pct` null y respuestas fuera de orden están cubiertos por `loadSeq` y por los dos `cleanup` separados (el de la pestaña y el del panel).

## Warnings

### WR-01: dos consultas de `member_logins` leen todo el historial de 1.000 personas

**Archivo:** `el-templo-api/src/modules/analytics/community-loader.ts:414-430` y `548-566`

**Qué pasa:** `member_logins` guarda una fila por cada `/auth/me`, sin tope por día (`segmentation/service.ts:262`). Dos consultas no tienen cota de fecha:

- El `MIN(logged_in_at) GROUP BY user_id` (D-21).
- El `ROW_NUMBER() OVER (PARTITION BY user_id ...)` de plataforma (PD-12).

El único índice es `(user_id, logged_in_at)`, sin `tenant_id` ni `platform`. Por eso el `tenant_id = ?` y el `platform IS NOT NULL` obligan a ir a la fila por cada ingreso de las ~1.000 personas. Eso se hace en cada pedido de números y en cada lista. `platform` solo existe desde la mig 0392 (16-12), así que casi todo lo que se lee se descarta.

**Arreglo:**

- Plataforma: agregar `AND logged_in_at >= '2026-12-16'`, la fecha de la 0392, como constante con nombre. El resultado es idéntico, porque antes todo es NULL.
- Primer día de app: pedir el `MIN` solo para quienes no tienen ningún `appDay` dentro del rango cargado. Quien ya tiene un día ≤ `period.end + 1` cumple D-21 sin mirar el historial.

### WR-02: cada pedido ocupa todo el pool y cada lista repite la carga completa

**Archivo:** `el-templo-api/src/modules/analytics/community-loader.ts:306` y `community-numbers-service.ts:134-142`

**Qué pasa:** el `Promise.all` lanza unas 15 consultas, y cada una se multiplica por los lotes de 1.000 ids. El pool es de 10 (`plugins/database.ts:31`), así que un solo pedido lo satura. Mientras dura, las rutas que comparten pool esperan, entre ellas el polleo de las TV cada 750 ms. `getPeople` vuelve a correr `prepare` completo: abrir 10 listas son 10 cargas iguales. Además, `attendance` no tiene índice con `session_date` al frente (`attendance.ts:54-65`), así que la lectura de la quincena recorre la tabla.

**Arreglo:** una de estas dos.

- Cachear `Prepared` unos 60 segundos en memoria, con clave (`tenantId`, `branchId`, `country`, `quincena`), para que las listas no recarguen.
- Limitar la concurrencia a 3 o 4 consultas por vez, por ejemplo agrupando las 15 en dos tandas.

Aplicar al menos la primera. El `SUMMARY` dice que no hace falta índice nuevo; con WR-01 resuelto es defendible.

### WR-03: la bandeja de avisos se lee sin cota de tiempo

**Archivo:** `el-templo-api/src/modules/analytics/community-encuentros-funnel.ts:125-160`

**Qué pasa:** la consulta filtra por `tenant_id`, `kind` y `ref_id`, y los índices de `member_notifications` empiezan por `(tenant_id, user_id, ...)`. Resultado: recorre toda la bandeja del gimnasio (90 días de retención) por cada encuentro de la quincena. Solo corre en `getNumbers`, y solo si hay encuentros.

**Arreglo:** agregar `gte(schema.memberNotifications.shownAt, <primer noticeAt de los encuentros> menos 1 día)`, que puede usar `idx_member_notifications_shown`. Los avisos de recordatorio y último llamado son posteriores a la publicación, así que el piso es seguro.

### WR-04: el reintento por quincena inválida depende del texto del mensaje

**Archivo:** `el-templo-admin/src/components/analytics/ComunidadTab.vue:112` y `150`, contra `community-numbers-service.ts:203`

**Qué pasa:** al cambiar de país o sede, la quincena elegida puede no existir en el nuevo alcance. La pantalla reconoce ese caso comparando `response.data.message === 'Quincena inválida'`. Si alguien edita el texto de la API, el reintento con la última quincena deja de funcionar y la pantalla queda en error con la quincena vieja, sin aviso.

**Arreglo:** que la API mande `code: "INVALID_QUINCENA"` (como ya hace `BRANCH_REQUIRED`) y que la pantalla compare el código.

## Info

### IN-01: umbrales escritos a mano en los textos de la pantalla

**Archivos:** `ComunidadNucleo.vue:44-45` ("10 puntos", "30 personas") y `ComunidadCortes.vue:12` ("8 puntos")

**Qué pasa:** los tres valores viven como constantes en `community-definitions.ts`. Si cambian, el texto de la pantalla queda mal sin que nada falle.

**Arreglo:** que la respuesta traiga `thresholds: { traits, cuts, minGroup }` y que los textos la usen.

### IN-02: constante sin uso

**Archivo:** `community-definitions.ts:34`

**Qué pasa:** `FIRST_DATA_QUINCENA` no se usa en `src/` (solo en un test).

**Arreglo:** sacarla, o dejarla como comentario de PD-01.

### IN-03: closure repetido

**Archivos:** `community-share-funnel.ts:142-149` y `community-encuentros-funnel.ts:186-193`

**Qué pasa:** el `allowed` con su caché es idéntico en los dos.

**Arreglo:** un `scopeFilter(placeOf, scope)` en `community-people.ts`.

### IN-04: búsquedas repetidas y bloque duplicado

- `community-lists.ts`: `groupLabel`, `groupDefinition` y `groupSingular` hacen tres veces el mismo `GROUPS.find`.
- `ComunidadAUnPaso.vue`: el bloque de fila de `main` y el de `aside` están repetidos.

**Arreglo:** una sola función `groupInfo(key)` y un `v-for` sobre el `template` que reciba la lista.

---

_Revisado: 2026-12-22_
_Revisor: Claude (gsd-code-reviewer)_
_Depth: standard_

## Resolución (orquestador, 2026-12-22)

- **WR-01, sin cambio.** Medido en producción (128.415 ingresos, 1.111 alumnos en las dos quincenas): 0,33 s el primer ingreso y 0,36 s la plataforma. No justifica atar la consulta a una fecha fija.
- **WR-02, corregido en lo que importa.** Las quince lecturas van en tres tandas de cinco y los lotes de cada una, uno detrás de otro: un pedido usa como mucho cinco de las diez conexiones. La lectura de asistencia tarda 0,09 s. No se agrega caché (T-04).
- **WR-03, sin cambio.** 0,11 s sobre las 54.656 filas de la bandeja, y solo cuando hay encuentros.
- **WR-04, corregido.** La pantalla reintenta con la última quincena ante cualquier 400 que no sea por la sede, sin mirar el texto.
- **IN-03, corregido.** Se sacó la caché repetida: el cálculo ya es una búsqueda en memoria.
- **IN-01, IN-02 e IN-04, sin cambio.**
