# Fase 222 — Reglas, contrato y lecciones para los ejecutores

Lectura obligatoria antes de ejecutar cualquier plan de la fase 222. Este documento es autosuficiente: junta las
reglas de las fases anteriores que siguen vigentes. No hace falta leer los `EJECUTORES` de otras fases.

## Fuentes, en orden

| Documento | Qué trae |
|---|---|
| `222-CONTEXT.md` | Decisiones D-01 a D-24 (bloqueadas). Mandan sobre todo lo demás |
| `222-DECISIONES-PLANIFICADOR.md` | Decisiones del planificador, citadas como "DP-n" |
| Este documento, sección "Contrato de la fase" | Nombres, firmas, claves, rutas y formas de respuesta. Si un plan y el contrato difieren, manda el contrato y se informa el desvío en el SUMMARY |
| `222-PATTERNS.md` | Análogos del código, con líneas. Referencia |
| `.planning/sketches/053-lista-por-accionables/` | Diseño elegido (variante A + "Ocultar viñetas"). Capturas `capturas/A-ver.png` y `capturas/A-ocultas.png`. No hay UI-SPEC: el sketch es el contrato visual |

## Reglas

### Dónde se trabaja

- Solo en `/home/franco/projects/et-222-accionables`, rama `feat/222-accionables`. No se cambia ni se crea rama.
- NUNCA escribir ni commitear en `/home/franco/projects/el-templo` (el checkout principal, compartido) ni en
  ningún otro worktree. De ahí solo se LEE el binario de `vue-tsc`.
- Los `node_modules` del worktree (raíz, api, admin, app) son enlaces al checkout principal: se usan para leer y
  correr binarios, nunca para instalar.
- Los planes corren de a uno, en secuencia (01 → 08): comparten el worktree.
- Antes de escribir un archivo, comprobar con `pwd` que se está dentro del worktree. Un `cd` que falla deja al
  comando siguiente escribiendo en otro lado (pasó en la fase 220.1).

### Lo que no se hace

- No se instala ni se actualiza ninguna dependencia (`pnpm add`, `pnpm install`, `npm install`, `npx` de un
  paquete que no esté ya en `node_modules`). No se toca ningún `package.json` ni lockfile.
- Sin push. Sin SSH. Sin tocar producción. Sin cambiar la versión de la app.
- PROHIBIDO `pnpm db:migrate`, `pnpm db:push`, `pnpm db:generate` y cualquier `drizzle-kit`. La migración 0375 se
  escribe a mano; la base de los tests la aplica sola.
- No se toca `el-templo-app/` (D-24) ni `el-templo-web/`. No se toca ningún archivo de
  `el-templo-api/src/modules/aura/` (D-23).
- No se registra ninguna lesión ni se agrega ninguna pregunta al registro del día (D-08).
- No se borra ningún campo de las respuestas de la API (`seniority`, `birthdayLabel`, `anniversaryLabel`,
  `checkIn` se quedan; DP-15). No se borra `CheckInChips.vue` (lo usa `RegistrosDelDiaCard.vue`).
- No se cambia `CHECKIN_ROSTER_ROLES` (lo fija `rbac-sets.test.ts`).
- No se commitea ningún documento fuera de `.planning/phases/222-accionables-para-el-profe/`.

### Código

- Sin `any` (usar `unknown` y acotar). `catch (err: unknown)` con `err instanceof Error`.
- Logging: en la API el logger de Fastify (`request.log`, `fastify.log`, o el `FastifyBaseLogger` que reciba la
  función). En el admin `createLogger('Nombre')` de `src/utils/logger`. Nunca `console.*`.
- API: `lint:tenant` exige `tenantWhere(tabla, ctx)` literal DENTRO de cada `.where(...)` y del `ON` de cada
  `join`; una variable compartida no cuenta. Escrituras con `tenantValues(ctx, {...})`. Un `sql` crudo en línea
  dentro de una consulta rompe el lint: va en una función con la exención `/* tenant-safe: motivo */` o se
  evita. `tenants` se filtra por su PK (`eq(schema.tenants.id, ctx.tenantId)`), como
  `communications/novedades-push.ts`.
