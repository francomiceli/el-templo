# Phase 228 — Brief común para quien escribe cada PLAN.md

Sos `gsd-planner` en modo «un plan por archivo». Otros planificadores escriben a la vez otros planes de esta misma fase, sin verse entre sí. Lo que une todo es `228-PLAN-OUTLINE.md`: **sus nombres son finales**. Si un nombre del outline choca con el código real, no lo cambies por tu cuenta: usá el del outline y dejá el choque anotado en una sección `## Choque con el outline` al final del plan y en tu respuesta.

## Dónde

Worktree `/home/franco/projects/et-primer-mes`, rama `feat/primer-mes`. Nunca `/home/franco/projects/el-templo` (está viejo). Cada comando empieza con `cd /home/franco/projects/et-primer-mes &&`. Carpeta de la fase: `.planning/phases/228-primer-mes-splash-y-ping-pongs/`. NO hagas commits ni push: solo escribís tus `228-NN-PLAN.md`.

## Qué leer antes de escribir

1. `228-PLAN-OUTLINE.md` entero (contratos + tabla de planes).
2. `228-CONTEXT.md` (decisiones P, R, T, F y la tabla REQ).
3. `228-RESEARCH.md` (archivo:línea, gates del CI, estructura de los HTML, reglas para ejecutores).
4. `228-PUERTAS.md` (tests de caracterización que no se pueden cambiar).
5. `./CLAUDE.md` y, si tu plan toca la base, `.claude/skills/el-templo-db-migrations/SKILL.md`.
6. El código real que tu plan toca (verificá líneas, firmas y nombres: el RESEARCH es aproximado) y un plan ya ejecutado como modelo de formato: `.planning/phases/222.1-el-comienzo/222.1-03-PLAN.md`.
7. Si tu plan es de El método: `228-DATOS-PROD.md`.

## Formato de cada plan

- Archivo `228-NN-PLAN.md`, en español. Frontmatter completo como en el modelo: `phase`, `plan`, `type: execute`, `wave`, `depends_on`, `files_modified`, `autonomous: true`, `requirements` (los REQ del outline para ese plan) y `must_haves` (truths, artifacts, key_links).
- 2 a 4 tareas en XML. **Cada tarea lleva `<read_first>` (siempre el archivo que modifica y la fuente de verdad), `<action>` con valores concretos (nombres, rutas, claves, firmas; sin bloques de código completos) y `<acceptance_criteria>` verificables** (comando de test que termina en 0, cadena exacta presente en un archivo, respuesta HTTP exacta). Nada de «queda consistente» ni «se ve bien».
- Bloque `<threat_model>` (ASVS L1): identidad siempre desde el token, aislamiento por gimnasio, topes de tamaño y frecuencia, sin datos de otros alumnos.
- Sección `<verification>` con los comandos exactos, y `<success_criteria>`.
- Lo ejecuta un agente Sonnet en una sola sesión: el plan tiene que alcanzarle sin contexto extra. Citá `archivo:línea` reales.

## Reglas que todo plan repite a su ejecutor (copialas en una sección «Reglas para el ejecutor»)

- **No romper la entrada.** Al final de cada plan pasan los archivos de caracterización que el plan pueda afectar: API `test/entrada/puertas-de-entrada.test.ts` y `test/entrada/contrato-app-vieja.test.ts`; app `test/puertas-de-entrada.test.ts`, `test/puertas-de-entrada-arranque.test.ts`, `test/puertas-de-entrada-deep-link.test.ts`. A esos archivos solo se les AGREGAN casos; si hace falta cambiar una afirmación existente, el ejecutor frena y lo reporta.
- Tests en primer plano con timeout amplio (hasta 600000 ms). Prohibido `run_in_background` y bucles de espera con `pgrep` o `sleep`. Nunca dos vitest a la vez. API: `cd el-templo-api && ./node_modules/.bin/vitest run <archivo>` de a un archivo, nunca la suite entera. App: la suite entera sí se puede (`cd el-templo-app && ./node_modules/.bin/vitest run`).
- Binarios locales (`./node_modules/.bin/…`), nunca `npx`. Prohibido instalar o actualizar dependencias. Typecheck: API `./node_modules/.bin/tsc --noEmit -p .`; app `bash /home/franco/projects/et-primer-mes/.planning/phases/228-primer-mes-splash-y-ping-pongs/typecheck-app.sh` (envuelve el `vue-tsc` de `el-templo-web`, porque la app no lo tiene; criterio único: 0 errores nuevos contra `228-TYPECHECK-BASE-app.txt`, que genera 228-01 una sola vez); admin: sin typecheck (no hay binario válido; no se instala), solo sus tests. (Corregido por `228-REVISION-PLANES.md`, B1.)
- TypeScript sin `any`; `catch (err: unknown)`. Sin `console.*` (API: `request.log` / `app.log`; frontends: `createLogger()`). Sin ids de `users` fijos en tests, sin fechas fijas, zona horaria de la sede y no UTC.
- Migraciones a mano, numeradas después de `0391`, junto al schema en el mismo commit, sin `;` dentro de comentarios SQL, sin datos de prueba. Nunca `drizzle-kit migrate` ni `db:push`.
- Ruta nueva → `ENTRADAS_BASELINE` y `test/tenant-manifest.ts`. Tabla nueva → los conteos fijos de tenancy. ENUM ampliado → revisar los tests que afirman «termina en X».
- `git add` por ruta explícita (nunca `-A` ni `.`). Commits en español, chicos, en `feat/primer-mes`, terminados con `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Si falla el pre-commit, commit nuevo (no amend). Sin push. Sin bump de versión. No tocar el checkout principal.
- El ejecutor no pregunta: ante una duda toma la opción recomendada del plan, sigue, y la anota en el SUMMARY.
- Textos para el alumno: salen SOLO de `camino-content.ts`; los que no vienen de un HTML aprobado van marcados `[BORRADOR]` en el SUMMARY para la revisión de Franco. Sin mostrar mínimos ni reglas internas. Voseo y tildes.
- Cada plan termina con `228-NN-SUMMARY.md` en la carpeta de la fase: qué se hizo, qué tests corrieron con su resultado real, desvíos, y lo que queda para Franco.

## Qué devolver

Máximo 10 líneas: `## PLAN COMPLETE`, los IDs escritos, y los choques con el outline o con el código (con `archivo:línea`). No pegues los planes en la respuesta.
