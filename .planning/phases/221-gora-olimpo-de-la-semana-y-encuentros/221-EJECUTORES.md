# Fase 221 — Reglas, contrato y lecciones para los ejecutores

Lectura obligatoria antes de ejecutar cualquier plan de la fase 221. Este documento es autosuficiente: junta
las reglas que siguen vigentes de las fases 218, 219, 219.1, 220 y 220.1. No hace falta leer los `EJECUTORES`
de esas fases.

## Fuentes, en orden

| Documento | Qué trae |
|---|---|
| `221-CONTEXT.md` | Decisiones D-01 a D-29 y D-03b (bloqueadas). Mandan sobre todo lo demás |
| `221-UI-SPEC.md` | Contrato visual y de textos. Empieza por "Ajustes del orquestador" (el punto 4 es D-29, la tabla mensual), que manda sobre el resto. Las Propuestas 1 a 26 valen como decisión, salvo la 9, que quedó anulada por el Ajuste 1 |
| `221-DECISIONES-PLANIFICADOR.md` | Decisiones del planificador, citadas como "DP-n" |
| `221-PATTERNS.md` | Análogos de código con líneas y trampas del repo. Sus marcas **[I]** quedaron resueltas en las DP |
| `221-TYPECHECK-BASELINE.md` | Línea de base de la fase (la escribe el plan 01) |
| `.planning/sketches/043-agora-olimpo-y-encuentros/` | Sketch, variante D. Solo referencia visual: donde difiera del UI-SPEC (marcas **[ajuste]**), manda el UI-SPEC |

Si un plan y el contrato de este documento difieren, manda el contrato y el desvío se informa en el SUMMARY.

## Reglas

### Dónde se trabaja

- Solo en `/home/franco/projects/et-comunidad-2`, rama `feat/comunidad-2`. No se cambia de rama.
- NUNCA escribir ni commitear en `/home/franco/projects/el-templo` (el checkout principal, compartido) ni en
  ningún otro worktree. De ahí solo se LEE el binario de `vue-tsc`.
- Los planes corren de a uno, en secuencia: comparten el worktree.
- **Orden de ejecución: 01 → … → 13 → 22 → 14 → … → 21.** El plan 22 (la tabla mensual, D-29) se numeró al final porque llegó con la fase en marcha, pero corre ANTES del 14: los planes de la app nacen sabiendo que cada tabla dice su período. El 21 (verificación y UAT) depende también del 22.
- La fase 220.1 se ejecuta ANTES que esta. Cada plan dice qué da por hecho de la 220.1 y del plan anterior y
  pide comprobarlo al empezar. Si algo de eso no está: se frena y se informa, no se improvisa.

### Lo que no se hace

- No se instala ni se actualiza ninguna dependencia (`pnpm add`, `pnpm install`, `npm install`, `npx` de un
  paquete que no esté ya en `node_modules`). No se toca `package.json` ni los lockfiles.
- Sin push. Sin SSH. Sin tocar producción. Sin cambiar la versión de la app.
- PROHIBIDO `pnpm db:migrate`, `pnpm db:push` y cualquier `drizzle-kit` contra la base de desarrollo. Las
  migraciones se aplican solas en las bases de test (`test/setup.ts`) y en el deploy.
- No se toca `el-templo-web/`.
- No se arregla `el-templo-app/test/level-display.test.ts` (falla desde antes: se excluye y se anota).
- No se arreglan `test/notifications/inbox-routes.test.ts` ni el caso rojo de `test/aura/gift-eligibility.test.ts`
  (fallan en local por la zona horaria de la MySQL local).
- No se borra ni se renombra la columna `encuentros.scope_branch_ids` (DP-9).
- No se crea ningún archivo en `el-templo-api/src/jobs/` (dispara el gate CON-04). El aviso del lunes es un
  paso del tick que ya existe.
- No se registran rutas bajo `/api/notifications/*` ni `/api/members/referrals/*` (gate ISO-03).
- No se suma un valor a ningún ENUM de MySQL (`source_type`, categoría de notificación).

### Código

- Sin `any` (usar `unknown` y acotar). `catch (err: unknown)` con `err instanceof Error`.
- Logging: en la API el logger de Fastify (`request.log`, `fastify.log`, o el `log` que recibe el paso del
  tick); en la app y el admin `createLogger('Nombre')` de `src/utils/logger`. Nunca `console.*`.
- API: `lint:tenant` exige `tenantWhere(tabla, ctx)` literal DENTRO de cada `.where(...)` y de cada `join`; una
  variable compartida no cuenta. Escrituras con `tenantValues(ctx, {...})`. No tocar
  `tenant-lint-allowlist.json`.
- API: un `EXISTS` correlacionado (`activeMemberExists(...)`) y los fragmentos `sql` con columnas Drizzle van
  en `.where()`, nunca dentro de un `.select()` (ahí las columnas quedan sin calificar y la condición da
  siempre falso). Para diagnosticar: `query.toSQL().sql`.
- API: Fastify descarta de la respuesta todo campo que no esté declarado en el schema de la ruta. Las
  respuestas nuevas usan el `strictObject` de `encuentros/schemas.ts` (todo requerido, sin propiedades de más).
- API: un `ne(columna, valor)` de Drizzle descarta las filas donde la columna es NULL. Para "distinto de X o
  NULL": `` sql`NOT (${columna} <=> ${valor})` ``.
- API: `userId` SIEMPRE de `request.user.userId`. Ninguna ruta acepta el id de otra persona. Las respuestas
  con personas llevan solo `firstName`, `lastInitial` (`LEFT(last_name, 1)` en SQL), foto firmada, Aura e
  `isMe`. Nunca `userId`, apellido, mail, teléfono ni fecha de nacimiento.
- API: fechas hacia la base como `Date` de JS en los dos lados de la comparación. No mezclar con `NOW()` de
  MySQL. Sin `CONVERT_TZ`: los límites de un día o de una semana se calculan en JS con la zona de la sede.
- API: `created_at` y los `TIMESTAMP` guardan segundos. Un instante que se guarda para comparar después se
  recorta al segundo en JS antes de escribirlo.
- API, mysql2: `affectedRows` cuenta filas ENCONTRADAS, no cambiadas. Un reclamo con `UPDATE` lleva la
  condición en el `WHERE`; un `INSERT ... ON DUPLICATE KEY UPDATE` sin cambios devuelve 1.
- App: sin medir el layout desde JavaScript (`getBoundingClientRect`, `offsetWidth`, `offsetHeight`,
  `ResizeObserver`) para escribir estado: en WebKit cuelga iOS. Lo que entra o no entra se resuelve con CSS.
  `scrollIntoView` está permitido (no escribe estado).
- App: sin animaciones ni transiciones nuevas. Los esqueletos van con `animation="none"`.
- App: archivos nuevos sin `import.meta.env` (suma un error de tipos que no está en la base).
- App: la pantalla dibuja lo que manda el servidor, en su orden. No calcula puestos, no ordena, no decide
  quién entra de un empate ni cuándo empieza la semana, no compara Auras para saber si hay empate.
- App: composables con `cleanup()`, sin `onUnmounted` adentro. La página llama `cleanup()` al desmontarse.
- App: toda acción automática (pedir el conteo del punto, marcar visto) espera `consentStore.gate === 'clear'`
  (los valores posibles son `'unknown'`, `'pending'`, `'handled'` y `'clear'`).