- API: Fastify descarta de la respuesta todo campo que no esté declarado en el schema de la ruta. El campo
  `accionables` se declara en las dos rutas del diálogo. (`GET /api/auth/me` no tiene schema de respuesta.)
- API: las fechas de días son strings `YYYY-MM-DD`; se comparan como strings y la diferencia de días se calcula
  parseando con `T00:00:00Z` (UTC), nunca con la zona del servidor.
- Admin: los archivos de lógica pura nuevos (`src/utils/accionables-*.ts`) y sus tests importan SOLO con rutas
  relativas (nada de `src/...`), para que corran con el vitest de la API (DP-17).
- Admin: estilos con `<style scoped>` de CSS plano (sin `lang="scss"`), así no hace falta compilar SCSS.
- Paleta cálida, sin azul. Sin CDN. Las sedes se nombran por calle. Nunca la palabra "ranking".
- Los textos por defecto de D-11 se copian letra por letra (comillas rectas en "El comienzo", espacio normal en
  "100 %"). El test de textos los compara contra el CONTEXT.

### Tests

- **Unit de la API** (funciones puras, sin base): `el-templo-api/test/unit/*.test.ts`, menos de 1 s por archivo.
  Se corren siempre.
- **Admin** (funciones puras): `el-templo-admin/src/utils/__tests__/*.test.ts`, con la primera línea de import
  de vitest precedida por `// @ts-expect-error TS2307 vitest no está instalado en el admin` (convención de
  `coach-gift-view.test.ts`, para no sumar errores a `vue-tsc`). Se corren con el vitest de la API (tabla de
  comandos).
- **Integración de la API**: contra MySQL real, UN archivo por vez, en primer plano, con `--hookTimeout=480000`
  y la herramienta Bash con `timeout: 600000`. Cada archivo tarda entre 3 y 7 minutos. **Como mucho UN archivo
  de integración por tarea**: el que la tarea crea o toca y nombra su `verify`, una vez al final (y una más si
  hubo que arreglar algo, más las corridas de mutación que pida el plan). Los demás archivos de integración que
  la tarea toque o pueda afectar (ISO-01, migraciones viejas, regresiones) quedan para CI. Si la base de test
  local falla (tiempo, conexión, provisión): se anota "queda para CI" en el SUMMARY y se sigue; se valida en
  CI. NUNCA `pnpm test` ni la suite completa. El typecheck sí se corre siempre.
- PROHIBIDO `run_in_background`. PROHIBIDO esperar con loops de `pgrep` o `sleep`. Nunca dos vitest a la vez. Si
  la herramienta pasa un comando a segundo plano por su cuenta, no relanzar: esperar el aviso.
- Toda salida redirigida a un archivo va al scratchpad de la sesión, nunca al repo ni al home.
- Nunca ids de `users` fijos: siempre los que devuelven los helpers (`createStaffUser`, `registerUser`, inserts
  con `insertId`). Las consultas directas del test a tablas con tenancy llevan `tenantWhere(tabla, { tenantId: TENANT_TEMPLO })`.
- Fechas en integración: relativas al día de hoy en la sede (`todayInTz("America/Argentina/Buenos_Aires")` de
  `src/modules/shared/date-utils` y `addDays`), nunca una fecha fija: la vista futura depende del reloj. En unit,
  fechas fijas sí (las funciones reciben la fecha de referencia).
- `tenant_settings` no se limpia con `cleanAllTestData`: el test que escribe una clave `accionables.text.*` la
  borra en su `afterEach`.
