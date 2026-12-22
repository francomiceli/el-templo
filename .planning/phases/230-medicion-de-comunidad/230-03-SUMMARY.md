---
phase: 230-medicion-de-comunidad
plan: 03
subsystem: api
tags: [fastify, medicion, comunidad, share, aura, encuentros]

requires:
  - phase: 230-medicion-de-comunidad (planes 01 y 02)
    provides: "`recordCommunityUse`, `COMMUNITY_USE`, tabla `community_usage_days` y ayudas de test"
provides:
  - "Siete eventos copiados a `community_usage_days`: `list_open`, `gift_given`, `share_presented`, `share_opened`, `share_shared`, `encuentro_signup`, `encuentro_leave`"
  - "Los doce eventos de `COMMUNITY_USE` quedan enganchados"
affects: [230-04, 231]

tech-stack:
  added: []
  patterns:
    - "Un servicio idempotente marca dentro de la transacción si hubo cambio real y registra después del commit, quitando la marca de lo que devuelve"
    - "Un `Record` completo sobre los pasos de compartir obliga a decidir qué se mide si se suma un paso"

key-files:
  created:
    - el-templo-api/test/community-usage/copied-events.test.ts
    - el-templo-api/test/community-usage/signup-use.test.ts
    - .planning/phases/230-medicion-de-comunidad/deferred-items.md
  modified:
    - el-templo-api/src/modules/scheduling/routes.ts
    - el-templo-api/src/modules/aura/gift-member-routes.ts
    - el-templo-api/src/modules/share/routes.ts
    - el-templo-api/src/modules/encuentros/signup-service.ts

key-decisions:
  - "shared_result no se copia: llega después de shared y contaría dos veces el mismo compartir"
  - "encuentro_signup y encuentro_leave se registran en signup-service, después del commit y solo si hubo alta o baja real"
  - "En share/routes.ts la respuesta se guarda en `r` para que Prettier no reindente el objeto de argumentos que la fase 229 cambia en staging"

patterns-established:
  - "Las marcas internas de un servicio se prueban llamándolo directo: el esquema de la ruta recorta las claves de más y las ocultaría"

requirements-completed: [REQ-05, REQ-08, REQ-09, REQ-10]

duration: 36min
completed: 2026-12-21
---

# Fase 230 Plan 03: Eventos de comunidad que ya se guardaban en otra tabla Summary

**Abrir una lista, regalar, compartir, anotarse y darse de baja quedan también en `community_usage_days` con día de la sede y plataforma, sin cambiar lo que cada función guarda ni lo que responde**

## Performance

- **Duración:** unos 36 min
- **Terminado:** 2026-12-21 22:53 (-03)
- **Tareas:** 2 de 2
- **Archivos:** 7 (3 nuevos, 4 modificados)

## Qué se construyó

| Ruta                                                        | Evento                                            | Cuándo no cuenta                                                     |
| ----------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| `GET /members/scheduling/slots/:scheduleId/:date/attendees` | `list_open`                                       | staff (sigue sumando en `community_list_opens`); errores             |
| `POST /members/aura/gifts`                                  | `gift_given` (para quien regala)                  | rechazos                                                             |
| `POST /members/share/events`                                | `share_presented`, `share_opened`, `share_shared` | `shared_result`; staff y menores (403)                               |
| `POST /members/encuentros/:id/attend`                       | `encuentro_signup` (con el id)                    | ya estaba anotado; lleno; 404; staff; subir desde la lista de espera |
| `DELETE /members/encuentros/:id/attend`                     | `encuentro_leave` (con el id)                     | no estaba anotado; 404; staff                                        |

`list-opens.ts`, `share/service.ts`, `gift-service.ts` y `encuentros/schemas.ts` no cambiaron.

## Commits por tarea

1. **Tarea 1: `list_open`, `gift_given` y compartir** - `478c0fbfa` (feat)
2. **Tarea 2: `encuentro_signup` y `encuentro_leave`** - `0b2dd33cd` (feat)

**TDD:** cada test se corrió antes de enganchar y se commiteó junto con la implementación (un commit por tarea, como pidió la ejecución), sin commits `test(...)` separados.

- Tarea 1, RED: 11 rojos (los que exigen fila) y 4 verdes (los negativos).
- Tarea 2, RED: 9 rojos y 3 verdes (los negativos).

## Verificación

Todo desde `el-templo-api/`, con los binarios de `./node_modules/.bin/`. Los tests, de a un archivo por vez y en primer plano.

| Comando                                                                           | Resultado                                                                                         |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `tsc --noEmit`                                                                    | exit 0                                                                                            |
| `tsx src/db/scripts/lint-tenant.ts` (con y sin `--base`)                          | exit 0, `DISCREPANCIAS: 0`, allowlist sin cambios                                                 |
| `NODE_OPTIONS=--max-old-space-size=4096 tsc -p tsconfig.test-check.json --noEmit` | sin `heap out of memory`; 287 errores (los de la base), ninguno en archivos creados o modificados |
| `vitest run test/community-usage/copied-events.test.ts`                           | 15 de 15                                                                                          |
| `vitest run test/community-usage/signup-use.test.ts`                              | 12 de 12                                                                                          |
| `vitest run test/community-usage/agora-use.test.ts` (del plan 02)                 | 17 de 17                                                                                          |

