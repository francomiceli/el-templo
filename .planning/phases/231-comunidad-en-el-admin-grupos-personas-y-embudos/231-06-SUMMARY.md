---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
plan: 06
subsystem: api
tags: [analytics, comunidad, embudos, compartir, encuentros, tenancy]
requires: ["231-01", "231-02", "231-03", "231-04", "231-05"]
provides:
  - shareFunnel y encuentros en GET /api/admin/analytics/community/numbers (la respuesta queda con los diez bloques)
metrics:
  commits: ["51023d110", "31f2fffda"]
  completed: 2026-12-22
---

# Phase 231 Plan 06: embudo de compartir, embudo por encuentro y cierre de la respuesta Summary

Los dos embudos que no salen de las asistencias (B-5): compartir por tipo de pieza y encuentros por encuentro. `CommunityNumbers` ya tiene los diez bloques del contrato y el schema los declara todos: los planes 07 a 11 no le agregan campos.

## Commits

| Tarea | Commit      | Contenido                                                                                                                                   |
| ----- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `51023d110` | `community-share-funnel.ts`, `placeResolver` en `community-people.ts`, `shareFunnel` en tipos, schema y fachada, `seedSharePiece`, test     |
| 2     | `31f2fffda` | `community-encuentros-funnel.ts`, `encuentros` en tipos, schema y fachada, fixtures de encuentros, tests de encuentros, admin_sede y ISO-03 |

## Firmas

```ts
// community-people.ts (puro)
type Place = Pick<PersonInPeriod, "branchId" | "country">
type PlaceOf = (userId: number, homeBranchId: number) => Place
placeResolver(fichas.current, dataset.branches): PlaceOf   // ficha de la quincena o, si no asistió, sede de ficha (PD-24)
// community-share-funnel.ts
loadShareFunnel(db, ctx, period, placeOf, scope): Promise<ShareFunnelBlock>
// community-encuentros-funnel.ts
loadEncuentrosFunnel(db, ctx, period, placeOf, scope, now): Promise<EncuentrosBlock>
// fixtures (_community-fixtures.ts)
seedSharePiece(app, { userId, kind, presentedAt?, openedAt?, sharedAt?, ref?, ctx? })
seedEncuentroOf(app, { dates, title?, country?, status?, publishQueuedAt?, groupCreatedAt?, groupId?, encuentroId?, ctx? }): { groupId, encuentroIds }
seedNotice(app, { userId, kind, refId, readAt?, title?, ctx? }) / seedSignup(app, { encuentroId, userId, status, ctx? })
```

- Compartir: una consulta a `share_pieces` con inner join a `users` (alumno, sin borrar) y a `branches` (zona de la sede de ficha), `tenantWhere` en los tres. Por persona y tipo se guardan los tres pasos alcanzados en alguna pieza (primer instante dentro de la quincena según el día de su sede); `chainOf` cuenta cada paso solo si pasó los medidos anteriores. Tabla `SHARE_ROWS`: Mi semana mide los tres; Logro, Mi mes e Invitación, abrir y compartir; Tu 2026, ver y compartir. El resto: `unmeasured("share.step")`.
- Encuentros: encuentros `activo` de la quincena y del país (el del alcance o, con solo una sede, el de esa sede), una consulta de avisos (`user_id`, `kind`, `ref_id`, `read_at`) y una de inscripciones, ambas con join a `users`. `encuentro_publicado` se indexa por GRUPO; recordatorio y último llamado, por ENCUENTRO, en mapas separados. Leyeron = avisados que leyeron alguno de los tres. Anotados = cualquier inscripción (baja incluida); siguen = alguna en `asiste`. `notNotified` = anotados que no están en avisados.
- Más de 90 días (`INBOX_RETENTION_DAYS`, desde `publish_push_queued_at` o, si falta, la creación del grupo): `notified`, `read` y `notNotified` en sin medir (`encuentros.notice`); anotados y siguen se miden.
- Fachada: `placeOf` se arma una vez después de `prepare()` y los dos cargadores corren en paralelo entre sí.

## Tests (contra el MySQL en memoria, DB_PORT=3307)

Una sola corrida con los 13 archivos de Comunidad y de ISO-03 de analytics: **355 de 355**.