- **Tests honestos:** cada test tiene que fallar si se rompe la regla que cubre. Se hacen las mutaciones que pide
  el plan: se ve el rojo y se vuelve atrás. El SUMMARY anota cada mutación y su resultado.
- **Cómo se revierte una mutación:** ANTES de mutar, `cp archivo <scratchpad>/archivo.bak`; después de ver el
  rojo, `cp <scratchpad>/archivo.bak archivo`. NUNCA `git checkout --`, `git restore` ni `git stash`.
- Las mutaciones se hacen sobre los tests unit y del admin (rápidos). Sobre integración, solo las que el plan
  pide, y varias juntas en una corrida si rompen casos distintos. **Excepción: una mutación que saca un
  `tenantWhere` se corre SOLA** (un solo archivo de test, en primer plano, sin otra mutación aplicada ni otra
  corrida de vitest en paralelo), para que el rojo del aislamiento no se confunda con otro.

### Git

- `git add` SIEMPRE con rutas explícitas. Nunca `git add -A` ni `git add .`.
- Prettier sobre los archivos tocados ANTES de `git add` y antes de los greps de aceptación.
- La migración `.sql` y el cambio del schema `.ts` van en el MISMO commit.
- Mensajes: `feat(222-NN): ...`, `test(222-NN): ...`, `docs(222-NN): ...`, en español. **Todo mensaje de commit
  termina con esta línea, después de una línea en blanco:**
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- Si el commit falla por lint-staged: se arregla y se hace un commit NUEVO. Nunca `--amend`.
- Cada comando `git` en su propia llamada a Bash.
- Los ejecutores commitean código y, de documentos, SOLO su `222-NN-SUMMARY.md` (y el plan 08, `222-UAT.md`).

### Dudas

- Se resuelven con la opción más conservadora, se anotan en el SUMMARY y se sigue. No se frena la cadena ni se
  usa una pregunta bloqueante.

## Comandos de verificación

Cada comando en su propia llamada a Bash. El directorio se reinicia entre llamadas: `cd` explícito siempre.

| Qué | Comando | Criterio |
| --- | --- | --- |
| API typecheck | `cd /home/franco/projects/et-222-accionables && el-templo-api/node_modules/.bin/tsc --noEmit -p el-templo-api/tsconfig.json` | 0 errores |
| API tenancy | `cd /home/franco/projects/et-222-accionables && timeout 200 pnpm --dir el-templo-api lint:tenant 2>&1 \| grep -E "DISCREPANCIAS\|podrid\|unlisted"` | `DISCREPANCIAS: 0` |
| API tipos de los tests | `cd /home/franco/projects/et-222-accionables && NODE_OPTIONS=--max-old-space-size=8192 timeout 500 el-templo-api/node_modules/.bin/tsc --noEmit -p el-templo-api/tsconfig.test-check.json 2>&1 \| grep -E '<archivos de test tocados>'` | sin líneas. Comprobar que el comando terminó (sin `grep` ver la cola): un grep vacío por falta de memoria es un falso verde |
| API unit | `cd /home/franco/projects/et-222-accionables/el-templo-api && timeout 300 node_modules/.bin/vitest run --config vitest.config.unit.ts test/unit/<archivo>.test.ts` | verde |
| API integración | `cd /home/franco/projects/et-222-accionables/el-templo-api && timeout 590 node_modules/.bin/vitest run <un archivo> --hookTimeout=480000` (Bash con `timeout: 600000`) | verde |
| API formato | `cd /home/franco/projects/et-222-accionables/el-templo-api && node_modules/.bin/prettier --write <archivos tocados>` | antes de `git add` |
| Admin test | `cd /home/franco/projects/et-222-accionables/el-templo-admin && timeout 120 ../el-templo-api/node_modules/.bin/vitest run src/utils/__tests__/<archivo>.test.ts --root . --environment node` | verde |
| Admin typecheck | `cd /home/franco/projects/et-222-accionables/el-templo-admin && timeout 420 /home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json > <scratchpad>/admin-tsc.txt 2>&1; grep -E '<rutas de los archivos tocados, relativas a el-templo-admin>' <scratchpad>/admin-tsc.txt` | sin líneas. El comando sale con 2 porque hay 39 errores de base en otros archivos (tests de stores y utils viejos): es normal. Comprobar que el archivo del scratchpad tiene contenido |
| Admin lint | `cd /home/franco/projects/et-222-accionables/el-templo-admin && node_modules/.bin/eslint <archivos tocados>` | 0 errores |
| Admin formato | `cd /home/franco/projects/et-222-accionables/el-templo-admin && node_modules/.bin/prettier --write <archivos tocados>` | antes de `git add` |

