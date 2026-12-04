---
phase: 222-accionables-para-el-profe
plan: 08
subsystem: admin
tags: [accionables, admin, configuracion, textos, uat]
requires: ["222-06", "222-07"]
provides:
  - "Pantalla Configuración → Accionables del profe (owner y admin) para editar contexto y 3 viñetas de cada grupo"
  - "utils/accionables-texts-form.ts: textErrors, textsEqual, cloneText"
  - "222-UAT.md para Franco"
affects: []
tech-stack:
  added: []
  patterns: ["validación del formulario en un util puro testeado con los límites de ACCIONABLE_TEXT_LIMITS (sin números a mano)"]
key-files:
  created:
    - el-templo-admin/src/utils/accionables-texts-form.ts
    - el-templo-admin/src/utils/__tests__/accionables-texts-form.test.ts
    - el-templo-admin/src/components/settings/AccionableTextEditor.vue
    - el-templo-admin/src/pages/AccionablesTextosPage.vue
    - .planning/phases/222-accionables-para-el-profe/222-UAT.md
  modified:
    - el-templo-admin/src/router/routes.ts
    - el-templo-admin/src/config/templo-config.ts
key-decisions:
  - "El editor manda el texto recortado (trim) a la API; la comparación de 'hay cambios' ignora espacios de los bordes"
  - "Con maxlength en los q-input el error de 'demasiado largo' no se ve al escribir, pero textErrors lo conserva (pegados, textos viejos)"
metrics:
  duration: "~30 min"
  completed: 2026-12-03
requirements-completed: [ACC-05]
---

# Phase 222 Plan 08: Pantalla de textos de los accionables y UAT Summary

Owner y admin editan desde Configuración → "Accionables del profe" la línea de contexto y las tres viñetas de cada grupo, con validación, vista previa y vuelta al texto original con confirmación; el UAT de la fase quedó escrito para Franco.

## Commits

| Tarea | Commit | Mensaje |
|---|---|---|
| 1 | `f81c0e77b` | feat(222-08): pantalla Accionables del profe para que gerencia edite los textos de los grupos |
| 2 | `e99392a31` | docs(222-08): UAT de la fase 222 para Franco |

## Qué se hizo

- `accionables-texts-form.ts` (imports relativos): `textErrors` (contexto obligatorio y máximo, y por viñeta comienzo/resto obligatorio y máximo, más "Tienen que ser 3 viñetas" como defensa), `textsEqual` (recorta espacios) y `cloneText` (copia profunda). Los límites salen de `ACCIONABLE_TEXT_LIMITS`.
- `AccionableTextEditor.vue`: tarjeta con borde izquierdo del color del grupo e ícono de `ACCIONABLE_GROUP_STYLE`, insignia "Editado" si `isCustom`, `q-input` con `maxlength` y `counter`, vista previa "Así lo ve el profe" por interpolación (`v-html` 0), errores en rojo, "Guardar" (apagado sin cambios o con errores) y "Volver al texto original" (apagado si no está editado, con `$q.dialog` de confirmación). Errores de la API con `extractError` + notify + `log.error`. El borrador se reinicia con un `watch` sobre `item`.
- `AccionablesTextosPage.vue`: banner explicativo, carga con spinner, error con "Reintentar", un editor por ítem en el orden de la API; `saved` reemplaza el ítem. "El resto" no aparece porque la API no lo manda.
- Ruta `configuracion/accionables` (`allowedRoles` admin y owner) e ítem del menú "Accionables del profe" (`checklist`, `DUENO_ROLES`), ambos después de "Reglas de precio".
- `222-UAT.md`: 18 pruebas en 6 secciones (cubren los 6 criterios del ROADMAP), 5 preguntas en "Para decidir", lo comprobado sin navegador y la nota de merge (migración 0376, `ENTRADAS_BASELINE` 638 con master en 634 al rebasar).

## Verificación

- Tests del admin: `accionables-texts-form` 17/17 y `accionables-view` 17/17 (34 verdes).
- eslint 0 y prettier ok en los 6 archivos. `vue-tsc`: 42 líneas con `error TS` (línea base), ninguna de `accionables-texts-form|AccionableTextEditor|AccionablesTextosPage|router/routes|templo-config`.
- Greps: `v-html` 0, `console.` 0, `configuracion/accionables` 1 en `routes.ts` y 1 en `templo-config.ts`, `resetText` presente en el editor.
- `222-UAT.md`: existe, 18 pruebas, "Para decidir" con 5 puntos, `ranking` 0.
- Fase completa: `git diff --name-only origin/master..HEAD` sin archivos de `el-templo-app/`, de `el-templo-api/src/modules/aura/` ni de `package.json`/lockfiles.

## Mutaciones (copia en el scratchpad, restauración con `cp`, `diff` confirmó la restauración)

| # | Mutación | Resultado |
|---|---|---|
| 1 | tope del contexto en `LIMITS.context + 1` | ROJO: cae "contexto de 161 caracteres pasa el límite de 160" |
| 2 | `textsEqual` sin `.trim()` | ROJO: cae "ignora espacios de los bordes" |

## Deviations from Plan

**1. [Proceso] Util escrito después del test pero sin correr un RED separado**
- Escribí el test primero y el util enseguida, sin ejecutar el test contra un módulo inexistente. La honestidad del test se verificó con las dos mutaciones del plan, que muerden. Un solo commit por tarea, como pide el plan.

**2. [Criterio] "Para decidir" con 5 puntos, no 4**
- El plan pedía los puntos 2 a 5 de "Para mirar primero". Sumé el punto del orquestador sobre los encabezados "Reservados (n)" y "Sesiones de Prueba (n)" que desaparecen (plan 07), como indicó el prompt. El punto 5 de DECISIONES (lista de espera) es la Pregunta 4.

## Dudas para Franco

Ninguna nueva: las 5 preguntas abiertas están en `222-UAT.md`, sección 3.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno. T-222-24 mitigado (`allowedRoles` admin y owner, menú con `DUENO_ROLES`, la autoridad sigue en la API). T-222-25 mitigado (interpolación de Vue, `v-html` 0). T-222-26 aceptado (la API valida igual).

## Lo que no se probó

No se abrió la pantalla en un navegador: la comparación visual y el flujo guardar/volver al original quedan para el UAT (pruebas 12 a 14). El test de integración `accionables-texts.test.ts` (plan 02) sigue pendiente de CI.

## Self-Check: PASSED

- Archivos creados presentes: util, test, editor, página, `222-UAT.md`; rutas y menú modificados.
- Commits `f81c0e77b` y `e99392a31` presentes en `feat/222-accionables`.
