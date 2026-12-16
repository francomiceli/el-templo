# Phase 228 — Revisión de planes (3 revisores, 2026-12-15) y correcciones a aplicar

Resultado: 3 bloqueantes de ejecución (ninguno rompe la entrada ni el contrato de la app vieja) y 17 advertencias. Todo se arregla editando planes.

## Bloqueantes

**B1. Chequeo de tipos de app y admin (planes 228-10 a 21, 24, 27, 28, 29 y los dos documentos comunes).** `./node_modules/.bin/vue-tsc` no existe en `el-templo-app` ni en el admin. `et-compartir-logros/.docs/tools/check.sh` tiene otra worktree fija: no sirve. El único que funciona: `cd el-templo-app && /home/franco/projects/el-templo/el-templo-web/node_modules/.bin/vue-tsc --noEmit -p tsconfig.json`, que hoy sale con errores previos.
→ 228-01 genera UNA vez la base: lista ordenada de los `error TS` sin línea ni columna, en `.planning/phases/228-primer-mes-splash-y-ping-pongs/228-TYPECHECK-BASE-app.txt` (commiteada). Todos los planes de la app usan ese comando y el criterio «0 errores nuevos contra la base» (no «sale con 0»). 228-10 y 228-11 dejan de rehacer la base. Para el admin: sin typecheck (no hay binario válido), solo sus tests. Corregir también `228-PLANNER-BRIEF.md` y la regla 4 de `228-EJECUTORES.md`.

**B2. 228-13 contra 228-10/11 (tipo de contenido).** 228-13 está escrito contra el tipo viejo y duplica lo que 228-10/11 ya dejan (`steps[].image.{size,ring}`, `figure` con `bloques`, `semanas`, `escalones`, `tipos`, `reglas`, `aura`, `regalo`; `coin`; `romanStates` con valores `'done-now'` y `'none'`).
→ En 228-13: la tarea 1 se reduce a agregar `CAMINO_SKIP_LABEL` al contenido (el parser devuelve el texto de «Saltear» y el test lo compara con el HTML). `camino-visuals.ts` conserva solo lo que NO está en el contenido (`titleGap`, `bodyGaps`, `welcomeBodyWidth`); se borran `shots`, `icons`, `bars`, `stairs` y el segundo `CaminoRing`. `CaminoScreenView` dibuja desde `screen.steps[].image`, `screen.figure`, `screen.romanStates` y `screen.coin`. Se elimina `caminoRomanStates`. La prueba de mutación de anillos de 228-13 se reemplaza por la de 228-10. Revisar 228-12 para que su máquina use los mismos campos. Con esto 228-13 baja de 15 archivos.

**B3. 228-03, tarea 1, verificación.** `grep -v '^\s*--' … | grep -c "statement-breakpoint"` da 0 (la línea empieza con `--`) y `grep -c` sale con código 1 al contar 0.
→ Usar `grep -c '^--> statement-breakpoint' <archivo>` con 5 esperado; para «sin `;` en comentarios»: `test "$(grep '^--' <archivo> | grep -v '^-->' | grep -c ';')" = 0`. Mismo arreglo en todo criterio «da 0» de 228-03, 228-22 y 228-25: afirmar el número impreso, no el código de salida.

## Advertencias

**A1. 228-06, firma.** `awardPrimerPasoInTransaction(tx, ctx, userId, log?)` no compila sin cast (`AuraService` pide `db` y un logger de pino). → Que reciba `aura: AuraService` (`onboarding/service.ts` ya tiene `this.auraService`; `camino/service.ts` construye `new AuraService(db)` como hace `comienzo/service.ts:263`).

**A2. 228-05 → 228-06, traspaso.** 228-05 deja `awardCaminoAuraInTx(tx, ctx, userId, kind, log?)` en `camino/service.ts`. → 228-06 la nombra («borrarla y reemplazar sus llamadas por la función de `camino/aura.ts`») y suma `test/camino/camino-service.test.ts` a la verificación de su tarea 1.

**A3. 228-22.** El test «no contiene CREATE / UPDATE» da rojo por `created_at`. → Regex con límites de palabra. La cabecera documenta `SET @dia = 'AAAA-MM-DD'` sin `;` dentro del comentario.

**A4. 228-04.** El test de `CAMINO_PAIN_POINTS` lee `onboarding/routes.ts:91-100` con una regex de una línea. → `painPoint:\s*\{\s*type:\s*"string",\s*enum:\s*\[([^\]]*)\]`.