| Archivo                                                                                                                                 | Resultado    |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| community-share-funnel.test.ts (nuevo)                                                                                                  | 12 de 12     |
| community-encuentros-funnel.test.ts (nuevo)                                                                                             | 18 de 18     |
| community-access.test.ts (+1 caso)                                                                                                      | 41 de 41     |
| iso-03-analytics.test.ts (+2 casos)                                                                                                     | 75 de 75     |
| community-groups, comparisons, near, comeback, class-funnels, people, people-facts, community.test.ts, iso-03-cobertura-analytics-resto | todos verdes |

`tsc --noEmit` 0 errores y prettier limpio sobre mis archivos; `grep -iE "barra|daily_challenge" community-*.ts` sin resultados. NO corrí `lint:tenant` ni el chequeo de tipos de tests. Gates de tenancy sin cambio (673, 70, 25): solo sumé `it`, ningún `describe` con clave de ruta ni ruta nueva.

## Mutaciones (5, todas restauradas y comprobadas con `diff`)

| Mutación                                                                | Resultado                                            |
| ----------------------------------------------------------------------- | ---------------------------------------------------- |
| compartir: día UTC en vez del día de la zona de la sede                 | muere (23:30 del domingo)                            |
| encuentros: recordatorio indexado por id del grupo                      | muere (2: mismo grupo y ids que coinciden)           |
| encuentros: el recordatorio leído suma aunque no recibió la publicación | muere (1)                                            |
| encuentros: sin `inScope` (todas las personas de todas las sedes)       | muere (admin_sede, respuesta entera antes y después) |
| encuentros: sin `tenantWhere` de `member_notifications`                 | muere (ISO-03: intruso con aviso del gimnasio 2)     |

No mutado por el tope: el `tenantWhere` de `share_pieces` e inscripciones (los protege la fila intrusa de ISO-03, sin mutación comprobada), la regla de 90 días y el filtro por país del encuentro.

## Desviaciones

1. **Los cargadores corren después de `prepare()`, no en paralelo con el dataset.** `placeOf` necesita las fichas, que salen del dataset; entre sí sí van en `Promise.all`. No hay consultas repetidas.
2. **`placeResolver` vive en `community-people.ts`**, al lado de `inScope` (que es el único que decide el alcance). La fachada lo arma; los cargadores solo llaman a `inScope(placeOf(...), scope)`.
3. **Una consulta extra a `branches`** dentro de `loadEncuentrosFunnel` solo cuando el alcance trae sede y no país (dueño con una sede): el país del encuentro es el de esa sede. Con país en el alcance no consulta.
4. **Fixtures propias de encuentros** (`seedEncuentroOf`, `seedNotice`, `seedSignup`) en vez de las de `test/encuentros/_fixtures`: aquellas solo siembran El Templo y no dejan fijar ids ni sembrar el gimnasio 2.
5. **El caso "sin encuentros"** pide los números con `now` 400 días adelante (la quincena más nueva de entonces no tiene ninguno): no depende del orden de los tests.
6. **El caso de admin_sede va al FINAL de `community-access.test.ts`** y siembra sus propias sedes: sembrar gente de Argentina antes rompería las cuentas exactas de otros casos.
7. Trailer `Co-Authored-By: Claude Opus 5.6` como piden las reglas del pedido.
8. Este SUMMARY pasa de 150 líneas por el JSON de ejemplo que pide el plan.

## Known Stubs / Threat Flags

Ninguno. T-231-18: `tenantWhere` en cada tabla y join, con la fila intrusa de ISO-03. T-231-36: la respuesta entera del admin_sede es igual antes y después de sembrar otra sede (asistencias, regalos, listas, ingresos, plan, pieza y encuentros), y el mismo pedido sin sede cambia en los diez bloques. T-231-19: filtro por `encuentros.country` (España no aparece en Argentina y al revés). T-231-20: de la bandeja solo se leen `user_id`, `kind`, `ref_id` y `read_at`; un test busca el título y el cuerpo sembrados en el cuerpo crudo.

## Lecciones para los planes siguientes

