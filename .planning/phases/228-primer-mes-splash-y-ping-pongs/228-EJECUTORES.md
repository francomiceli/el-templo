# Phase 228 — Reglas para ejecutores y bitácora de la cadena

Lo lee cada `gsd-executor` (modelo sonnet) ANTES de su plan. El orquestador lo actualiza después de cada plan con las lecciones nuevas.

## Cómo corre la cadena (orquestador)

- Encargo de Franco (15-12): ejecutar la fase entera de forma autónoma, sin preguntas bloqueantes y SIN PUSH.
- Un plan por vez, en orden de ID (228-01 … 228-29). Los ejecutores comparten el worktree: nunca dos a la vez.
- Después de cada plan el orquestador verifica: worktree limpio (`git status --short`), commits solo de ese plan, que exista `228-NN-SUMMARY.md`, y lee del SUMMARY el resultado real de los tests. Si un plan deja algo roto, se arregla antes de lanzar el siguiente.
- Precondición del 228-25: `228-DATOS-PROD.md` ya está en la carpeta.

## Dónde

Worktree `/home/franco/projects/et-primer-mes`, rama `feat/primer-mes`. Nunca `/home/franco/projects/el-templo` ni otro worktree. Cada comando empieza con `cd /home/franco/projects/et-primer-mes &&` (el shell vuelve solo a otra carpeta entre comandos).

## Reglas duras

1. **No romper la entrada.** Antes de terminar, corré los archivos de caracterización que tu plan pueda afectar y tienen que pasar: API `test/entrada/puertas-de-entrada.test.ts` y `test/entrada/contrato-app-vieja.test.ts`; app `test/puertas-de-entrada.test.ts`, `test/puertas-de-entrada-arranque.test.ts`, `test/puertas-de-entrada-deep-link.test.ts`. A esos archivos solo se les agregan casos. Si tu plan te obliga a cambiar una afirmación existente: frená, no la cambies, y reportalo en el SUMMARY.
2. **Tests en primer plano**, con timeout amplio (hasta 600000 ms). PROHIBIDO `run_in_background`, PROHIBIDO esperar con bucles de `pgrep` o `sleep`. Nunca dos vitest a la vez.
   - API: `cd el-templo-api && ./node_modules/.bin/vitest run <archivo>`, de a un archivo (unos 45 s cada uno). Nunca la suite entera.
   - App: `cd el-templo-app && ./node_modules/.bin/vitest run [archivo]`. La suite entera se puede (es rápida, sin base de datos). Estado base del 15-12: 6.089 de 6.091 (las 2 fallas son `test/level-display.test.ts`; las arregla el plan 228-01).