- Textos: nunca la palabra "ranking", tampoco en la notificación ni en textos para lector de pantalla. Dorado
  solo para Aura. Sin azul. Sin CDN. Las sedes se nombran por su calle. La lista general se llama "Todas las
  sedes".
- Textos de la app: los nuevos van en `el-templo-app/src/constants/agora-copy.ts`. Ningún componente escribe
  un texto suelto. Cada plan suma a ese archivo SOLO las claves que usa en ese mismo plan: su test exige que
  toda clave tenga un uso en `src/`.
- Los números de Aura nunca se escriben a mano en una plantilla: salen del dato del servidor.

### Migraciones (planes 03, 05 y 08)

- Leer `.claude/skills/el-templo-db-migrations/SKILL.md` antes de escribir una.
- SQL escrito a mano, en el MISMO commit que el cambio del schema Drizzle. Nunca `drizzle-kit`. Sin `;`
  dentro de un comentario `--` (el runner corta por `;` antes de quitar los comentarios y rompe TODA la suite).
- Números previstos: `0368` (índice de `aura_transactions`), `0369` (`encuentros.country`), `0370`
  (`member_profiles.agora_seen_at`). Verificados al planificar SIN `git fetch`: la rama llega a 0367;
  `origin/master` y `origin/staging` a 0366; ningún otro worktree pasa de 0362. La 220.1 no tiene migración.
- Antes de crear cada una se vuelve a mirar (cada comando `git` en su propia llamada): `git fetch origin`,
  `git ls-tree --name-only origin/master el-templo-api/src/db/migrations/ | sort | tail -3`, lo mismo con
  `origin/staging`, y `ls el-templo-api/src/db/migrations | sort | tail -4`. Si el número previsto está
  tomado: se usa el libre siguiente y se reemplaza en el nombre del archivo, en su test, en el schema (el
  comentario) y en el SUMMARY. Los planes siguientes corren su número en la misma cantidad.
- Staging y producción comparten el servidor MySQL: toda migración termina corriendo contra producción. Solo
  `ADD COLUMN`, `CREATE INDEX` y un `UPDATE` de relleno que se pueda repetir. Nada destructivo.
- Los tests de migraciones afirman "incluye", nunca "termina en" ni "el último es".
- Ninguna migración de esta fase crea una tabla: los cinco conteos fijos de tablas de un gimnasio NO se tocan.

### Gates de tenancy

| Gate | Cuándo se dispara en esta fase | Qué se actualiza |
|---|---|---|
| ISO-01 manifiesto | planes 04, 08, 09 y 11 (rutas nuevas) | `el-templo-api/test/tenant-manifest.ts`: una entrada por ruta con la clave `"<MÉTODO> <url>"`. `el-templo-api/test/tenancy/iso-01-manifiesto.test.ts`: `ENTRADAS_BASELINE`, el número del título del `it` ("…exactamente las N entradas…") y una línea de historia en el comentario de arriba. El punto de partida es el número que anotó la línea de base (se espera 624): plan 04 suma 1 (`GET /olimpo`), plan 08 suma 2 (`POST /seen` y `GET /unseen-count`), plan 09 suma 1 (`GET /past`), plan 11 suma 1 (`GET /upcoming`). Total 624 → 629 |
| ISO-01, guard de módulo | plan 04 | la ruta del Olimpo se registra en `temploGamificationModule` (`modules/aura/module.ts`), nunca con un `app.register` suelto. Su entrada: `{ categoria: "templo-module", modulo: "templo-gamification" }` |
| ISO-03 cobertura | nunca | `/api/members/aura/*` y `/api/members/encuentros/*` no están bajo ningún prefijo cubierto |
| CON-06 lint | todos los planes de API | `pnpm --dir el-templo-api lint:tenant` da `DISCREPANCIAS: 0` |
| CON-04 crons | nunca | no se crea ningún archivo en `src/jobs/`; `JOBS_ESPERADOS` no cambia |
| Tablas de un gimnasio (5 conteos) | nunca | la fase no crea tablas |
| Sentinel en tests | todos los tests de integración | las lecturas y escrituras directas de un test a tablas con `tenant_id` llevan `tenantWhere(tabla, CTX)` / `tenantValues(CTX, {...})` |

Las rutas de `/api/members/encuentros/*` van al manifiesto como `{ categoria: "tenant-scoped" }`.

### Tests

- SOLO en primer plano, con `timeout` en el comando y `timeout: 600000` en la herramienta Bash. PROHIBIDO
  `run_in_background`. PROHIBIDO esperar con loops de `pgrep` o `sleep`. Nunca dos vitest a la vez.
- Si la herramienta pasa un comando a segundo plano por su cuenta (pasa a los 180 s), redirigir la salida a un
  archivo del scratchpad y esperar el aviso: no relanzar.
- Toda salida redirigida a un archivo va al scratchpad de la sesión, nunca al repo ni al home.
- **Integración de la API:** contra MySQL real, UN archivo por vez, con `--hookTimeout=480000`. Cada archivo
  tarda entre 2,5 y 7 minutos. Si un archivo no termina aun así: se anota "queda para CI" y se sigue.
- **Qué fallaba antes:** la línea de base (plan 01) anota qué casos ya estaban rojos. Un rojo de esa lista no
  es de la fase y NO se arregla. Un rojo nuevo sí.
- Nunca ids de `users` fijos: siempre `registerUser`, `seedActiveMember`, `seedMemberWithPlan`,
  `createStaffUser`.
- No existe el alumno "sin sede": `users.branch_id` es NOT NULL con clave foránea (`db/schema/users.ts`), así que
  ningún test lo siembra. Prohibido hacer `ALTER` en la base de tests para forzarlo. La regla "sin país no ve ni se
  anota" se prueba solo con el unitario `sameCountry(x, null)` (plan 05).
- **Fechas:** nada de fechas fijas que venzan ni de UTC contra la hora de la sede. El día de hoy sale de
  `todayInTz(tz)` (o `localToday(tz)` de `test/encuentros/_fixtures.ts`), nunca de `toISOString()`. La semana
  y "lunes" se prueban con un `now` inyectado (los servicios de esta fase lo reciben como último parámetro) o
  con fechas relativas armadas con `giftWeekRange(todayInTz(tz)).start`, `addDays` y
  `buildClassDateTime(dia, "12:00", tz)`. Los tests de funciones puras con `now` inyectado sí pueden usar
  fechas históricas escritas a mano (no vencen).
- Las filas de `aura_transactions` de un test se siembran con `createdAt` explícito (un `Date`).
- Un alumno de test sin respuesta al pop-up: de Argentina queda visible por defecto, de España queda oculto.
  Perfiles sembrados directo en `member_profiles` con `tenantValues` + `onDuplicateKeyUpdate` ("acepto" =
  general, visible y olimpo en `true` + `communityConsent: "acepto"` + la versión vigente). Menor:
  `dateOfBirth` con `DATE_SUB(CURDATE(), INTERVAL 16 YEAR)`.
- `tenant_settings` y `branches` no se limpian con `cleanAllTestData`: el test que escribe una clave o crea
  una sede la borra en su `afterEach`/`afterAll` (la sede, DESPUÉS de `cleanAllTestData`).