- Un encuentro es de todo el país: en cada pedido aparecen también los de los otros casos del archivo. Leer la fila por `key` (`enc_<id>`), nunca por posición.
- Para probar que el id de un grupo y el de un encuentro no se confunden, fijar los ids a mano con un valor lejano (`groupId: 800000` y `encuentroId: 800000`); los autoincrement de las dos tablas arrancan igual y chocan solos en una base vacía.
- `Measured<T>` sin medir lleva todo en null: el recorrido de `measured === false` exige razón con texto y que ningún valor sea número. Vive al final de `community-encuentros-funnel.test.ts` y se puede copiar a la pantalla.
- Para que la respuesta de admin_sede "no pase en vacío": sembrar una visita de la semana 2 (día 8) de quien da y de quien mira, así la vuelta cambia; `near.unanswered` exige 3 asistencias de quien solo abrió la app.
- ISO-03: `sembrarDanDeComunidad` ahora también siembra un encuentro, un aviso, una inscripción y una pieza por gimnasio, más tres filas del gimnasio 2 que nombran a un alumno de El Templo. Cada test del archivo cuesta unos 2 s (limpia y resiembra): el archivo entero tarda unos 200 s.
- `community-groups.test.ts` da 43 de 43: las aserciones de porcentajes ya estaban arregladas antes de este plan.
- Con una sede de España el pedido necesita `quincena: cur.start`: la quincena de Madrid puede ser otra cerca del lunes 00:00.

## Dudas para Franco

Ninguna bloqueante. Menor: si un grupo de encuentros nunca encoló su aviso (`notify_on_publish` apagado) y tiene más de 90 días, el paso "Recibieron el aviso" dice "sin medir" aunque nunca hubo aviso; se decidió así porque la regla del plan cae a la creación del grupo.

## Ejemplo de respuesta (datos inventados)

`GET /api/admin/analytics/community/numbers?country=AR&branchId=7`. Las listas repetidas se acortan a uno o dos elementos; cada elemento tiene su forma completa. Los pasos sin medir llevan `measured: false`, `reason` y `since`, y todo lo demás en `null`.