Notas:

- La CI NO typechequea el admin: el `vue-tsc` local es el único control. Al planificar (2026-12-03), ninguno de
  los archivos del admin que toca la fase tenía errores, así que el criterio es "cero líneas de los archivos
  tocados".
- La API no tiene eslint: los imports que quedan sin uso se buscan a mano (`grep` del nombre importado).
- El vitest de la API corriendo tests del admin deja caché en `el-templo-admin/node_modules/.vite*` (enlace al
  checkout principal, ignorado por git). Es esperado.

## Contrato de la fase

Una sola fuente de verdad para los nombres. Rutas relativas a la raíz del worktree.

### API — `el-templo-api/src/modules/accionables/`

`types.ts` (plan 01):

```ts
export const ACCIONABLE_GROUP_KEYS = ["prueba", "celebrar", "nuevo", "vuelve", "molestia"] as const // D-02
export type AccionableGroupKey = (typeof ACCIONABLE_GROUP_KEYS)[number]
export interface AccionableBullet { lead: string; body: string } // se dibuja "<strong>lead</strong>, body" (DP-12)
export interface AccionableText { context: string; bullets: AccionableBullet[] } // siempre 3 viñetas
export interface AccionableGroupMember { memberId: number; detail: string | null }
export interface AccionableGroupView {
  key: AccionableGroupKey; title: string; context: string; bullets: AccionableBullet[]
  members: AccionableGroupMember[] // nunca vacío: los grupos vacíos no se mandan
}
export interface AccionablesView { groups: AccionableGroupView[] } // en el orden de D-02
export interface AccionableTextItem {
  key: AccionableGroupKey; title: string
  text: AccionableText // vigente, con el nombre del gimnasio ya puesto
  defaultText: AccionableText // el de D-11, con el nombre ya puesto
  isCustom: boolean // true = hay fila en tenant_settings
}
export interface AccionableQuestionnaire {
  ageRange: string | null; trainingBackground: string | null
  painPoint: string | null; trainingFrequency: string | null
}
export interface AccionableCheckInRow {
  date: string; questionType: "energy" | "sleep" | "soreness"; value: string; bodyArea: string | null
}
export interface AccionableMemberFacts {
  memberId: number
  isTrial: boolean // la reserva de ESTA clase es is_trial
  dateOfBirth: string | null // YYYY-MM-DD
  createdAt: string | null // YYYY-MM-DD (toUtcDateStr de users.createdAt)
  questionnaire: AccionableQuestionnaire | null
  priorTrialCount: number // reservas is_trial anteriores a la clase, no canceladas (DP-7)
  firstStartDate: string | null // DP-5: menor entre primera paga y primera asistencia Wellhub
  classesSinceStart: number // asistencias en [firstStartDate, classDate) sin las de prueba (DP-5)
  previousAttendanceDate: string | null // MAX(session_date) < classDate
  checkInRows: AccionableCheckInRow[] | null // null = el rol no ve el registro (D-04); ventana de DP-3
}
export interface AccionablesContext {
  classDate: string
  referenceDate: string // min(classDate, hoy en la sede) (DP-3)
  isClassToday: boolean // classDate === hoy
  isFutureClass: boolean // classDate > hoy
  gymName: string
}
```