- **App:** vitest corre en `environment: 'node'`, sin plugin de Vue y sin `@vue/test-utils`: un `.vue` no se
  puede importar desde un test. El único alias que resuelve es `src/`. Lógica en funciones puras con tabla de
  casos, más "tests de fuente" que leen el `.vue` como texto (patrón de
  `el-templo-app/src/modules/plan/components/__tests__/oraculo-plan-card-source.test.ts`: `readFileSync` con
  `fileURLToPath(new URL(...))`, plantilla con espacios colapsados, comentarios quitados antes de buscar).
- **Admin:** no tiene vitest propio. Sus tests se corren con el vitest de la app y una config temporal en el
  scratchpad (plan 13 dice cómo). Cada archivo de test NUEVO del admin suma un `TS2307` esperado en `vue-tsc`.
- **Tests honestos:** cada test tiene que fallar si se rompe la regla que cubre. Antes de dar un test por
  bueno se hace la mutación que el plan indica, se ve el rojo y se vuelve atrás. El SUMMARY anota cada
  mutación y su resultado.
- **Cómo se revierte una mutación:** ANTES de mutar, `cp archivo <scratchpad>/archivo.bak`; después de ver el
  rojo, `cp <scratchpad>/archivo.bak archivo`. NUNCA `git checkout -- archivo` ni `git restore` ni
  `git stash`: si la implementación todavía no está commiteada, se pierde junto con la mutación.
- Una mutación sobre un test de integración cuesta una corrida de varios minutos: se hacen SOLO las que el
  plan pide, y varias que rompen casos distintos del mismo archivo se prueban en una sola corrida.
- Para probar que algo está dentro o fuera de un bloque condicional, mutar con una edición mínima por texto.
- Cuando un criterio es un `grep` sobre un archivo entero, revisar también los comentarios (un comentario que
  nombra lo prohibido rompe el grep). Si un test tiene que nombrar algo prohibido, armarlo por partes
  (`['ran', 'king'].join('')`).

### Git