```json
{
  "quincena": {
    "start": "2026-12-07",
    "end": "2026-12-20",
    "label": "7 al 20 de diciembre"
  },
  "previous": {
    "start": "2026-11-23",
    "end": "2026-12-06",
    "label": "23 de noviembre al 6 de diciembre"
  },
  "options": [
    {
      "start": "2026-12-07",
      "end": "2026-12-20",
      "label": "7 al 20 de diciembre"
    }
  ],
  "scope": {
    "branchId": 7,
    "branchName": "Calle Ejemplo 123",
    "country": "AR"
  },
  "currentStateNote": "La foto, la respuesta al cartel y las notificaciones son las de hoy, también cuando mirás una quincena anterior.",
  "groups": {
    "attended": { "current": 6, "previous": 6 },
    "items": [
      {
        "key": "gives",
        "label": "Dan",
        "definition": "Regalaron Aura al menos una vez",
        "listKey": "group.gives",
        "current": { "numerator": 2, "denominator": 6, "pct": 33 },
        "previous": { "numerator": 2, "denominator": 6, "pct": 33 }
      },
      {
        "key": "watches",
        "label": "Miran",
        "definition": "Abrieron la lista de una clase y no regalaron",
        "listKey": "group.watches",
        "current": { "numerator": 2, "denominator": 6, "pct": 33 },
        "previous": { "numerator": 2, "denominator": 6, "pct": 33 }
      }
    ]
  },
  "movement": {
    "moved": { "numerator": 0, "denominator": 6, "pct": 0 },
    "rows": [
      {
        "key": "gives",
        "label": "Dan",
        "total": 2,
        "cells": [
          {
            "key": "gives",
            "label": "Dan",
            "count": 2,
            "listKey": "move.gives.gives"
          },
          {
            "key": "watches",
            "label": "Miran",
            "count": 0,
            "listKey": "move.gives.watches"
          }
        ]
      }
    ]
  },
  "traits": {
    "gives": { "current": 2, "previous": 2 },
    "watches": { "current": 2, "previous": 2 },
    "rows": [
      {
        "key": "received_peer",
        "label": "Recibió Aura de un compañero",
        "current": {
          "group": {
            "numerator": 0,
            "denominator": 2,
            "pct": 0,
            "pctExact": 0
          },
          "rest": { "numerator": 0, "denominator": 2, "pct": 0, "pctExact": 0 },
          "difference": 0,
          "excluded": 0
        },
        "previous": {
          "group": {
            "numerator": 0,
            "denominator": 2,
            "pct": 0,
            "pctExact": 0
          },
          "rest": { "numerator": 0, "denominator": 2, "pct": 0, "pctExact": 0 },
          "difference": 0,
          "excluded": 0
        },
        "mark": { "code": "few", "label": "Son muy pocos" }
      }
    ]
  },
  "near": {
    "rows": [
      {
        "key": "accepted",
        "label": "Aceptaron el cartel y no usan comunidad",
        "definition": "Vinieron 3 o más veces, abren la app, no abrieron listas ni regalaron.",
        "aside": false,
        "listKey": "near.accepted",
        "current": 0,
        "previous": 0
      },
      {
        "key": "unanswered",
        "label": "Todavía no respondieron el cartel",
        "definition": "Lo mismo, pero nunca dijeron si quieren aparecer.",
        "aside": false,
        "listKey": "near.unanswered",
        "current": 1,
        "previous": 1
      }
    ]
  },
  "comeback": {
    "rows": [
      {
        "key": "list",
        "label": "Mirar la lista de la clase",
        "measured": true,
        "reason": null,
        "since": null,
        "current": { "numerator": 0, "denominator": 0, "pct": null },
        "previous": { "numerator": 0, "denominator": 0, "pct": null },
        "dropped": { "numerator": 0, "denominator": 0, "pct": null }
      },
      {
        "key": "share",
        "label": "Compartir",
        "measured": false,
        "reason": "Hay registro desde el 15 de diciembre. Falta completar cuatro semanas.",
        "since": "2026-12-15",
        "current": null,
        "previous": null,
        "dropped": null
      }
    ]
  },
  "giftFunnel": {
    "previousGave": { "numerator": 0, "denominator": 5, "pct": 0 },
    "steps": [
      {
        "key": "attended",
        "label": "Asistencias",
        "worst": false,
        "lost": null,
        "measured": true,
        "reason": null,
        "since": null,
        "all": { "count": 18, "ratio": null },
        "qr": { "count": 18, "ratio": null },
        "manual": { "count": 0, "ratio": null },
        "wellhub": { "count": 0, "ratio": null }
      },
      {
        "key": "gift_sheet",
        "label": "Abrió la hoja de regalar",
        "worst": false,
        "lost": null,
        "measured": false,
        "reason": "Se sabrá cuando haya cuatro semanas del registro nuevo. La pérdida grande está antes o después de este paso, y hoy no se distingue.",
        "since": "2026-12-22",
        "all": null,
        "qr": null,
        "manual": null,
        "wellhub": null
      }
    ]
  },
  "listFunnel": {
    "steps": [
      {
        "key": "attended",
        "label": "Asistencias",
        "worst": false,
        "lost": null,
        "current": { "count": 18, "ratio": null },
        "previous": { "count": 18, "ratio": null }
      },
      {
        "key": "has_app",
        "label": "El alumno tiene la app",
        "worst": false,
        "lost": 3,
        "current": {
          "count": 15,
          "ratio": { "numerator": 15, "denominator": 18, "pct": 83 }
        },
        "previous": {
          "count": 15,
          "ratio": { "numerator": 15, "denominator": 18, "pct": 83 }
        }
      }
    ]
  },
  "shareFunnel": {
    "since": "2026-12-15",
    "rows": [
      {
        "key": "week",
        "label": "Mi semana",
        "steps": [
          {
            "key": "saw",
            "label": "La vieron",
            "measured": true,
            "reason": null,
            "since": null,
            "value": { "count": 1, "ratio": null }
          },
          {
            "key": "opened",
            "label": "La abrieron",
            "measured": true,
            "reason": null,
            "since": null,
            "value": {
              "count": 1,
              "ratio": { "numerator": 1, "denominator": 1, "pct": 100 }
            }
          },
          {
            "key": "shared",
            "label": "La compartieron",
            "measured": true,
            "reason": null,
            "since": null,
            "value": {
              "count": 1,
              "ratio": { "numerator": 1, "denominator": 1, "pct": 100 }
            }
          }
        ]
      },
      {
        "key": "year",
        "label": "Tu 2026",
        "steps": [
          {
            "key": "saw",
            "label": "La vieron",
            "measured": true,
            "reason": null,
            "since": null,
            "value": { "count": 0, "ratio": null }
          },
          {
            "key": "opened",
            "label": "La abrieron",
            "measured": false,
            "reason": "La app no registra este paso en esta pieza.",
            "since": null,
            "value": null
          },
          {
            "key": "shared",
            "label": "La compartieron",
            "measured": true,
            "reason": null,
            "since": null,
            "value": {
              "count": 0,
              "ratio": { "numerator": 0, "denominator": 0, "pct": null }
            }
          }
        ]
      }
    ]
  },
  "encuentros": {
    "rows": [
      {
        "key": "enc_41",
        "title": "Encuentro de ejemplo",
        "date": "2026-12-13",
        "notNotified": 0,
        "steps": [
          {
            "key": "notified",
            "label": "Recibieron el aviso",
            "measured": true,
            "reason": null,
            "since": null,
            "value": { "count": 1, "ratio": null }
          },
          {
            "key": "read",
            "label": "Leyeron algún aviso",
            "measured": true,
            "reason": null,
            "since": null,
            "value": {
              "count": 1,
              "ratio": { "numerator": 1, "denominator": 1, "pct": 100 }
            }
          },
          {
            "key": "viewed",
            "label": "Vieron el encuentro",
            "measured": false,
            "reason": "Se sabrá cuando haya cuatro semanas del registro nuevo.",
            "since": "2026-12-22",
            "value": null
          },
          {
            "key": "signed",
            "label": "Se anotaron",
            "measured": true,
            "reason": null,
            "since": null,
            "value": { "count": 1, "ratio": null }
          },
          {
            "key": "listed",
            "label": "Siguen en lista",
            "measured": true,
            "reason": null,
            "since": null,
            "value": {
              "count": 1,
              "ratio": { "numerator": 1, "denominator": 1, "pct": 100 }
            }
          },
          {
            "key": "attended",
            "label": "Fueron",
            "measured": false,
            "reason": "No se toma asistencia en los encuentros.",
            "since": null,
            "value": null
          }
        ]
      }
    ]
  },
  "cuts": {
    "dimensions": [
      {
        "key": "tenure",
        "label": "Antigüedad",
        "note": null,
        "rows": [
          {
            "key": "lt1m",
            "label": "Menos de 1 mes",
            "listKey": "cut.tenure.lt1m",
            "few": true,
            "current": {
              "total": 5,
              "gives": { "numerator": 2, "denominator": 5, "pct": 40 },
              "watches": { "numerator": 2, "denominator": 5, "pct": 40 },
              "appOnly": { "numerator": 1, "denominator": 5, "pct": 20 },
              "comparison": null
            },
            "previous": {
              "total": 5,
              "gives": { "numerator": 2, "denominator": 5, "pct": 40 },
              "watches": { "numerator": 2, "denominator": 5, "pct": 40 },
              "appOnly": { "numerator": 1, "denominator": 5, "pct": 20 },
              "comparison": null
            },
            "mark": { "code": "few", "label": "Son muy pocos" }
          }
        ]
      },
      {
        "key": "plan",
        "label": "Plan",
        "note": null,
        "rows": [
          {
            "key": "none",
            "label": "Sin plan vigente",
            "listKey": "cut.plan.none",
            "few": true,
            "current": {
              "total": 5,
              "gives": { "numerator": 2, "denominator": 5, "pct": 40 },
              "watches": { "numerator": 2, "denominator": 5, "pct": 40 },
              "appOnly": { "numerator": 1, "denominator": 5, "pct": 20 },
              "comparison": null
            },
            "previous": {
              "total": 5,
              "gives": { "numerator": 2, "denominator": 5, "pct": 40 },
              "watches": { "numerator": 2, "denominator": 5, "pct": 40 },
              "appOnly": { "numerator": 1, "denominator": 5, "pct": 20 },
              "comparison": null
            },
            "mark": { "code": "few", "label": "Son muy pocos" }
          }
        ]
      }
    ]
  }
}
```

## Self-Check: PASSED

Archivos creados (`community-share-funnel.ts`, `community-encuentros-funnel.ts` y sus dos tests) y commits `51023d110` y `31f2fffda` presentes; worktree limpio salvo este SUMMARY.