`texts.ts` (plan 01): `ACCIONABLE_GROUP_TITLES` (`prueba` "Sesión de prueba", `celebrar` "Para celebrar",
`nuevo` "Nuevo", `vuelve` "Vuelve tras ausencia", `molestia` "Molestia o mal día"), `GYM_PLACEHOLDER = "{gimnasio}"`,
`GYM_NAME_FALLBACK = "el gimnasio"`, `DEFAULT_ACCIONABLE_TEXTS: Record<AccionableGroupKey, AccionableText>` (D-11
letra por letra, con `{gimnasio}` en los tres lugares de DP-10), `ACCIONABLE_TEXT_LIMITS = { context: 160, lead: 40, body: 280, bullets: 3 } as const`,
`isAccionableGroupKey(v: unknown): v is AccionableGroupKey`, `normalizeAccionableText(input: unknown): AccionableText | null`
(recorta espacios; null si la forma, la cantidad de viñetas o algún largo no cumplen, o si algún campo queda vacío),
`resolveGymName(text: AccionableText, gymName: string): AccionableText` (reemplaza TODAS las apariciones de
`{gimnasio}` en contexto y viñetas; nombre vacío → `GYM_NAME_FALLBACK`).

`rules.ts` (plan 01), puras:

```ts
export function daysBetween(from: string, to: string): number // to - from en días (UTC)
export function ordinalFem(n: number): string // 3 -> "3.ª"
export function ageOn(dateOfBirth: string | null, date: string): number | null // edad cumplida a esa fecha
export function pruebaDetail(f: AccionableMemberFacts, c: AccionablesContext): string | null // solo si f.isTrial
export function celebrarDetail(f: AccionableMemberFacts, c: AccionablesContext): string | null // null = no entra
export function nuevoDetail(f: AccionableMemberFacts, c: AccionablesContext): string | null // null = no entra
export function vuelveDetail(f: AccionableMemberFacts, c: AccionablesContext): string | null // null = no entra
export function molestiaDetail(f: AccionableMemberFacts, c: AccionablesContext): string | null // null = no entra
export function firstStartDateOf(firstPaidDate: string | null, firstWellhubDate: string | null): string | null
//   DP-5 / D-06 opción A de Franco: la MENOR de las dos (o la que haya). La usa facts.ts (plan 04)
export function classifyAccionables(
  facts: AccionableMemberFacts[], // en el orden del roster
  c: AccionablesContext,
  texts: Record<AccionableGroupKey, AccionableText>, // ya resueltos con el nombre del gimnasio
): AccionablesView
```

Reglas (D-05 a D-10, DP-3 a DP-7, textos de DP-6):

| Grupo | Entra si | Dato |
|---|---|---|
| prueba | `isTrial` | partes que haya: edad (`ageOn`; sin fecha de nacimiento, el texto de `ageRange`), `"{n}.ª prueba"` con n = `priorTrialCount + 1` si `priorTrialCount >= 1`, y los textos de `trainingBackground`, `painPoint` (sin `nada`) y `trainingFrequency` de DP-6. Sin ninguna parte: `null` (igual entra) |
| celebrar | `ageOnBirthday(dateOfBirth, classDate) !== null` o `milestoneInWindow(createdAt, previousAttendanceDate ?? createdAt, classDate) !== null` (helpers de `shared/birthdays.ts` y `shared/tenure-milestones.ts`, regla de hoy sin cambios, D-10) | `"🎂 cumple {edad} hoy"` si `isClassToday`, si no `"🎂 cumple {edad}"`; `"🎉 {milestone.label} en {gymName}"`; las dos unidas con " · " |
| nuevo | `firstStartDate !== null`, `firstStartDate <= classDate` y `daysBetween(firstStartDate, classDate) + 1 <= 30` | `"día {d} · {ordinalFem(classesSinceStart + 1)} clase"` |
| vuelve | `previousAttendanceDate !== null` y `daysBetween(previousAttendanceDate, classDate) >= 14` | `"volvió después de {n} días"`; si `isFutureClass`, `"vuelve después de {n} días"` |
| molestia | `checkInRows !== null` y (a) si `classDate === referenceDate`: alguna fila del día `classDate` con energía `bajo`, sueño `mal` o molestia `moderada`; o (b) la última fila `soreness` = `moderada` de la ventana no tiene después (fecha mayor) una `soreness` = `ninguna` | partes de (a): `"poca energía (hoy)"`, `"durmió mal (hoy)"`, `"molestia moderada{zona} (hoy)"`; si no hubo molestia en (a), la de (b): `"molestia moderada{zona} ({cuándo})"` con cuándo = `hoy` (0), `ayer` (1) o `hace N días`, contado hasta `referenceDate`. Zona: `" en {area}"`; `general` → `" general"`; sin zona → `""`. En la vista de un día pasado, "(hoy)" se lee "ese día": se acepta igual |