Tests existentes de lo tocado, **sin modificarlos** (REQ-10): 442 de 442 en 20 archivos.

| Archivo                                        | Resultado |
| ---------------------------------------------- | --------- |
| `test/scheduling/community-list-opens.test.ts` | 12 de 12  |
| `test/scheduling/attendees.test.ts`            | 27 de 27  |
| `test/scheduling/consent-exposure.test.ts`     | 6 de 6    |
| `test/aura/gifts-member.test.ts`               | 22 de 22  |
| `test/aura/gifts-void.test.ts`                 | 18 de 18  |
| `test/aura/olimpo-totals.test.ts`              | 64 de 64  |
| `test/share/events.test.ts`                    | 18 de 18  |
| `test/share/achievement-events.test.ts`        | 16 de 16  |
| `test/share/period-events.test.ts`             | 12 de 12  |
| `test/share/year-events.test.ts`               | 15 de 15  |
| `test/share/access.test.ts`                    | 15 de 15  |
| `test/share/context.test.ts`                   | 13 de 13  |
| `test/share/period-route.test.ts`              | 16 de 16  |
| `test/share/period-splash.test.ts`             | 12 de 12  |
| `test/share/splash-prompt.test.ts`             | 23 de 23  |
| `test/share/achievement-splash.test.ts`        | 13 de 13  |
| `test/share/year.test.ts`                      | 24 de 24  |
| `test/encuentros/signup.test.ts`               | 22 de 22  |
| `test/encuentros/member-read.test.ts`          | 27 de 27  |
| `test/encuentros/admin-edit.test.ts`           | 67 de 67  |

**Aparte, en rojo:** `test/aura/gifts-push.test.ts`, 6 de 13. Fallan los mismos 7 casos con `gift-member-routes.ts` como estaba antes de este plan, así que no los causa este cambio. Anotado en `deferred-items.md`; hay que mirarlo en CI.

- `git diff` contra `origin/master` en `test/encuentros`, `test/aura`, `test/share`, `test/scheduling`, `el-templo-app`, `el-templo-admin` y `el-templo-web`: vacío.
- Los doce valores de `COMMUNITY_USE` tienen un uso en `src/` fuera de `community-usage/`.
- **Pendiente de CI:** la suite completa (incluida la batería de tenancy).

## Cruce con staging (fase 229)

`origin/staging` (`ffa8932dc`) suma `media` y `background` en el handler de `POST /members/share/events`. Al subir va a haber **un conflicto de dos líneas** en `el-templo-api/src/modules/share/routes.ts`, porque el destructuring que cambia staging es la línea contigua al `return` que este plan tuvo que cambiar. Se comprobó con `git merge-file`. Se resuelve así:

```ts
const { kind, ref, event, target, media, background } = request.body;
const r = await recordShareEvent(fastify.db, request.log, ctx, viewer, {
```

El objeto de argumentos cruza solo, con `media` y `background` incluidos. El nombre corto `r` es a propósito: con `result` la línea pasa los 80 caracteres, Prettier reindenta el objeto y el conflicto abarca todo el handler.

## Deviations from Plan

### Cambios de instrucciones respecto del plan

- El `verify` del plan usa `npx --no-install`, `pnpm lint:tenant` y un `tsc` de tests que da verde falso: se usaron los binarios locales, heap ampliado y salida a archivo.
- En `share/routes.ts` la variable se llama `r` (ver "Cruce con staging").
- Tests de más respecto de `behavior`: `shared` seguido de `shared_result` cuenta uno; dos toques simultáneos de alta y de baja; el staff al anotarse y darse de baja (404, `el-templo-api/src/modules/encuentros/queries.ts:93`); el servicio llamado directo para comprobar que no devuelve `joined` ni `left`.
- El plan dice no commitear el SUMMARY; el pedido de ejecución indicó lo contrario y se siguió el pedido.
- No se marcó nada en `REQUIREMENTS.md`.

**Total:** 0 arreglos automáticos. Sin cambios de alcance.

## Lecciones para los planes siguientes

1. **Los doce eventos ya se registran.** El plan 04 (consulta de control) puede esperar todos; `ref_id` distinto de 0 solo en los tres de encuentros.
2. **`gifts-push.test.ts` falla en local** por algo ajeno a la fase: no perder tiempo si aparece.
3. **El esquema de respuesta oculta claves de más:** para probar que algo interno no sale de un servicio hay que llamarlo directo.
4. **Antes de reformatear una línea que staging también toca,** probar el cruce con `git merge-file` sobre copias en el scratch.
5. **`use_count` de `list_open` suma todas las listas del día** (ref 0): el detalle por horario sigue en `community_list_opens`.

## Issues Encountered

`gifts-push.test.ts`, descrito arriba. Nada más.

## Known Stubs

Ninguno.

## User Setup Required

Ninguno. Sin variables de entorno, flags ni migraciones nuevas. No se hizo push.

## Next Phase Readiness

- Listo para 230-04 (consulta de control diaria).

## Self-Check: PASSED

Los 2 archivos de test nuevos existen y los commits `478c0fbfa` y `0b2dd33cd` están en la rama.