- `git add` SIEMPRE con rutas explícitas. Nunca `git add -A` ni `git add .`.
- Prettier sobre los archivos tocados ANTES de `git add` y antes de los greps de aceptación.
- Mensajes: `feat(221-NN): ...`, `test(221-NN): ...`, `docs(221-NN): ...`. **Todo mensaje de commit termina
  con esta línea, después de una línea en blanco:**
  `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
- Si el commit falla por lint-staged: se arregla y se hace un commit NUEVO. Nunca `--amend`.
- Cada comando `git` en su propia llamada a Bash.
- Los ejecutores commitean código y, de documentos, SOLO los de
  `.planning/phases/221-gora-olimpo-de-la-semana-y-encuentros/` (la línea de base, el UAT y su
  `221-NN-SUMMARY.md`).

### Dudas

- Se resuelven con la opción más conservadora, se anotan en el SUMMARY y se sigue. No se frena la cadena ni se
  usa una pregunta bloqueante. La única excepción es que falte algo que el plan "da por hecho": ahí se frena.

## Comandos de verificación

Cada comando en su propia llamada a Bash. Rutas absolutas o `cd` explícito: el directorio se reinicia entre
llamadas.

| Qué | Comando | Criterio |
| --- | --- | --- |
| API typecheck | `cd /home/franco/projects/et-comunidad-2 && el-templo-api/node_modules/.bin/tsc --noEmit -p el-templo-api/tsconfig.json` | 0 errores |
| API tenancy | `pnpm --dir /home/franco/projects/et-comunidad-2/el-templo-api lint:tenant` | `DISCREPANCIAS: 0` |
| API tipos de los tests | `cd /home/franco/projects/et-comunidad-2 && NODE_OPTIONS=--max-old-space-size=8192 timeout 500 el-templo-api/node_modules/.bin/tsc --noEmit -p el-templo-api/tsconfig.test-check.json 2>&1 \| grep -E '<archivos de test tocados>'` | sin líneas. Comprobar que el comando terminó: un grep vacío por falta de memoria es un falso verde |
| API unit | `cd /home/franco/projects/et-comunidad-2/el-templo-api && timeout 300 npx vitest run --config vitest.config.unit.ts test/unit/<archivo>.test.ts` | verde (sin base, menos de 1 s por archivo) |
| API integración | `cd /home/franco/projects/et-comunidad-2/el-templo-api && timeout 590 npx vitest run <un archivo> --hookTimeout=480000` (Bash con `timeout: 600000`) | verde, salvo los rojos anotados en la línea de base |
| Migración, comentarios | `grep -nE '^\s*--.*;' /home/franco/projects/et-comunidad-2/el-templo-api/src/db/migrations/<archivo>.sql` | sin líneas |
| App typecheck | `cd /home/franco/projects/et-comunidad-2/el-templo-app && timeout 420 /home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json 2>&1 \| grep -E "error TS[0-9]+" \| sed -E 's/\(([0-9]+),[0-9]+\): error (TS[0-9]+).*/ \2/' \| sort \| uniq -c` | salida IGUAL al bloque "Pares de la app" de `221-TYPECHECK-BASELINE.md` (mismo archivo, mismo código, misma cantidad) |
| Admin typecheck | el mismo comando con `cd /home/franco/projects/et-comunidad-2/el-templo-admin` | salida IGUAL al bloque "Pares del admin" |
| App test | `cd /home/franco/projects/et-comunidad-2/el-templo-app && timeout 300 pnpm exec vitest run <archivos>` | verde |
| App suite completa | `cd /home/franco/projects/et-comunidad-2/el-templo-app && timeout 540 pnpm exec vitest run --exclude test/level-display.test.ts` | verde |
| App lint | `cd /home/franco/projects/et-comunidad-2/el-templo-app && node_modules/.bin/eslint <archivos tocados>` | 0 errores |
| Admin lint | `cd /home/franco/projects/et-comunidad-2/el-templo-admin && node_modules/.bin/eslint <archivos tocados>` | 0 errores |
| Formato | `cd /home/franco/projects/et-comunidad-2/<app> && node_modules/.bin/prettier --write <archivos tocados>` (rutas, nunca carpetas; cada archivo con el prettier de SU app) | antes de `git add` |
| Estilos (SCSS) | `cd /home/franco/projects/et-comunidad-2/el-templo-app && NODE_PATH=$PWD/node_modules node ../.planning/phases/220-barra-de-abajo-oraculo/220-scss-check.cjs <archivos .vue>` | imprime `OK` por cada archivo y sale con 0 |

Notas:

- `vue-tsc` se corre desde la carpeta de la app con el binario del checkout principal (los `node_modules` de
  la app y del admin no lo traen). Termina con salida 2 porque hay errores de base: es normal. Lo que importa
  es la comparación de pares, hecha con `diff` contra el bloque de la línea de base. La CI NO typechequea ni
  la app ni el admin: este control local es el único. Correrlo después de CADA tarea que toque la app.
- Si `vue-tsc` no imprime nada y la comparación da vacío, NO es un verde: correrlo sin el `grep` y mirar las
  últimas líneas.
- Nadie más compila el SCSS de los `.vue` (ni vitest, ni eslint, ni `vue-tsc`): el chequeo de estilos es
  obligatorio en cada tarea que edita un `<style lang="scss">`. Se reusa el script de la fase 220, sin copiarlo.
- La API no tiene eslint: los imports que quedan sin uso después de borrar código se buscan a mano.

## Contrato de la fase

Una sola fuente de verdad para los nombres y las formas que comparten los planes.

### Lo que deja la 220.1 (se comprueba en el plan 01)

- `el-templo-api/src/modules/aura/gift-rules.ts`: `GIFT_REFERENCE = { gift: "aura_gift", void: "aura_gift_void", giver: "aura_gift_giver", giverVoid: "aura_gift_giver_void" }`.
- Un regalo de alumno deja en el libro: a quien recibe `social` / `aura_gift` / +2; a quien regala `social` /
  `aura_gift_giver` / +1. Al anular: `aura_gift_void` y `aura_gift_giver_void`.
- App: `EncuentroCard.vue` dibuja el Aura de fondo en la zona de "Asisto" (`asistoAuraBackdrop` en
  `utils/encuentro-view.ts`). La tarjeta de Ágora lo hereda. La etiqueta "+N ✦" de la primera línea NO se hace.
- `GET /api/auth/me` suma `profilePhotoAuraAvailable`. Esta fase no lo usa.

### Qué Aura cuenta (D-01 a D-04, D-03b)

`el-templo-api/src/modules/aura/ledger-references.ts` (nuevo):

```ts
/** Reversa de una asistencia: la escribe AuraService.spend como manual_adjustment. */
export const ATTENDANCE_REVERSAL_REFERENCE = "attendance_reversal";
```

Es la ÚNICA definición del texto en `src/`: `attendance/service.ts` (que la escribe), `aura/movement-labels.ts` (que
la usa para decir "Asistencia anulada", y que borra su constante local `REVERSAL_REFERENCE`) y `olimpo-tables.ts`
la importan de acá. Plan 02.

`el-templo-api/src/modules/aura/olimpo-tables.ts` (nuevo):

```ts
export interface OlimpoTableDef {
  key: string; // clave estable: va en la URL y en el caché de la app
  name: string; // hasta 18 caracteres
  blurb: string; // la bajada
  rule: string; // la frase propia del tooltip
  /** D-29: de qué tamaño es el período de la tabla ("week" | "month"). */
  period: OlimpoPeriodKind;
  /** Condición sobre aura_transactions. Va SIEMPRE en un .where(), junto a tenantWhere. */
  filter: () => SQL;
}
export const OLIMPO_WEEK_SOURCES: readonly AuraSourceType[]; // lista cerrada
export const OLIMPO_TABLES: readonly OlimpoTableDef[]; // el orden es el de la pantalla
export const OLIMPO_TABLE_KEYS: readonly string[];
export function olimpoTable(key: string): OlimpoTableDef | null;
export const OLIMPO_BOARD_SIZE = 10;
```

| Tabla | `key` | `name` | `blurb` | `rule` | Filtro |
|---|---|---|---|---|---|
| Aura de la semana | `semana` | "Aura de la semana" | "Clases, entrenamientos, encuentros y regalos" | "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Los premios de una sola vez no cuentan." | `source_type` en `OLIMPO_WEEK_SOURCES` **o** (`source_type = 'manual_adjustment'` y `reference_type <=> ATTENDANCE_REVERSAL_REFERENCE`) |
| Aura recibida | `recibida` | "Aura recibida" | "La que te dieron profes y compañeros" | "Suma el Aura que te regalaron tus profes y tus compañeros en la semana." | `source_type = 'social'` y `reference_type` en (`GIFT_REFERENCE.gift`, `GIFT_REFERENCE.void`) |
| Aura del mes (D-29, plan 22) | `mes` | "Aura del mes" | "Clases, entrenamientos, encuentros y regalos" | "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros del mes, más la que te regalan. Los premios de una sola vez no cuentan." | el mismo de `semana` (la misma función) |

`period` de cada tabla: `semana` y `recibida` `"week"`, `mes` `"month"`. La frase "Se reinicia cada lunes." o "Se reinicia el día 1 de cada mes." NO va en la `rule`: la escribe la app según el `period` (DP-37).

`OLIMPO_WEEK_SOURCES` = `attendance`, `training_completion`, `goal_plan_completion`, `extra_block`, `stretch`,
`encuentro`, `social`, `program_week_completion`. Quedan AFUERA: `streak_bonus`, `referral`,
`subscription_discount`, `manual_adjustment` (salvo la reversa de asistencia), `challenge`,
`onboarding_completion`, `program_completion`, `tenure_milestone`, `profile_photo`.

Los movimientos en contra entran solos porque comparten tipo con su alta: baja de un encuentro (`encuentro` /
`encuentro_baja`), regalo anulado (`social` / `aura_gift_void`), punto de quien regaló retirado (`social` /
`aura_gift_giver_void`). El único guardado con otro tipo es la reversa de asistencia.

### Semana y puestos (API, funciones puras)

`el-templo-api/src/modules/aura/olimpo-week.ts`:

```ts
export type OlimpoWeekKey = "esta" | "pasada";
export const OLIMPO_WEEK_KEYS: readonly OlimpoWeekKey[]; // ["esta", "pasada"]
export interface OlimpoWeekWindow {
  key: OlimpoWeekKey;
  monday: string; // "YYYY-MM-DD", lunes local
  from: Date; // lunes 00:00 local, incluido
  to: Date; // lunes siguiente 00:00 local, excluido
}
export function olimpoWeekWindow(tz: string, now: Date, key: OlimpoWeekKey): OlimpoWeekWindow;
```

Se arma con `todayInTz`, `giftWeekRange(...).start`, `addDays` y `buildClassDateTime(dia, "00:00", tz)`.

`el-templo-api/src/modules/aura/olimpo-period.ts` (nuevo, plan 22, D-29):

```ts
export type OlimpoPeriodKind = "week" | "month";
export type OlimpoPeriodKey = OlimpoWeekKey; // "esta" | "pasada"
export const OLIMPO_PERIOD_KEYS: readonly OlimpoPeriodKey[]; // ["esta", "pasada"]
export interface OlimpoPeriodWindow {
  key: OlimpoPeriodKey;
  start: string; // "YYYY-MM-DD": el lunes, o el día 1
  end: string; // "YYYY-MM-DD", INCLUIDO: el domingo, o el último día del mes
  from: Date; // start 00:00 local, incluido
  to: Date; // día siguiente a `end` 00:00 local, excluido
}
export function olimpoMonthWindow(tz: string, now: Date, key: OlimpoPeriodKey): OlimpoPeriodWindow;
export function olimpoPeriodWindow(kind: OlimpoPeriodKind, tz: string, now: Date, key: OlimpoPeriodKey): OlimpoPeriodWindow;
```

`olimpoMonthWindow` usa `todayInTz`, `addMonths`, `addDays` y `buildClassDateTime` (nunca 30 días ni milisegundos). `olimpoWeekWindow` y `OlimpoWeekWindow` no cambian.

`el-templo-api/src/modules/aura/olimpo-rank.ts`:

```ts
export interface OlimpoEntry {
  userId: number;
  aura: number; // suma de la semana
  lastAt: number; // ms del último movimiento contado
  lastId: number; // id del último movimiento contado
}
export interface OlimpoRankedRow {
  userId: number;
  aura: number;
  rank: number; // como en el deporte: 1, 1, 3
  shared: boolean; // alguien más tiene su misma Aura (se vea o no)
  repeat: boolean; // mismo puesto que la fila de arriba
}
export interface OlimpoBoard {
  rows: OlimpoRankedRow[]; // como máximo `size`
  cut: { more: number; aura: number } | null; // "y N más con X de Aura"
  me: { rank: number; aura: number; tiedWith: number } | null; // null = sin puesto
}
export function rankOlimpo(
  entries: readonly OlimpoEntry[],
  opts: { size: number; meUserId: number | null },
): OlimpoBoard;
/** Todos los que comparten un puesto del 1 al `maxRank` (Propuesta 13). */
export function olimpoTopRanks(
  entries: readonly OlimpoEntry[],
  maxRank: number,
): Array<{ userId: number; rank: number; aura: number }>;
```

Reglas: se descarta quien tiene `aura <= 0` (D-04). Orden: `aura` de mayor a menor; dentro de la misma Aura,
`lastAt` de menor a mayor (llegó antes), después `lastId` de menor a mayor, después `userId`. `rank` = 1 +
cuántos tienen estrictamente más Aura. `cut` existe solo si la lista quedó en `size` filas y afuera quedó
alguien con la MISMA Aura que la última fila. `tiedWith` cuenta a todos los que tienen la misma Aura menos él.

### Quiénes están en el Olimpo y la suma (API, con base)

`el-templo-api/src/modules/scheduling/community-service.ts` suma:

```ts
export interface OlimpoMemberRow {
  userId: number;
  branchId: number | null;
  branchTimezone: string;
  firstName: string;
  lastInitial: string | null;
}
/**
 * Alumnos (rol member) no borrados, del país, con plan en vigor y dentro del Olimpo HOY.
 * `userIds` (opcional) recorta la consulta a esos ids SIN saltear ninguna regla de visibilidad; con `[]` devuelve
 * `[]` sin consultar. Es un recorte de rendimiento: el Olimpo suma primero la semana y pide la visibilidad solo de
 * quienes sumaron (plan 04), en vez de leer a todos los alumnos activos del país en cada pedido.
 */