`classifyAccionables` arma los 5 grupos en el orden de `ACCIONABLE_GROUP_KEYS`, con los alumnos en el orden de
`facts`, y deja afuera los grupos vacíos. Un alumno puede estar en varios grupos (D-01).

`settings.ts` (plan 02):

```ts
export const ACCIONABLE_TEXT_SETTING_PREFIX = "accionables.text."
export function accionableTextSettingKey(key: AccionableGroupKey): string // "accionables.text.prueba"
export async function loadGymName(db, ctx): Promise<string> // tenants.name o GYM_NAME_FALLBACK
export async function loadAccionableTexts(db, ctx, log?): Promise<{
  gymName: string
  texts: Record<AccionableGroupKey, AccionableText> // resueltos con el nombre
  isCustom: Record<AccionableGroupKey, boolean>
}> // UNA consulta a tenant_settings (inArray de las 5 claves) + una a tenants. JSON roto o inválido → original + log.warn
export async function listAccionableTextItems(db, ctx, log?): Promise<AccionableTextItem[]> // 5, orden D-02
export async function saveAccionableText(db, ctx, key: AccionableGroupKey, input: unknown): Promise<void>
//   normalizeAccionableText; null → BadRequestError("Texto inválido: ...") sin tocar la base; si no, upsert del JSON
export async function resetAccionableText(db, ctx, key: AccionableGroupKey): Promise<void> // borra la fila
```

`routes.ts` (planes 02 y 03): plugin `accionablesAdminRoutes`, registrado en `el-templo-api/src/app.ts` con
`prefix: "/api/admin/attendance/accionables"`, justo después de `attendanceAdminRoutes`. Hook `onRequest`:
`fastify.authenticate`, `if (reply.sent) return`, rol en `ATTENDANCE_ROLES` o 403, `attachCountryScope`.

| Ruta | Roles | Cuerpo | Respuesta 200 |
|---|---|---|---|
| `GET /api/admin/attendance/accionables/texts` | `ADMIN_ROLES` (resto 403) | — | `{ groups: AccionableTextItem[] }` |
| `PUT /api/admin/attendance/accionables/texts/:groupKey` | `ADMIN_ROLES` | `AccionableText` (schema con `additionalProperties: false`, 3 viñetas, largos de `ACCIONABLE_TEXT_LIMITS`) | `AccionableTextItem` |
| `DELETE /api/admin/attendance/accionables/texts/:groupKey` | `ADMIN_ROLES` | — | `AccionableTextItem` (el original) |
| `PUT /api/admin/attendance/accionables/preference` | todo `ATTENDANCE_ROLES` | `{ hideBullets: boolean }` | `{ hideBullets: boolean }` |

`:groupKey` fuera de las 5 claves → 400 (enum en el schema de params).