**A5. 228-25 / 228-26 / 228-28 — nombres de HT, NC, QC (decisión del orquestador).** Escribir `routes.display_name` cambia lo que ven TODOS los alumnos en el árbol (`tree-progress/service.ts:305` usa `displayName ?? code`), también con la app vieja: rompe R-03 («los alumnos actuales no ven cambios») y pisa la decisión R4 de la fase 200. → La migración 0393 NO toca `display_name`. El catálogo devuelve `displayName` tal cual (puede ser nulo) y la app, en El método, usa para esas tres el nombre que ya tiene en `el-templo-app/src/constants/route-labels.ts` (Hip Thrust, Nordic Curl, Quad Curl), marcado [BORRADOR] en el UAT. La migración sigue llevando las 31 líneas de «qué trabaja» y los formatos corregidos. Ojo: corregir `formats.description` SÍ cambia un texto que ya se ve en Entrenar para todos (solo tildes y voseo, lo decidió Franco el 15-12): va anotado en el UAT.

**A6. 228-09, tarea 3.** Busca «el test de la cola que ya existía» con un grep al ejecutar. → Nombrar el archivo en el plan.

**A7. 228-29, tarea 2.** Corre los tests del admin con un binario que no existe. → Copiar el comando de 228-24: `../el-templo-api/node_modules/.bin/vitest run --root . <archivo>`, para los dos archivos.

**A8. 228-29, UAT.** Falta explicar la consulta diaria. → Párrafo en lenguaje llano: qué muestra, cómo se corre (Claude, en solo lectura, a pedido de Franco), que NO está automatizada, y que programarla queda como decisión de Franco.

**A9. Navegador (228-02, 14, 18, 20, 28, 29).** `google-chrome-stable` no está en WSL. → 228-02 prueba en orden: Chrome de WSL; Playwright por CDP contra el Chrome de Windows; Chrome de Windows sin ventana con página auxiliar. Si ninguno anda: scripts escritos, «no corrido: falta navegador», NO se instala nada y la cadena SIGUE. 228-02 deja el resultado en `228-NAVEGADOR.md` (qué motor funcionó y cómo se lanza) y los planes 14, 18, 20 y 28 lo leen antes de sus capturas. 228-29 marca como NO cumplidos los criterios 1, 3 y 5 del ROADMAP si no hubo corrida real, y lo dice arriba de todo en el UAT.

**A10. 228-27 / 228-28.** `metodo-capitulo` se dibuja dentro del layout (header y barra de abajo) y el reproductor se construyó a pantalla completa. → Criterio de aceptación en 228-27 (el reproductor en modo `metodo` no tapa la barra ni queda cortado) y una captura de `metodo-capitulo` en 228-28.

**A11. 228-20.** `CAMINO_AUTO_STEP_BLOCKED_ROUTES` sin `metodo-capitulo`. → Sumarla, con su caso en la tabla.

**A12. 228-21.** Deja `<perfil fresco>` como marcador. → Nombrar el getter real de `useUserStore`.

**A13. 228-12, `METODO_COPY`.** Dice «agregar la clave» a un objeto que no existe. → «Crear `export const METODO_COPY = { cierrePrimary: … } as const`», [BORRADOR].

**A14. 228-12, cierre en modo método.** Conserva la moneda (+5, +20) y «El N se abre con tu próxima clase.», y leer en El método no da Aura (P-14). → En modo `metodo` el cierre va sin moneda (`coin: null`) y sin la línea de la próxima clase; ajustar el test «resto de los campos igual al original».

**A15. 228-16, perfil stale.** El comportamiento dice `'desconocido'` y la acción lo ignora. → `profileStale ? 'desconocido' : resolveCaminoEntryMode(profile)`.

**A16. 228-16, enganche de F10.** → Test de «source»: `router/index.ts` contiene `caminoNavigationFallback(` y `writeLocalSplashMark(` dentro de `onError`, antes de la recarga. Corregir la tabla de 228-17 que lo da por cubierto.

**A17. 228-16, interceptor.** Espera `getAppVersion()` sin tope antes de `/auth/me`, login y canje: camino nuevo para colgar la entrada (R-01). → `withTimeout(readCapabilityInfo(), 1500)`; si vence, manda solo `camino=2`. Con test.

**A18. 228-17, `/bienvenida` abierta a mano.** → `start()` recibe el modo (o `splashPending`) y sale a Mi Templo si no es `nuevo`. Con test.
