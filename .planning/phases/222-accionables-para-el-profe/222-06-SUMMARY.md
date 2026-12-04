---
phase: 222-accionables-para-el-profe
plan: 06
subsystem: admin
tags: [accionables, admin, tipos, util-puro, componente, sketch-053]
requires: ["222-03", "222-05"]
provides:
  - "types/accionables.ts: espejo de los tipos de la API y ACCIONABLE_TEXT_LIMITS"
  - "useAccionablesApi: listTexts, saveText, resetText, saveHideBullets"
  - "utils/accionables-view.ts: buildRosterBlocks, isInGroup, rosterRowKey, bulletsToggleLabel/Icon, hasActionableGroups, ACCIONABLE_GROUP_STYLE, RESTO_TITLE"
  - "components/scheduling/AccionableGroup.vue (sketch 053 A)"
affects: [222-07, 222-08]
tech-stack:
  added: []
  patterns: ["lógica de la lista en un util puro testeado (el admin no tiene tests de componentes)"]
key-files:
  created:
    - el-templo-admin/src/types/accionables.ts
    - el-templo-admin/src/composables/useAccionablesApi.ts
    - el-templo-admin/src/utils/accionables-view.ts
    - el-templo-admin/src/utils/__tests__/accionables-view.test.ts
    - el-templo-admin/src/components/scheduling/AccionableGroup.vue
  modified:
    - el-templo-admin/src/types/scheduling.ts
    - el-templo-admin/src/types/admin.ts
    - el-templo-admin/src/composables/useAttendanceApi.ts
key-decisions:
  - "Filas del slot con borde superior por :deep(.q-item) dentro de AccionableGroup (no una clase que ponga el diálogo)"
  - "'El resto' nunca muestra viñetas aunque se le pasen (showBullets exige blockKey distinto de resto)"
metrics:
  duration: "~25 min"
  completed: 2026-12-03
requirements-completed: [ACC-01, ACC-02, ACC-03]
---

# Phase 222 Plan 06: Base del admin para los accionables Summary

El admin ya tiene los tipos espejo, el cliente de las rutas nuevas, la lógica pura que reparte las filas de la clase en bloques (probada con mutaciones) y el componente del bloque según el sketch 053 A. `SlotDetailDialog.vue` y `MemberTags.vue` no se tocaron (es el plan 07).

## Commits

| Tarea | Commit | Mensaje |
|---|---|---|
| 1 | `dd1f98aea` | feat(222-06): tipos, cliente y lógica pura de los bloques de la lista por accionables |
| 2 | `fd4120b86` | feat(222-06): componente AccionableGroup del sketch 053 A |

## Qué se hizo

- `types/accionables.ts`: `AccionableGroupKey`, `AccionableBullet`, `AccionableText`, `AccionableGroupMember`, `AccionableGroupView`, `AccionablesView`, `AccionableTextItem` y `ACCIONABLE_TEXT_LIMITS` (context 160, lead 40, body 280, 3 viñetas; fuente nombrada en el comentario).
- `SlotDetailView.accionables?`, `AdminUser.accionablesHideBullets?` y el tipo de respuesta de `getSlotAttendance` suman los campos de la fase.
- `useAccionablesApi`: `listTexts` (devuelve `data.groups`), `saveText` (PUT), `resetText` (DELETE), `saveHideBullets` (PUT `{ hideBullets }`, devuelve el valor guardado). Errores propagados.
- `accionables-view.ts` (imports relativos): bloques en el orden de la API + "El resto" al final, alumnos en dos grupos repetidos con su dato, integrantes ausentes de las filas descartados (lista de espera), grupos sin filas descartados.
- `AccionableGroup.vue`: banda izquierda de 4 px, encabezado con tinte, ícono (`text-transform: none`), título, contador redondo, contexto y viñetas `<strong>lead</strong>, body` solo con interpolación. `aria-label` "Nuevo, 2 alumnos" (singular "1 alumno"). Con las viñetas ocultas el contexto pierde el margen inferior (como en `A-ocultas.png`).

## Verificación

- Test del admin: 17/17 verdes (`accionables-view.test.ts`, vitest de la API).
- `vue-tsc`: 42 líneas con `error TS` antes y después (línea base idéntica, ninguna de los archivos tocados), corrido tras cada tarea.
- eslint 0 y prettier ok en los 8 archivos. `grep "from 'src/"` en el util y su test: sin resultados.
- Componente: `v-html` 0, `lang="scss"` 0, `ACCIONABLE_GROUP_STYLE` presente, grep de azul/primary 0.

## Mutaciones (copia en el scratchpad, restauración con `cp`)

| # | Mutación | Resultado |
|---|---|---|
| 1 | "resto" primero en `buildRosterBlocks` | ROJO: 3 casos (orden y "resto" al final; conserva título/contexto; integrante ausente) |
| 2 | no repetir al alumno en dos grupos | ROJO: 2 casos (orden/bloques; fila 3 en los dos grupos con su dato) |
| 3 | invertir `bulletsToggleLabel` | ROJO: 1 caso (el texto dice la acción) |

Restaurado tras cada una; el test volvió a 17/17.

## Deviations from Plan

**1. [Proceso] Util escrito antes que el test**
- Escribí el util y después el test, así que no hubo un RED previo separado en commit. La honestidad del test se verificó con las 3 mutaciones del plan (todas muerden). Un solo commit por tarea, como pide el plan.

**2. [Detalle] Contexto sin margen inferior con viñetas ocultas**
- No estaba en el plan; sale del sketch (`.hb .A .gh .ctx { margin-bottom: 0 }`).

## Dudas para Franco

Ninguna.

## Known Stubs

Ninguno (el componente todavía no está conectado al diálogo: es el plan 07).

## Threat Flags

Ninguno. T-222-19 mitigado (solo interpolación, `v-html` 0). T-222-20 aceptado.

## Self-Check: PASSED

- Archivos creados y modificados presentes; commits `dd1f98aea` y `fd4120b86` en `feat/222-accionables`.