3. **Sin dependencias nuevas.** Prohibido `pnpm add`, `npm install`, `npx` (baja paquetes). Solo binarios que ya existen en `node_modules/.bin/`. Si falta una herramienta, no la instales: reportalo.
4. **Chequeo de tipos.** API: `cd el-templo-api && ./node_modules/.bin/tsc --noEmit -p .`. App: `bash /home/franco/projects/et-primer-mes/.planning/phases/228-primer-mes-splash-y-ping-pongs/typecheck-app.sh` (envuelve `/home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json`, porque la app no tiene `vue-tsc` propio). Criterio único: **0 errores nuevos contra `228-TYPECHECK-BASE-app.txt`** (la base la genera 228-01 una sola vez con `--base`; nadie más la rehace; hay errores previos ajenos, así que nunca se exige «sale con 0» del `vue-tsc` crudo). Admin: sin typecheck (no hay binario válido), solo sus tests. Si el script sale 3 (falta el binario), no instales nada: dejá constancia en el SUMMARY (el CI no typechequea los frontends).
5. **Código.** TypeScript sin `any` (usar `unknown` + narrowing; `catch (err: unknown)`). Sin `console.*` (API: `request.log` / `app.log`; frontends: `createLogger()`). En tests: sin ids de `users` fijos, sin fechas fijas, zona horaria de la sede y no UTC.
6. **Base de datos.** Migraciones a mano, con el número que dice el plan, junto al schema en el mismo commit, sin `;` dentro de comentarios SQL, sin datos de prueba. Nunca `drizzle-kit migrate` ni `db:push`.
7. **Git.** `git add` por ruta explícita (nunca `-A` ni `.`): el árbol tiene archivos sin seguimiento que no se deben commitear. Commits chicos, en español, en `feat/primer-mes`, terminados con `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Si falla el pre-commit, arreglá y hacé un commit NUEVO (no `--amend`). SIN PUSH. Sin bump de versión. No toques `.planning/STATE.md` ni `.planning/ROADMAP.md` (los lleva el orquestador).
8. **No preguntes.** Ante una duda, tomá la opción recomendada del plan (o la más conservadora para la entrada del alumno), seguí, y anotala en el SUMMARY bajo «Decisiones tomadas».
9. **Nombres.** Los de `228-PLAN-OUTLINE.md` y los de tu plan son finales. Si un plan anterior dejó un nombre distinto en el código, usá el que está en el código y anotalo.
10. **Textos para el alumno.** Solo desde `camino-content.ts`. Lo que no venga de un HTML aprobado va listado como `[BORRADOR]` en el SUMMARY.
11. **Nada remoto.** Sin SSH, sin push, sin llamadas a servicios externos.
12. **SUMMARY.** Al terminar escribí y commiteá `228-NN-SUMMARY.md` en la carpeta de la fase: qué se hizo, archivos, cada comando de test con su resultado real (pasados / fallados), desvíos del plan, decisiones tomadas, y lo que queda para Franco. No inventes resultados: si algo no corrió, decilo.

## Qué devolver al orquestador

Máximo 12 líneas: estado (`COMPLETO` / `COMPLETO CON DESVÍOS` / `BLOQUEADO`), commits (hash corto + mensaje), tests corridos con sus totales, desvíos y bloqueos. Nada más.

## Lecciones acumuladas de la cadena

(El orquestador agrega acá lo que cada plan enseña al siguiente.)

- Antes de la cadena: los tests de caracterización se escribieron con un `tsconfig` temporal porque los `tsconfig` de las dos apps solo incluyen `src/`.
- La base de tests local funciona a la primera; si el aprovisionamiento falla, reintentar UNA vez.
- 228-01: la suite de la app pasa entera (6.094). Typecheck de la app: `bash .planning/phases/228-primer-mes-splash-y-ping-pongs/typecheck-app.sh` (9 errores previos en la base; el criterio es «0 nuevos»).
- 228-02: de los navegadores solo anda el motor B (Chrome de Windows sin ventana), y el guion de recorridos con ese motor quedó SIN DEPURAR (no devuelve el resultado). Ver `228-NAVEGADOR.md`. Los planes con recorridos o capturas (14, 18, 20, 28): intentá como mucho 2 corridas; si no sale, dejá los scripts, anotá «no corrido: falta navegador» y seguí. Nunca instales un navegador. Nunca esperes con bucles de `pgrep` ni dejes `chrome.exe` o servidores colgados.

- 228-14 (CORRIGE la lección de 228-02): el Chrome de Windows sin ventana SÍ sirve para capturas y recorridos. El guion de 228-02 no devolvía resultado porque el servidor de la API simulada y `execFileSync` (que lanza Chrome) vivían en el mismo proceso y el servidor se congelaba; con `execFile` asíncrono anda. Método que funcionó: los scripts de captura de 228-14 (ver `228-14-SUMMARY.md`). Las 51 capturas del reproductor coinciden con las aprobadas (peor caso 0,31 %). Ojo con Quasar: pisa `letter-spacing` en los `h2` (`.q-title`).

- Recorridos de puertas (228-02, retomado tras 228-14): ANDAN. Foto del antes en `228-RECORRIDOS-ANTES.md`: 24 variantes de las 13 puertas coinciden con `228-PUERTAS.md`. Comando (tarda ~6 min; se lee `corrida.log`, termina con `OK-apagado`): `cd /home/franco/projects/et-primer-mes && mkdir -p .docs/capturas-228/puertas-hoy && timeout 590 node .planning/phases/228-primer-mes-splash-y-ping-pongs/recorridos/puertas.cjs 2>&1 | tee .docs/capturas-228/puertas-hoy/corrida.log`; subconjunto con `--only=07,10-,13a`. Usan API simulada (el token de mentira tiene que ser un JWT: el arranque lee los claims). No automatizables: reinicio nativo de Android (12), toque de notificación (13), app vieja de tiendas (11), alta sin email (3b).

## Bitácora de la cadena (la lleva el orquestador)

Plantilla del pedido a cada ejecutor (`gsd-executor`, modelo `sonnet`, de a uno): «Ejecutá el plan 228-NN completo. Repo `/home/franco/projects/et-primer-mes`, rama `feat/primer-mes`. Leé antes: `228-EJECUTORES.md`, `228-NN-PLAN.md`, el SUMMARY del plan anterior y lo de `<read_first>`. Al terminar escribí y commiteá `228-NN-SUMMARY.md` y devolvé solo lo de "Qué devolver al orquestador".»

Verificación del orquestador después de cada plan: `git status --short` limpio, `git log --oneline` solo con commits del plan, existe el SUMMARY, y ningún cambio en afirmaciones de los 5 archivos de caracterización (`git diff <base>..HEAD -- el-templo-api/test/entrada el-templo-app/test/puertas-de-entrada*.test.ts` solo con líneas agregadas).

| Plan | Estado | Commit final | Notas |
|---|---|---|---|
| 228-01 | hecho | 32c27d38c | suite de la app 6094/6094; base de typecheck con 9 errores previos; CI corre los tests de la app |
| 228-02 | hecho | cb0589472 | recorridos de las 13 puertas CORRIDOS sobre la app de hoy (antes del cambio de entrada): 24 variantes coinciden, ninguna falla; API simulada; ver 228-RECORRIDOS-ANTES.md |
| 228-03 | hecho | 483b9eed2 | migración 0392 + schema; conteos de tenancy 152/5/157; A y C verdes (24 y 25) |
| 228-04 | hecho | 2f88d7145 | reglas puras con 95 casos y 10 mutaciones en rojo; A y C verdes |
| 228-05 | hecho | 2f4c7fdc9 | servicio del camino nuevo, 29 tests; A y C verdes; la mutación del bloqueo de fila queda para 228-06 (concurrencia) |
| 228-06 | hecho | a368f0c72 | candados del +5 y +20, 13 casos con carreras; A, C y onboarding verdes. HUECO DE TEST para el cierre (228-29): no hay prueba determinista de que el duplicado se absorba ni del bloqueo de fila (el UNIQUE del ledger igual deja una sola fila) |
| 228-07 | hecho | 23d7d74af | 5 rutas de Tu camino, 19 tests, manifiesto en 668; A y C verdes; el registro de eventos nunca frena a la app (204) |
| 228-08 | hecho | 4d16152d8 | capacidad camino=2 en /auth/me, login y canje; sin la capacidad la respuesta queda igual; A y C verdes sin tocar. OJO 228-16: si la lectura del camino falla o tarda (tope 3 s) la respuesta sale SIN la clave camino, y la app debe tratarlo como modo desconocido y entrar a Mi Templo, nunca al cuestionario viejo |
| 228-09 | hecho | 9c42496e1 | ping pongs en la cola de avisos (solo con camino=2) y crons con la marca nueva; cola existente 16/16 sin cambios; A y C verdes. FIN de la parte API (E1) |
| 228-10 | hecho | 58a09081a | contenido I a III copiado de los sketches 063-065, test contra el HTML 80/80 con 4 mutaciones; suite de la app 6174/6174; P, R y D verdes. Para Franco: 064 pantalla 4 mezcla Arranca y arrancás; 064 pantalla 5 dice con el ? como texto |
| 228-11 | hecho | b6705f6c5 | contenido IV a VII copiado de los sketches 066-069; test contra el HTML 142/142 con 5 mutaciones; suite de la app 6236/6236; P, R y D verdes. Para Franco: 068 pantalla 5 pregunta qué ves y al acertar responde dónde; 068 cierra con El último. Nombres reales: regalo.text, escalones.bars |
| 228-12 | hecho | 0631065cc | máquina pura del reproductor, 85 tests y 10 mutaciones; test de siempre hay salida en 7 capítulos x 4 modos x 3 estados; suite de la app 6321/6321; P, R y D verdes. Para Franco: METODO_COPY.cierrePrimary = Volver a El método es BORRADOR. Dato real: el capítulo I abre con apertura, no con bienvenida |
| 228-13 | hecho | fde4963a0 | pantallas Vue del reproductor y ruta camino-dev solo de desarrollo; suite de la app 6391/6391; P, R, D y router-guard verdes sin tocar. OJO: las pantallas NO se vieron en navegador todavía; camino-dev pide sesión (no está en authAgnosticRoutes) |
| 228-14 | hecho | 9a9a226fd | capturas del reproductor: 51 igual, 0 revisar, 0 distinta (peor caso 0,31 %, tolerancia 2,5 %), con el Chrome de Windows sin ventana; 3 ajustes chicos de CSS; P, R y D verdes |
| 228-15 | hecho | b89d12fff | store, llamadas con tope y cola de eventos de mejor esfuerzo; 86 tests y 12 mutaciones; suite de la app 6480/6480; P, R y D verdes. Para 16/17: el logout debe llamar useCaminoStore().reset() y resetCaminoEvents(). Deuda chica: CaminoCompleteBody duplicado en types/camino.ts y player.ts |
| 228-16 | hecho | 471c92246 | decisión de entrada + guard + capacidad camino=2; P, R, D, router-guard, useMagicLink y boot/auth verdes SIN tocar; 215 tests nuevos, más de 30 mutaciones; suite de la app 6695/6695. Modos: nuevo y desconocido van a Mi Templo, viejo al cuestionario como hoy. Para UAT: el registro ahora espera refreshProfile hasta 8 s. Para 17: enganchar reset del store y de la cola en el logout |
| 228-17 | hecho | ead82a2dc | splash /bienvenida y /tu-camino/:step enganchados, fallan abierto (último recurso: location a /mi-templo); Guía que se abre sola apagada solo para el camino nuevo; logout limpia el camino; P, R, D y router-guard verdes sin tocar; suite de la app 6813/6813; unas 32 mutaciones. Editó 3 marcadores propios de 228-13 (no caracterización). La página NO se vio dibujada todavía: lo hace 228-18 |
| 228-18 | hecho | de55aa832 | recorridos DESPUÉS del cambio en la app real (API simulada): con el encendido apagado 25 de 25 variantes igual que antes; con API vieja 16 igual y 9 cambian por diseño (alumno sin marca vieja entra a Mi Templo); 31 variantes nuevas del alumno nuevo y de fallas pasan, 0 fallan; ver 228-RECORRIDOS-DESPUES.md. Para UAT: en F10 (módulo del splash no carga) la app pide el módulo 7 veces en 15 ms antes de recargar a Mi Templo, sin bucle, causa sin investigar. Las variantes del antes son 25, no 24 |
| 228-19 | hecho | 2d3606443 | tarjeta de Tu camino en Mi Templo; la tarjeta vieja de El comienzo queda idéntica; suite de la app 6876/6876; P, R, D y router-guard verdes sin tocar; 20 mutaciones; capturas en .docs/capturas-228/tarjeta/. Para Franco: textos BORRADOR de la tarjeta (CAMINO_CARD_COPY) y el paso salteado se distingue poco del disponible. Editó tests propios de la fase (mi-templo-slots, camino-screens-source), no caracterización |
| 228-20 | hecho | 5f75cb841 | salto solo de los ping pongs II a VII: solo desde mi-templo (más estricto que el plan), una vez por paso, no salta si la cola tardó más de 5 s; suite de la app 6977/6977; P, R, D y router-guard verdes sin tocar; recorridos: 12 de 12 variantes del salto y 25 de 25 puertas en los tres escenarios. Para Franco: el tope de 5 s lo eligió el ejecutor. Editó 2 afirmaciones de avisos-store.test.ts (suma camino: 2 al pedido de la cola). Hueco: la variante S03 (/reservas) no detecta una regresión |
| 228-21 | hecho | fadc46765 | Sentry con etiquetas app_version, camino y primer_mes, más setUser solo con el id; evento reached_home una vez por arranque; suite de la app 7017/7017; P, R, D y router-guard verdes sin tocar. Para Franco (decisión T-17 vetable): a Sentry ahora va el id numérico del alumno, sin email, nombre ni teléfono. Hueco: el watch de MiTemplo.vue solo se prueba por fuente |
| 228-22 | hecho | c8c1d0891 | consulta diaria de solo lectura en el-templo-api/src/modules/camino/primer-mes-diaria.sql, 16 tests contra la base local y 5 mutaciones; universo: altas del día por users.created_at, lista por id. Límites: un alumno que llegó sin red figura como abrió y no llegó; app vieja o sin versión es no se puede saber. Falta OK de Franco para correrla en prod |
| 228-23 | hecho | 771be5598 | API admin, solo campos agregados: caminoGoal en GET /api/admin/members/:userId y painPoint por fila en GET /api/admin/reports/inactive; tests existentes del admin sin tocar; A y C verdes; baseline sigue en 668. Para Franco: el Excel de Sin asistencia no suma la columna nueva |
| 228-24 | hecho | c6f9e7170 | pantallas del admin: objetivo en la ficha y ¿Qué no te funcionó? en Sin asistencia, con las mismas palabras del alumno (test contra camino-content.ts y los HTML 063 y 065); 36 tests del admin; sin captura. Para Franco: mirar en staging la ficha y la columna; Excel sin la columna |
| 228-25 | hecho | bccc18f8d | migración 0393 (libre en origin): 52 sentencias, 1 ALTER que agrega routes.description, 31 UPDATE de rutas y 20 de formatos (solo si el texto sigue siendo el viejo exacto); no toca display_name; A y C verdes. Para Franco: los 31 + 20 textos BORRADOR están en 228-25-SUMMARY.md; duda NC; corregir formatos cambia lo que hoy se ve en Entrenar |
| 228-26 | hecho | 07dd9c249 | catálogo GET /api/members/camino/catalog → { routes: [{ code, displayName|null, description|null }], formats: [{ id, name, description|null }] }; manifiesto en 669; A y C verdes |
| 228-AG | hecho | 7d6bfec58 | EXTRA pedido por Franco (16-12), mismo push: en Ágora, Encuentros baja al final cuando la respuesta confirmó que no hay ninguno a futuro (utils/agora-view.ts + AgoraPage.vue con v-for); suite de la app 7041/7041; 5 mutaciones. PENDIENTE: la página NO se vio en navegador (captura a cargo de 228-28). Salto visible: primera visita de la sesión sin encuentros (el esqueleto aparece arriba y luego baja) |
| 228-27 | hecho | 4f0edefbe | El método: portada nueva en Oráculo (T-24) y los siete capítulos en modo metodo dentro del layout, sin escribir ni registrar; suite de la app 7111/7111; P, R, D y router-guard verdes sin tocar. No se vio en navegador. PENDIENTE: re-capturar las 51 pantallas del reproductor (la zona segura pasó a variables CSS), a cargo del plan de Aura 228-30. Para Franco: textos BORRADOR de METODO_COPY (portada y botón Volver) |