`schemas.ts`: los schemas de esas rutas y `accionablesViewSchema` (plan 05), el objeto
`{ groups: [{ key (enum), title, context, bullets: [{ lead, body }], members: [{ memberId, detail: string|null }] }] }`
que se declara como `accionables` en las respuestas de las dos rutas del diálogo.

`facts.ts` (plan 04):

```ts
export interface AccionableRosterEntry {
  memberId: number; isTrial: boolean; dateOfBirth: string | null
  createdAt: Date | string | null; questionnaire: AccionableQuestionnaire | null
}
export async function loadScheduleToday(db, ctx, scheduleId: number): Promise<string>
//   hoy en la zona de la sede del horario (todayInTz); horario no encontrado → DEFAULT_TENANT_TIMEZONE
export async function loadPreviousAttendanceDates(db, ctx, memberIds: number[], classDate: string): Promise<Map<number, string>>
export async function loadAccionableFacts(db, ctx, input: {
  classDate: string; referenceDate: string; includeCheckIns: boolean
  roster: AccionableRosterEntry[]; previousAttendance?: Map<number, string>
}): Promise<AccionableMemberFacts[]> // en el orden de input.roster, todo en lote (sin N+1)
```

`build.ts` (plan 04):

```ts
export async function buildAccionables(db, ctx, input: {
  classDate: string; today: string; includeCheckIns: boolean
  roster: AccionableRosterEntry[]; previousAttendance?: Map<number, string>
}, log?: FastifyBaseLogger): Promise<AccionablesView>
// referenceDate = min(classDate, today); roster vacío → { groups: [] } sin consultas
```

Respuestas de las rutas del diálogo (plan 05): `GET /api/admin/attendance/slot/:scheduleId/:date` y
`GET /api/admin/scheduling/schedules/:scheduleId/detail` suman `accionables: AccionablesView` (siempre presente).
Las dos calculan `includeCheckIns` con `CHECKIN_ROSTER_ROLES` (D-04, DP-8).

`GET /api/auth/me` (plan 03): suma `accionablesHideBullets: boolean`.

Migración (plan 03): `el-templo-api/src/db/migrations/0375_users_accionables_hide_bullets.sql`, columna
`users.accionables_hide_bullets boolean NOT NULL DEFAULT false AFTER can_give_aura`. Schema:
`accionablesHideBullets: boolean("accionables_hide_bullets").notNull().default(false)` en `db/schema/users.ts`.

### Admin — `el-templo-admin/src/`

- `types/accionables.ts` (plan 06): espejo de `AccionableGroupKey`, `AccionableBullet`, `AccionableText`,
  `AccionableGroupMember`, `AccionableGroupView`, `AccionablesView`, `AccionableTextItem`, y
  `ACCIONABLE_TEXT_LIMITS` (mismos valores que la API).
- `types/scheduling.ts`: `SlotDetailView.accionables?: AccionablesView | null`. `types/admin.ts`:
  `AdminUser.accionablesHideBullets?: boolean`. `composables/useAttendanceApi.ts`: el tipo de respuesta de
  `getSlotAttendance` suma `accionables?: AccionablesView | null`.
- `composables/useAccionablesApi.ts` (plan 06): `listTexts(): Promise<AccionableTextItem[]>`,
  `saveText(key, text): Promise<AccionableTextItem>`, `resetText(key): Promise<AccionableTextItem>`,
  `saveHideBullets(hide: boolean): Promise<boolean>`. Rutas relativas a `api` (`/admin/attendance/accionables/...`).
- `utils/accionables-view.ts` (plan 06), puro:

```ts
export type RosterBlockKey = AccionableGroupKey | 'resto'
export const RESTO_TITLE = 'El resto'
export const ACCIONABLE_GROUP_STYLE: Record<RosterBlockKey, { icon: string; color: string; tint: string }>
//   prueba waving_hand #c98a1b #fbf1dd · celebrar celebration #b8901f #faf4df · nuevo person_add #96593a #f6ece4
//   vuelve replay #6b7f5a #eef2ea · molestia healing #b34a4a #fbeceb · resto group #9e9e9e #f5f5f5 (D-17)
export interface RosterBlock<T> {
  key: RosterBlockKey; title: string; context: string; bullets: AccionableBullet[]
  rows: Array<{ row: T; detail: string | null }>
}
export function buildRosterBlocks<T extends { memberId: number }>(
  view: AccionablesView | null | undefined, rows: T[],
): RosterBlock<T>[] // grupos de la API (solo los alumnos presentes en rows) + "El resto" (rows sin grupo, en su orden); sin bloques vacíos
export function isInGroup(view: AccionablesView | null | undefined, key: AccionableGroupKey, memberId: number): boolean
export function rosterRowKey(blockKey: RosterBlockKey, memberId: number, suffix: string | number): string
export function bulletsToggleLabel(hidden: boolean): string // 'Mostrar viñetas' | 'Ocultar viñetas'
export function bulletsToggleIcon(hidden: boolean): string // 'visibility' | 'visibility_off'
export function hasActionableGroups<T>(blocks: RosterBlock<T>[]): boolean // algún bloque que no sea 'resto'
```

- `components/scheduling/AccionableGroup.vue` (plan 06): props `blockKey`, `title`, `count`, `context`,
  `bullets`, `hideBullets`; slot por defecto para las filas. Banda de color a la izquierda, encabezado con
  ícono, título y contador, línea de contexto y viñetas (`<strong>lead</strong>, body`). `hideBullets` oculta
  solo la lista. "El resto" va gris y sin contexto ni viñetas.
- `components/scheduling/MemberTags.vue` (plan 07): sin antigüedad; prop nueva `hideSegment?: boolean`.
- `utils/accionables-texts-form.ts`, `components/settings/AccionableTextEditor.vue`,
  `pages/AccionablesTextosPage.vue`, ruta `configuracion/accionables` y el ítem "Accionables del profe" del menú
  (plan 08).

## Lecciones heredadas que siguen valiendo

- La llamada de Bash que corre un test de integración lleva `timeout: 600000` explícito; sin eso, a los 180 s la
  herramienta lo pasa sola a segundo plano.
- `lint:tenant` se corre después de cada tarea que toque consultas. Un `sql` en línea dentro de una consulta lo
  rompe (`DISCREPANCIAS: 1`).
- Si `lint:tenant` dice que una entrada de `el-templo-api/tenant-lint-allowlist.json` quedó podrida por deuda
  pagada, se borra SOLO esa entrada (el ratchet permite bajar, nunca subir).
- Fastify descarta lo no declarado en el schema de respuesta: un test que lee el campo nuevo por HTTP lo
  descubre; un test que llama al servicio directo, no.
- Un `ne(columna, valor)` de Drizzle descarta las filas donde la columna es NULL.
- Prettier parte textos largos de la plantilla en varias líneas: los greps sobre `.vue` buscan fragmentos
  cortos.
- Cuando un criterio es un `grep` sobre el archivo entero, revisar también los comentarios: un comentario que
  nombra lo prohibido rompe el grep.
- Una mutación combinada puede enmascarar un caso: si una no muerde, repetirla sola.
- Se agregó una ruta: subir `ENTRADAS_BASELINE` en `el-templo-api/test/tenancy/iso-01-manifiesto.test.ts` (y el
  título del `it` si lo nombra), sumar la línea de historial en el comentario del archivo y la entrada en
  `el-templo-api/test/tenant-manifest.ts`. `iso-01-manifiesto.test.ts` queda para CI (regla de un archivo de
  integración por tarea); antes del commit, chequeo mecánico con `grep` de las entradas nuevas del manifiesto y
  de la línea de historial.

## Lecciones de la fase 222

(El orquestador agrega acá una línea por plan ejecutado.)