export async function olimpoMemberRows(
  db: DbInstance,
  ctx: TenantContext,
  input: { country: string; now?: Date; userIds?: readonly number[] },
): Promise<OlimpoMemberRow[]>;
```

`ViewerCommunityState` suma `branchTimezone: string` (la zona de la sede de quien mira, con el default del
gimnasio si no tiene sede).

`el-templo-api/src/modules/aura/olimpo-totals.ts` (nuevo):

```ts
export interface OlimpoTotal { aura: number; lastAt: number; lastId: number }
/** El constructor de la consulta, exportado para poder pedirle EXPLAIN en el test. */
export function weeklyAuraTotalsQuery(db, ctx, table: OlimpoTableDef, window: { from: Date; to: Date });
export async function weeklyAuraTotals(db, ctx, table, window): Promise<Map<number, OlimpoTotal>>;
```

`weeklyAuraTotals` sirve tal cual para un mes (solo mira `{ from, to }`; D-29). `olimpoCountryEntries(db, ctx, { country, timezone, table, period, now })` arma la ventana con `olimpoPeriodWindow(table.period, ...)` y devuelve `{ window: OlimpoPeriodWindow, members, entries }`.

Orden en `olimpoCountryEntries` (plan 04): primero `weeklyAuraTotals`, se quedan los ids con total mayor que 0,
después `olimpoMemberRows({ userIds })` y `entries` es la intersección (quien sumó y está en el Olimpo): esa
intersección es la compuerta de privacidad de la lista. `weeklyAuraTotals` devuelve a todos los que sumaron, de
cualquier país. Una consulta: `SUM(amount)`, `MAX(created_at)`, `MAX(id)` agrupado por `user_id`, con
`tenantWhere(schema.auraTransactions, ctx)`, `created_at >= from`, `created_at < to` y `table.filter()`. Usa
el índice `idx_aura_transactions_tenant_created (tenant_id, created_at)` de la migración 0368.

### `GET /api/members/aura/olimpo` (plan 04)

Query, todo opcional: `tabla` (una de `OLIMPO_TABLE_KEYS`), `sede` (`"todas"` o un id de sede en texto),
`periodo` (`"esta"` | `"pasada"`; D-29, reemplaza a `semana`). Sin parámetros: primera tabla, la sede de quien
mira (o `"todas"` si su sede no tiene lista propia) y `"esta"`. `periodo` significa lo que diga el `period` de la
tabla elegida: esta semana o la pasada, o este mes o el mes pasado.

```ts
interface OlimpoResponse {
  access: { canSee: boolean; reason: "ok" | "sin_plan" | "menor" | "oculto" };
  tables: Array<{ key: string; name: string; blurb: string; rule: string; period: "week" | "month" }>;
  scopes: Array<{ key: string; name: string; mine: boolean }>; // key: "todas" o el id de la sede
  // Los períodos de la tabla ELEGIDA, en el orden esta, pasada. `start` y `end` son "YYYY-MM-DD" de la zona de la
  // sede de quien mira y ambos están incluidos (lunes y domingo, o día 1 y último día del mes). La app no calcula fechas.
  periods: Array<{ key: "esta" | "pasada"; start: string; end: string }>;
  selected: { table: string; scope: string; period: "esta" | "pasada" } | null;
  board: {
    rows: Array<{
      rank: number;
      shared: boolean;
      repeat: boolean;
      firstName: string;
      lastInitial: string | null;
      photoUrl: string | null;
      aura: number;
      isMe: boolean;
    }>;
    cut: { more: number; aura: number } | null;
    me: {
      kind: "puesto" | "sin_aura" | "otra_sede";
      rank: number | null; // solo con "puesto"
      aura: number; // 0 si no es "puesto"
      tiedWith: number; // 0 si no es "puesto"
      branchName: string | null; // solo con "otra_sede": la sede donde suma
    } | null; // null = quien mira es del equipo
  } | null;
}
```

- Con `access.canSee === false`: `tables`, `scopes` y `periods` van vacíos, `selected` y `board` en `null`. El
  servidor no manda ningún nombre.
- `scopes`, en el orden que se dibuja: plan de una sede → su sede y "Todas las sedes"; plan de todas las
  sedes o equipo → "Todas las sedes", su sede y las demás por orden alfabético. Solo sedes activas, no
  virtuales, del país de quien mira. `name` es el nombre de la sede tal cual está guardado.
- Pedir una `sede` que no está en sus `scopes` → 403. Una `tabla` desconocida → 400 (lo corta el schema).
- Gimnasio sin `templo-gamification` → 404 del guard del módulo.
- Topes: `RATE_LIMITS.olimpo` y `RATE_LIMITS.olimpoPerUser` (mismos números que `attendees`).

### Encuentros por país (planes 05, 06 y 07)

- Columna nueva `encuentros.country` (`varchar(2) NOT NULL DEFAULT 'AR'`, como `branches.country`),
  migración 0369 con relleno. `scope_branch_ids` queda en la tabla, se escribe `[]` en las altas nuevas y
  nadie la lee para decidir nada.
- `el-templo-api/src/modules/encuentros/rules.ts`:
  `export function sameCountry(encuentroCountry: string, viewerCountry: string | null): boolean`
  (`null` = sin sede = no ve ningún encuentro, igual que hoy) y
  `export function resolveEncuentroCountry(input: { placeCountry; bodyCountry; actorCountry; actorIsOwner })`,
  que devuelve `{ ok: true, country }` o `{ ok: false, reason: "falta" | "ajeno" }`. Quien no es dueño y crea con
  el lugar (o el `country` del pedido) en un país que no es el suyo recibe "ajeno" (403).
- "Quien mira" (el alumno, su sede y su país) se lee en UN solo lugar: `loadMemberViewer(db, ctx, userId)` de
  `queries.ts` (la crea el plan 06 con un `leftJoin` a `branches`). `member-read-service.ts` y `signup-service.ts`
  la usan en lugar de sus dos `select` propios, y los planes 08 a 11 la reusan.
- Alta del admin (`POST /api/admin/encuentros`): `scopeBranchIds` deja de ser obligatorio y se ignora;
  suma `country?: "AR" | "ES"`. El país sale, en este orden: de la sede del lugar (o del horario en un
  reservable); si no hay sede, de `country` del cuerpo; si no vino, del país de quien crea
  (`request.scope.country`); si nada de eso existe, 400 "Elegí el país del encuentro.". Quien no es dueño no
  puede crear para un país distinto del suyo: ni con un `country` distinto en el pedido ni con el lugar en una
  sede de otro país (403).
- Edición: `scopeBranchIds` se acepta y se ignora. Cambiar el lugar a una sede de otro país → 400 "El lugar
  tiene que ser del mismo país del encuentro.".
- Detalle del admin: suma `country` y sigue devolviendo `scopeBranchIds` (compatibilidad con una pestaña vieja).
- Zona de la fecha: `resolveEncuentroTimezone(placeBranchId, countryTimezone, info)`: la sede del lugar; si
  no hay, la zona del país (la sede activa y no virtual de menor id de ese país); si no, la del gimnasio.
- `admin_sede`: ve un encuentro si su lugar es una de sus sedes o si es de su país (DP-12). La regla
  vive en `visibleToScope(row, scope)` de `admin-service.ts`, que reemplaza a `touchesBranches`.
- Quien mira un encuentro como alumno se lee con `loadMemberViewer(db, ctx, userId)` de `queries.ts` (plan 06;
  `{ userId, status, branchId, country }`, o `null` si no es un alumno vivo del gimnasio).
- Avisos (`push.ts`): la audiencia es "alumnos activos del país del encuentro"
  (`activeMembersInCountry(db, ctx, country)`).

### Encuentros en Ágora (planes 08 a 11)

Columna nueva `member_profiles.agora_seen_at TIMESTAMP NULL` (migración 0370, plan 08). Reparto: plan 08 =
`POST /seen` y `GET /unseen-count` (más `unseenEncuentroIds`); plan 09 = `GET /past`; plan 10 = el armado de un
encuentro por lotes (refactor, sin rutas ni cambios de respuesta); plan 11 = `GET /upcoming`.

`el-templo-api/src/modules/encuentros/rules.ts` suma `AGORA_UPCOMING_LIMIT = 30`, `AGORA_PAST_DAYS = 30`,
`AGORA_PAST_LIMIT = 5`.

| Ruta | Respuesta |
|---|---|
| `GET /api/members/encuentros/upcoming` | `{ items: Array<{ encuentro: MemberEncuentro; isNew: boolean }>; unseenCount: number }` |
| `GET /api/members/encuentros/past` | `{ items: Array<{ id: number; title: string; date: string; cover: { kind; key; url }; count: number; countKind: "anotados" \| "fueron" }> }` |
| `GET /api/members/encuentros/unseen-count` | `{ count: number }` |
| `POST /api/members/encuentros/seen` | 204, sin cuerpo |

- Próximos: todos los del país de quien mira que no empezaron, de cualquier sede, a los que puede anotarse
  (o donde ya tiene inscripción viva). Un cancelado, solo si tenía inscripción viva. Orden: fecha, hora, id.
- "Nuevo" (Propuesta 8, una sola regla para `isNew`, `unseenCount` y `count`): encuentro próximo, activo, del
  país, al que puede anotarse, creado en o después de `agora_seen_at` (sin marca: todos), y donde quien mira
  NO tiene inscripción viva ni reserva. La regla vive en una sola función:
  `unseenEncuentroIds(db, ctx, viewer, now): Promise<Set<number>>`.
- Pasados: los que empezaron en los últimos 30 días, activos, del país, hasta 5, del más reciente al más
  viejo. `countKind`: en un "Asisto", `anotados` (inscripciones `asiste`); en un reservable, `fueron` si hay
  al menos una asistencia tomada de ese horario y esa fecha (`attendance`), y si no `anotados` (las reservas).
- Quien no es alumno (equipo, cuenta borrada): `items: []`, `count: 0` y el `POST` no escribe nada.

### Aviso del lunes (plan 12)

`el-templo-api/src/modules/aura/olimpo-push.ts` (nuevo, NO en `src/jobs/`):

```ts
export const OLIMPO_NOTICE_LOCAL_TIME = "10:00";
/** Tope: pasada esta hora local esa semana no se avisa (nunca de noche, ni tras una caída del servidor). */
export const OLIMPO_NOTICE_LATEST_LOCAL_TIME = "20:00";
export const OLIMPO_NOTICE_MAX_RANK = 10;
export const OLIMPO_NOTICE_INBOX_KIND = "olimpo_semana";
export const OLIMPO_NOTICE_ROUTE = "/agora?semana=pasada&sedes=todas";
export const OLIMPO_NOTICE_SETTING_PREFIX = "olimpo.notified_week.";
/** Pura. `due` solo si en `tz` es lunes y la hora local está desde las 10:00 (incluida) hasta las 20:00 (excluida). `closedMonday` = lunes de la semana que terminó. */
export function olimpoNoticeDue(tz: string, now: Date): { due: boolean; closedMonday: string };
export async function runOlimpoWeeklyNotice(
  db: DbInstance,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  now?: Date,
): Promise<{ zones: number; queued: number }>;
```

- Paso nuevo de `runNotificationQueueTickForTenant` (`jobs/notification-cron.ts`), antes de despachar, con su
  propio `try/catch`.
- D-29: el aviso NO cambia con la tabla mensual: pide `olimpoTable("semana")` (con una guarda: su `period` tiene que ser `"week"`), llama a `olimpoCountryEntries` con `period: "pasada"` y no tiene un aviso mensual.
- Por cada par (país, zona) de las sedes activas y no virtuales: si `olimpoNoticeDue`, se lee la clave
  `olimpo.notified_week.<país>.<zona>` de `tenant_settings`. Si ya vale `closedMonday`, no hace nada más.
- Si no: calcula la lista general del país de la semana que terminó con el MISMO código de la pantalla,
  reclama la semana (escribe la clave con la condición en el `WHERE`) y recién ahí encola.
- Reciben: `olimpoTopRanks(entries, 10)`, solo los alumnos cuya sede tiene esa zona.
- Texto en `modules/notifications/types.ts`: `OLIMPO_NOTICE_COPY.weekly({ rank, aura })` →
  `{ title: "Llegaste al Olimpo", body: "Terminaste la semana en el puesto {rank} entre todas las sedes, con {aura} de Aura. Mirá cómo quedó." }`.
- Envío con `NotificationService.queueAdHocNotification`: categoría `motivacion` (DP-16), destino
  `mi_templo`, `routeOverride: OLIMPO_NOTICE_ROUTE`, `inboxKind: OLIMPO_NOTICE_INBOX_KIND`,
  `inboxRefId` = `closedMonday` como número `YYYYMMDD`.

### Admin (plan 13)

`WizardForm` pierde `scopeBranchIds` y suma `country: 'AR' | 'ES' | null`. `CreateEncuentroBody` pierde
`scopeBranchIds` y suma `country?`. Funciones puras nuevas en `utils/encuentro-wizard.ts`:
`branchCountries(branches)`, `needsCountryQuestion(form, branches)`, `encuentroCountryOf(form, ctx)`,
`countryLabel(code)`.

### App (`el-templo-app/src`, planes 14 a 20)

```ts
// types/agora.ts (nuevo): espejo exacto de las respuestas de la API
export interface UpcomingEncuentroItem { encuentro: MemberEncuentro; isNew: boolean }
export interface UpcomingEncuentrosResponse { items: UpcomingEncuentroItem[]; unseenCount: number }
export interface PastEncuentro { id; title; date; cover; count: number; countKind: 'anotados' | 'fueron' }
export type OlimpoPeriodKind = 'week' | 'month' // D-29
export type OlimpoPeriodKey = 'esta' | 'pasada' // reemplaza a OlimpoWeekKey
export interface OlimpoPeriod { key: OlimpoPeriodKey; start: string; end: string } // fechas "YYYY-MM-DD", ambas incluidas
export type OlimpoAccessReason = 'ok' | 'sin_plan' | 'menor' | 'oculto'
export interface OlimpoTable { key: string; name: string; blurb: string; rule: string; period: OlimpoPeriodKind }
export interface OlimpoScope { key: string; name: string; mine: boolean }
export interface OlimpoRow { rank; shared; repeat; firstName; lastInitial; photoUrl; aura; isMe }
export interface OlimpoMe { kind: 'puesto' | 'sin_aura' | 'otra_sede'; rank: number | null; aura: number; tiedWith: number; branchName: string | null }
export interface OlimpoBoardData { rows: OlimpoRow[]; cut: { more: number; aura: number } | null; me: OlimpoMe | null }
export interface OlimpoSelection { table: string; scope: string; period: OlimpoPeriodKey }
export interface OlimpoResponse { access; tables; scopes; periods: OlimpoPeriod[]; selected: OlimpoSelection | null; board: OlimpoBoardData | null }

