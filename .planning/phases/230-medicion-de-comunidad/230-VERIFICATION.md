---
phase: 230-medicion-de-comunidad
verified: 2026-12-22T02:09:30Z
status: human_needed
score: 28/28 must-haves verified (6/6 criterios del ROADMAP, 14/14 REQ; REQ-14 con parte manual pendiente)
overrides_applied: 0
human_verification:
  - test: "Subir a staging (con el OK del usuario) y mirar la suite completa de CI, incluida la bateria de tenancy"
    expected: "Verde. test/aura/gifts-push.test.ts falla en local 7 de 13 tambien en origin/master sin la fase (preexistente)"
    why_human: "El push necesita autorizacion y la suite corre en CI"
  - test: "Despues del deploy, correr el-templo-api/src/db/scripts/community_usage_control.sql en produccion (solo lectura) (REQ-14)"
    expected: "Filas del dia por funcion y plataforma; plataformas android, ios, web o sin_dato"
    why_human: "Requiere la fase desplegada y trafico real"
---

# Fase 230: Medicion de comunidad. Informe de verificacion

**Objetivo:** registro permanente, por alumno, dia, funcion y plataforma, del uso de comunidad, sin tocar la app.
**HEAD verificado:** `55abdd437` (fase `95791ea0e..c10b6fb1c` mas merge de `origin/master`).
**Estado:** human_needed. Sin huecos en el codigo. Verificacion inicial.

Los tests se verificaron leyendolos, no se corrio vitest. Se corrieron `tsc --noEmit` (exit 0) y `lint-tenant --base=origin/master` (exit 0).

## Criterios del ROADMAP

| #   | Criterio                                                         | Estado                                        |
| --- | ---------------------------------------------------------------- | --------------------------------------------- |
| 1   | Cinco usos nuevos dejan fila del dia con contador                | VERIFICADO                                    |
| 2   | Regalo, lista, alta, baja y pasos de compartir en la misma tabla | VERIFICADO                                    |
| 3   | Plataforma del ultimo arranque, `sin_dato`                       | VERIFICADO                                    |
| 4   | Ningun archivo de la app cambia                                  | VERIFICADO                                    |
| 5   | Falla del registro no rompe, respuestas identicas                | VERIFICADO                                    |
| 6   | Consulta de control de solo lectura                              | VERIFICADO (correrla en prod queda pendiente) |

## Los 12 eventos

Rutas relativas a `el-templo-api/src/modules/`; tests en `el-templo-api/test/community-usage/`. Todos los enganches estan despues de que el servicio respondio bien, y todos los tests positivos afirman la fila.

| Evento                                      | Enganche                                                             | Test positivo                |
| ------------------------------------------- | -------------------------------------------------------------------- | ---------------------------- |
| agora_open                                  | `encuentros/member-routes.ts:151`                                    | `agora-use.test.ts:212`      |
| encuentro_open                              | `encuentros/member-routes.ts:200`, `encuentros/encuentro-open.ts:80` | `agora-use.test.ts:259`      |
| olimpo_detail                               | `aura/olimpo-routes.ts:65` (excluye portada, `:57`)                  | `olimpo-use.test.ts:157`     |
| olimpo_breakdown                            | `aura/olimpo-routes.ts:100`                                          | `olimpo-use.test.ts:192`     |
| gift_sheet_open                             | `aura/gift-member-routes.ts:82`                                      | `gift-sheet-use.test.ts:105` |
| gift_given                                  | `aura/gift-member-routes.ts:118`                                     | `copied-events.test.ts:272`  |
| list_open                                   | `scheduling/routes.ts:1613`                                          | `copied-events.test.ts:117`  |
| share_presented, share_opened, share_shared | `share/routes.ts:55-59,277`                                          | `copied-events.test.ts:373`  |
| encuentro_signup                            | `encuentros/signup-service.ts:457` (tras commit, solo alta real)     | `signup-use.test.ts:132`     |
| encuentro_leave                             | `encuentros/signup-service.ts:582` (tras commit, solo baja real)     | `signup-use.test.ts:207`     |

Lado app (solo lectura): `/upcoming` solo se pide desde las dos pantallas de Agora (`useAgoraSeen.ts:36`). La portada pide `tabla=mes&periodo=esta` sin `sede` (`useAgoraStore.ts:282-290`), tambien en la 1.9.10, asi que las versiones instaladas no inflan `olimpo_detail`. Admin y web no llaman a estas rutas.

## Requisitos

| Req             | Estado                 | Evidencia                                                                                                                                                                                                    |
| --------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| REQ-01 a REQ-05 | SATISFECHO             | tabla de eventos; ventana de 10 s en `agora-use.test.ts:272-333`                                                                                                                                             |
| REQ-06, REQ-07  | SATISFECHO             | `record-use.ts:65-89`; `member_logins` suma una fila por cada `/auth/me` (`segmentation/service.ts:262`); `record-use.test.ts:218-309`                                                                       |
| REQ-08          | SATISFECHO             | filtro `role = member` en `record-use.ts:77`; `record-use.test.ts:329` y casos de staff por ruta                                                                                                             |
| REQ-09          | SATISFECHO             | `record-use.ts:150` y `encuentro-open.ts` con catch; `record-use.test.ts:436-481` y casos "con el registro cortado" de cada ruta, que afirman `intentos() > 0`                                               |
| REQ-10          | SATISFECHO             | de los tests preexistentes solo cambian conteos, listas de tenancy y limpieza (`tenant-tables`, `0192-0195`, `0196`, `helpers.ts`, `second-tenant.ts`); `signup-service.ts` quita `joined` antes de devolver |
| REQ-11          | SATISFECHO             | `record-use.ts:133` `todayInTz` de la sede; `record-use.test.ts:191,205`                                                                                                                                     |
| REQ-12          | SATISFECHO             | `git diff --stat origin/master...HEAD` sobre app, admin y web: vacio                                                                                                                                         |
| REQ-13          | SATISFECHO             | `tenant-tables.ts:121,819`; `record-use.test.ts:504-526`; lint exit 0                                                                                                                                        |
| REQ-14          | PARTE MANUAL PENDIENTE | SQL en el repo y `control-query.test.ts`; falta correrlo en prod                                                                                                                                             |

## Artefactos, esquema y merge

- Todos los artefactos de los cuatro planes existen, tienen contenido real y estan conectados.
- Schema Drizzle (`db/schema/community-usage-days.ts`) y `0395_community_usage_days.sql` coinciden (11 columnas, clave unica de 6, indice, FKs). `test/migrations/0395-community-usage-days.test.ts` compara columnas, clave e indice.
- Migracion 0395 libre: solo esta rama la tiene en las refs locales y remotas conocidas; 0394 es la de la 229.
- Merge `55abdd437`: `share/routes.ts` conserva `media` y `background` de la 229 y el registro de la 230.
- Sin marcadores de deuda, `any`, `console.log`, `.only` ni `.skip` en los archivos de la fase.

## Observaciones (no bloquean)

- No hay constancia de que los tests nuevos se hayan vuelto a correr despues del merge con la 229. Lo cubre CI.
- `olimpo_detail` tambien se anota cuando la pantalla de Olimpo pide sola el mes pasado (tabla del mes vacia, `OlimpoPanel.vue:251`). Documentado en `olimpo-cover.ts`. La fase 231 no debe leerlo como "abrio Olimpo".
- Cada uso suma una lectura y un upsert esperados antes de responder. La lectura ordena los arranques de la persona y no se midio con `EXPLAIN`.

---

_Verificador: Claude (gsd-verifier)_
