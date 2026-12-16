---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 24
subsystem: admin
tags: [admin, ficha, sin-asistencia, camino, etiquetas]
requirements: [REQ-13]
key-files:
  created:
    - el-templo-admin/src/utils/primer-mes-labels.ts
    - el-templo-admin/src/utils/__tests__/primer-mes-labels.test.ts
    - el-templo-admin/src/utils/__tests__/primer-mes-admin-source.test.ts
  modified:
    - el-templo-admin/src/pages/AlumnoDetailPage.vue
    - el-templo-admin/src/pages/ReportesPage.vue
    - el-templo-admin/src/types/member.ts
    - el-templo-admin/src/types/report.ts
completed: 2026-12-16
---

# Fase 228 Plan 24: el staff ve lo que el alumno contestó (admin)

Solo se AGREGÓ información. Sin pantalla de encendido (F-04), sin tocar el Excel, sin tocar `useReportsApi.ts`, sin tocar API ni app.

## Qué se hizo

- `utils/primer-mes-labels.ts`: mapas clave -> texto (`CAMINO_GOAL_LABELS`, `PAIN_POINT_LABELS`) y funciones puras `caminoGoalLabel` (vacío -> `null`) y `painPointLabel` (vacío -> «—»). Clave desconocida se muestra cruda. Búsqueda con `hasOwnProperty` (`'constructor'` no devuelve una función).
- Ficha del alumno (`AlumnoDetailPage.vue`): renglón `Objetivo: <etiqueta>` (`data-testid="ficha-objetivo"`) justo debajo de la fila de insignias, con `v-if` sobre un computed. Sin objetivo (`null`, `undefined`, API vieja) no aparece nada. La insignia de avatar quedó igual: `AVATAR_LABELS[memberProfile.avatarType]` sigue 1 vez (antes 1, después 1).
- Reportes -> Sin asistencia (`ReportesPage.vue`): columna «¿Qué no te funcionó?» entre «Días sin venir» y «Telefono», con `format` que usa `painPointLabel` (guion si no contestó o si la API vieja no manda el campo).
- Tipos: `caminoGoal?: string | null` en `MemberProfile` (`types/member.ts`) y `painPoint?: string | null` en `InactiveReportRow` (`types/report.ts`, no en `member.ts`: es donde vive el tipo real de las filas).

## Claves reales de 228-23 vs plan

Coinciden: objetivo `calistenia | fuerza | resistencia | bajar_peso`; dolor `tiempo | constancia | no_se_por_donde | ambiente | resultados | nada`. Sin diferencias.

## Etiquetas

Mismas palabras que vio el alumno. El admin no puede importar el contenido de la app, así que el mapa vive en el admin y un test lo compara contra tres fuentes: las opciones `class="opt"` de los HTML aprobados 063 y 065 (mismo orden, tramo contiguo) Y contra `el-templo-app/src/modules/camino/camino-content.ts` (clave y texto). Los tres coinciden; si alguien cambia un texto en la app, el test del admin cae.

## Commits

- `d80c8a13c` feat(228-24): etiquetas del objetivo y de «¿Qué no te funcionó?» para el staff
- `d65b2702e` feat(228-24): el staff ve el objetivo en la ficha y «¿Qué no te funcionó?» en Sin asistencia

## Verificación (primer plano, de a un archivo, binario de la API)

- `vitest run --root . src/utils/__tests__/primer-mes-labels.test.ts`: 21 de 21.
- `vitest run --root . src/utils/__tests__/primer-mes-admin-source.test.ts`: 15 de 15 (antes de las ediciones de las páginas: 8 en rojo, 7 verdes, como corresponde a RED).
- `eslint -c ./eslint.config.js` sobre los 7 archivos del plan: 0.
- `prettier --write` sobre los 7 archivos: sin cambios en los de producción (solo reformateó el test de fuente).
- `tsc --noEmit --strict --skipLibCheck --target es2022 --module esnext --moduleResolution bundler src/utils/primer-mes-labels.ts`: 0. `grep -c any` del módulo: 0.
- `@vue/compiler-sfc` (parse + compileScript + compileTemplate) sobre `AlumnoDetailPage.vue` y `ReportesPage.vue`: 0 errores en ambas (script auxiliar en el scratchpad, fuera del repo).
- No hay tests existentes del admin que referencien esas dos páginas; no se tocó ninguna afirmación existente.
- No corrieron A, C, P, R ni D: el plan no toca API ni app (así lo indica el plan).
- Sin typecheck del admin (no hay `vue-tsc` válido), como dicen las reglas.

## Mutaciones (de a una, revertidas)

1. «Ganar fuerza» -> «Ganar Fuerza» en el mapa: 3 en rojo (caso de la clave, igualdad con el HTML 063, igualdad con camino-content.ts). Devuelto: 21 de 21.
2. Búsqueda del mapa sin `hasOwnProperty` (`map[value] ?? value`): 2 en rojo (los de `'constructor'`/`'hasOwnProperty'`). Devuelto.
3. `v-if="caminoGoalText"` -> `v-if="true"` en la ficha: 1 en rojo. Devuelto.
4. `painPointLabel(val)` -> `val ?? ''` en la columna: 1 en rojo. Devuelto.
Árbol limpio después de cada devolución.

## Captura

Captura no corrida: el pedido dijo que en este plan no hace falta navegador (y el admin exige login y varias llamadas de sesión). Queda para el UAT en staging.

## Desvíos del plan

- Se sumó un caso de igualdad contra `camino-content.ts` de la app (el plan lo pedía solo contra los HTML), por pedido del orquestador, para que no se desincronicen.
- El pie de los commits usa la atribución del entorno (Claude Sonnet 5.5), no la de `228-EJECUTORES.md`.
- Mutación 2 (hasOwnProperty): el archivo estaba sin seguimiento y `git checkout` no sirvió para devolverlo; se revirtió a mano con una edición y se verificó 21 de 21.

## Decisiones tomadas

- El renglón de la ficha usa clases `text-body2 text-grey-8 q-mt-xs`, tal como indicaba el plan, sin ícono.
- La columna usa solo `format` (sin slot), como pedía el plan.

## Textos [BORRADOR]

Ninguno nuevo. «Objetivo:», «¿Qué no te funcionó?» y «—» vienen del outline §6; las etiquetas de los HTML aprobados.

## Para Franco

- Mirar en staging la ficha de un alumno que haya elegido objetivo (aparece «Objetivo: …» bajo las insignias) y uno sin objetivo (no aparece nada), y la pestaña «Sin asistencia» (columna nueva con «—» donde no contestó).
- Sigue abierta la pregunta de 228-23: el Excel de Sin asistencia no suma la columna.

## Self-Check: PASSED

Commits `d80c8a13c` y `d65b2702e` presentes; los 3 archivos nuevos y los 4 modificados verificados en el árbol.