// constants/agora-copy.ts (nuevo): AGORA_COPY, OLIMPO_GATE_COPY y las funciones de texto con número.
// Claves y textos: tabla "Textos de la app" del UI-SPEC, SIN `cardAura` ni `cardAuraAria`.
// D-29: lo que depende del período son FUNCIONES del tipo de período (`kind`: 'week' | 'month'), no claves de la
// semana: periodTitle(kind, key), periodGroupAria(kind), periodPrevAria(kind), periodNextAria(kind),
// periodRuleReset(kind), meNoAura(kind, key), meNoRankAria(kind), emptyPeriodTitle(kind), seeLastPeriod(kind),
// emptyLastPeriod(kind), periodAnnounce(kind, key), boardAnnounce(tabla, sede, periodo). NO existen `weekEsta`,
// `weekPasada`, `weekGroupAria`, `weekPrevAria`, `weekNextAria`, `ruleReset`, `meNoAuraEsta`, `meNoAuraPasada`,
// `meAriaSinPuesto`, `emptyWeekTitle`, `emptyWeekBody`, `seeLastWeek` ni `emptyLastWeek` del UI-SPEC.

// utils/olimpo-view.ts (nuevo, puro)
export function olimpoComboKey(sel: OlimpoSelection): string // `${table}|${scope}|${period}`
export function olimpoRowViews(board: OlimpoBoardData): OlimpoRowView[]
export function olimpoCutLine(board: OlimpoBoardData): string | null
export function olimpoMeView(me: OlimpoMe | null, kind: OlimpoPeriodKind, period: OlimpoPeriodKey): OlimpoMeView | null
export function olimpoTablesMode(count: number): 'none' | 'pair' | 'scroll' // 1, 2, 3 o más
export function rovingIndex(current: number, count: number, key: string): number | null // flechas, Inicio, Fin
export function olimpoBoardState(entry): 'loading' | 'error' | 'empty' | 'board'
export function ruleSentences(rule: string, kind: OlimpoPeriodKind): string[] // la frase de la tabla + las tres comunes (la última depende de `kind`)
export function periodBarView(kind: OlimpoPeriodKind, periods: OlimpoPeriod[] | null, selected: OlimpoPeriodKey) // título, fechas ('' si no hay periods), prev, next y aria. Mes: "diciembre de 2026"
export function skeletonRowCount(previousRows: number): number // mínimo 3
export function olimpoGateView(reason) // cartel según el motivo, o null
export function olimpoEmptyView(kind, period) // textos de la lista vacía
export function boardAnnounceText(input: { tableName; scopeName; kind; period }): string

// utils/agora-view.ts (nuevo, puro)
export function railKicker(e: MemberEncuentro, now: Date): string // relativeFutureLabel
export function pastCountView(item: PastEncuentro): { strong: string | null; text: string }
export function pastDateLine(date: string): string // longDateEs con mayúscula inicial
export function shouldMarkAgoraSeen(input: { upcomingStatus; gate; marked: boolean }): boolean

// utils/agora-deep-link.ts (nuevo, puro)
export function isAgoraPushRoute(route: string): boolean // solo "/agora" o "/agora?semana=(esta|pasada)&sedes=todas"
export const AGORA_NOTICE_TABLE = 'semana' // DP-40: el aviso del lunes es de la tabla semanal
export function parseAgoraDeepLink(query: unknown): { table: string; period: OlimpoPeriodKey; scope: 'todas' } | null

// stores/useAgoraStore.ts (nuevo, Pinia con setup, id 'agora')
//   estado: upcoming, upcomingStatus ('idle' | 'loading' | 'ok' | 'error'), past, unseenCount,
//           olimpoMeta (access, tables, scopes), olimpoPeriods (períodos por clave de tabla, D-29), selection,
//           boards (por olimpoComboKey)
//   acciones: loadUpcoming(), loadPast(), refreshEncuentro(id), refreshUnseenCount(), markSeen(),
//             loadOlimpo(partial?: Partial<OlimpoSelection>), resetOlimpo(), reset(), cleanup()
//   `resetOlimpo()` vacía selección y tablas guardadas sin tocar los encuentros: el panel lo llama al
//   montarse, así Ágora no recuerda lo elegido en la visita anterior (Propuesta 23).
//   `loadOlimpo` sin selección previa manda solo los parámetros recibidos (`tabla`, `sede`, `periodo`; el servidor elige el resto).
//   Las cargas no lanzan: devuelven 'ok' | 'error' | 'stale'. El store no loguea errores de carga
//   esperables más de una vez y no decide cuándo marcar visto: eso lo decide la página.

// utils/nav-tabs.ts: NavTabsInput suma `agoraUnseen: number`; el botón Ágora se marca también en
// '/encuentros'; navTabDot('agora') devuelve { label: agoraDotLabel(n) } si n > 0 y no se está en '/agora'.

// EncuentroCard.vue: dos props nuevas con valor por defecto,
//   context?: 'mi-templo' | 'agora' (por defecto 'mi-templo') e isNew?: boolean (por defecto false).
```

Componentes nuevos en `src/modules/agora/components/`: `AgoraEncuentrosRail.vue`, `AgoraPastEncuentros.vue`,
`OlimpoPeriodBar.vue` (antes `OlimpoWeekBar`; props `kind`, `periods`, `selected`), `OlimpoTables.vue`, `OlimpoScopes.vue`, `OlimpoRuleTip.vue`, `OlimpoBoard.vue`,
`OlimpoGate.vue`, `OlimpoPanel.vue`. Todos presentacionales (props y eventos) salvo `OlimpoPanel.vue` y
`AgoraEncuentrosRail.vue`, que hablan con el store.

Tokens nuevos en `src/css/_premium-card.scss`: `$pd-sand: #f3ede4`, `$pd-light-line-soft: #f0e8dc`,
`$pd-seg-track: #e6dccb`.

## Lecciones heredadas que siguen valiendo

- `vue-tsc` tarda entre 10 y 60 segundos en este worktree: correrlo después de CADA tarea de la app.
- Prettier parte textos largos de la plantilla en varias líneas y reformatea el espacio entre un texto y un
  componente: los tests de fuente comparan la plantilla con los espacios colapsados.
- Una regla CSS nueva con selector más específico puede pisar reglas más débiles: revisar la especificidad.
- Todo `.vue` con tokens o mixins importa `src/css/premium-card` (y `src/css/brand` si usa `$brand-*` o
  `mt-block-title`) al principio de sus estilos.
- En plantillas, los handlers van como funciones del script (las flechas inline pierden el narrowing de TS).
- Tests de store con `useAuthStore`: `vi.mock('boot/axios', ...)` además de `src/boot/axios`.
- En un pedido compartido, el `finally` que limpia estado compara `generation` o la identidad de la promesa,
  o un pedido viejo pisa al nuevo.
- La barra se arma en `MainLayout.vue` con `src/utils/nav-tabs.ts`; su red es
  `src/layouts/__tests__/main-layout-source.test.ts` más el chequeo de estilos: cualquier edición al layout
  tiene que seguir pasando los dos.
- Fixtures de encuentros: `test/encuentros/_fixtures.ts` (`seedActiveMember`, `seedMemberWithPlan`,
  `seedSchedule`, `seedBooking`, `seedEncuentro`, `seedInscripcion`, `validCreateBody`, `ownerToken`,
  `firstBranch`, `localToday`, `ENC_CTX`). `admin@test.com` es dueño. Una sede propia del test se crea en
  `beforeAll` y se borra en `afterAll` DESPUÉS de `cleanAllTestData`. Modelo de sede de España:
  `test/encuentros/consent-country.test.ts`.
- Fixtures de regalos: `test/aura/_gift-fixtures.ts` (`seedMemberWithPlan`, `seedAttendance`, `seedGift`,
  `ledgerSum`, `earnedOf`, `GIFT_CTX`). NO usar `seedGiftClass` (toma una sede inactiva).
- Un test que llama a una ruta con tope por usuario usa un `remoteAddress` propio en `inject`.
- `test/helpers.ts` L679/L682 tiene errores de tipos de antes en `tsconfig.test-check.json`: no son nuevos.

## Lecciones de la fase 221

- **Planes 02 a 04 (Olimpo, API):** ya existen `aura/olimpo-tables.ts` (`OLIMPO_TABLES`, `OLIMPO_WEEK_SOURCES`, `OLIMPO_BOARD_SIZE`), `aura/olimpo-week.ts` (`olimpoWeekWindow(tz, now, key)`), `aura/olimpo-rank.ts` (`rankOlimpo`, `olimpoTopRanks`), `aura/olimpo-totals.ts` (`weeklyAuraTotals`), `olimpoMemberRows` en `scheduling/community-service.ts`, `aura/olimpo-service.ts` y la ruta `GET /api/members/aura/olimpo` (respuesta: `access`, `tables`, `scopes`, `weeks`, `selected`, `board`; ejemplos JSON en `221-04-SUMMARY.md`; **el plan 22 (D-29) cambia `weeks` por `periods` y `selected.week` por `selected.period`, y suma `period` a cada tabla: manda el contrato de arriba**). `ENTRADAS_BASELINE` quedó en **625**. Migración 0368 aplicada; la siguiente libre es 0369.
- **Trampas vistas en 02 a 04:** un comentario con una palabra prohibida por un grep de aceptación (`NOW()`) lo rompió: no escribir en comentarios lo que los greps prohíben. Anular un regalo devuelve 204. `users.first_name` admite NULL (un alumno sin nombre no figura en el Olimpo). La primera corrida de tests después de una migración nueva tarda unos 220 segundos porque rearma la plantilla. Un mutante que no muerde puede ser equivalente: repetirlo solo y, si sigue verde, explicarlo en el SUMMARY con el motivo.
- **Planes 05 a 09 (encuentros, API):** `encuentros.country` (mig 0369) y `member_profiles.agora_seen_at` (mig 0370) ya existen; no queda migración pendiente en la fase. En `encuentros/rules.ts`: `sameCountry`, `resolveEncuentroCountry`, `EncuentroCountry`. En `encuentros/queries.ts`: `MemberViewer`, `loadMemberViewer(db, ctx, userId)`, `countryTimezone`. Rutas nuevas de alumno: `GET /api/members/encuentros/unseen-count` → `{count}`, `POST /api/members/encuentros/seen` → 204, `GET /api/members/encuentros/past` → `{items:[{id,title,date,cover{kind,key,url},count,countKind:"anotados"|"fueron"}]}`. `ENTRADAS_BASELINE` quedó en **628** (el plan 11 lo lleva a 629). `scope_branch_ids` ya no decide nada en `encuentros/` (se sigue escribiendo `[]`). Un `admin_sede` sin sedes asignadas no ve nada (guarda en `visibleToScope`).
- **Trampas vistas en 05 a 09:** los números de línea citados en los planes no coinciden con el código (se movió): buscar por nombre. `jobs/mark-no-shows.ts` pasa a `no_show` las reservas del día anterior, por eso los "fueron" de un pasado cuentan también `no_show`. `leave` rechaza la baja una vez empezado el encuentro. La primera corrida tras cada migración tardó 170 a 220 segundos.
- **Antes del plan 01 (orquestador, 2026-12-01):** se mezcló `origin/master` en la rama (`a91873c2c`). Trae la base plantilla de los tests de integración: un archivo tarda ahora entre 40 y 90 segundos (la primera corrida después de un cambio de migraciones arma la plantilla y tarda unos 4 a 5 minutos). Se sigue corriendo de a un archivo, en primer plano, con `--hookTimeout=480000` y `timeout: 600000` en la llamada de Bash. También trajo la migración 0366 (`users.can_give_aura`) y `aura/coach-gift-givers.ts` (quién da el regalo del profe): no son de esta fase, no se tocan.
- **De la fase 220.1 (ya ejecutada):** quien regala suma con `source_type = 'social'` y referencia `aura_gift_giver` (retiro `aura_gift_giver_void`); lo recibido es `aura_gift` / `aura_gift_void`. El plan 07 opcional de la 220.1 NO se ejecutó: el tope de 2 regalos por semana a la misma persona sigue vigente. `EncuentroCard.vue` ya tiene el Aura de fondo en "Asisto" y muestra como máximo 2 caras cuando hay fondo. `/me` devuelve `profilePhotoAuraAvailable`. Un `sql` en línea dentro de una consulta rompe `lint:tenant`: va en una función con la exención `tenant-safe`. La API no tiene eslint (sí prettier). Usar rutas absolutas dentro del worktree: un `cd` fallido hizo que un ejecutor escribiera en el checkout principal.

(El orquestador agrega acá una línea por plan ejecutado.)
