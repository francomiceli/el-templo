---
phase: 219-encuentros
plan: 16
subsystem: admin
tags: [vue, quasar, encuentros, wizard, r2-upload]
requires:
  - phase: 219-14
    provides: utils/encuentro-wizard.ts, useEncuentrosApi, ENCUENTROS_ADMIN_COPY, EncuentroCardPreview, ENCUENTRO_COVERS
  - phase: 219-15
    provides: EncuentroWizard.vue con pasos 1 a 3 y el contrato de los pasos
provides:
  - Pasos 4 a 7 del paso a paso (Dónde, Para quiénes, Portada, Avisos y publicar)
  - Publicar (alta) y Guardar cambios (edición de una fecha) con los eventos published y saved
  - placeLabelOf y previewInputs (utils) para las vistas previas
affects: [219-17]
tech-stack:
  added: []
  patterns: [paso = componente que recibe form/editing y emite patch, vista previa armada por función pura]
key-files:
  created:
    - el-templo-admin/src/components/comunidad/wizard/WizardStepDonde.vue
    - el-templo-admin/src/components/comunidad/wizard/WizardStepQuienes.vue
    - el-templo-admin/src/components/comunidad/wizard/WizardStepPortada.vue
    - el-templo-admin/src/components/comunidad/wizard/WizardStepAvisos.vue
  modified:
    - el-templo-admin/src/components/comunidad/EncuentroWizard.vue
    - el-templo-admin/src/constants/encuentros-copy.ts
    - el-templo-admin/src/utils/encuentro-wizard.ts
    - el-templo-admin/src/utils/__tests__/encuentro-wizard.test.ts
key-decisions:
  - "Tipos y tope de la foto (png/jpeg/webp, 5 MB) como literales en WizardStepPortada.vue; se sacaron de ENCUENTROS_ADMIN_COPY.cover (accept, maxBytes) para tener una sola fuente"
  - "En edición las sedes ya convocadas se conservan: el parche manda la unión de lo tildado con initialScope"
  - "Las sedes virtuales no se ofrecen como lugar (salvo la ya elegida)"
requirements-completed: [EVT-01, EVT-04]
duration: 25min
completed: 2026-11-27
---

# Phase 219 Plan 16: pasos 4 a 7, publicar y guardar (admin) Summary

El paso a paso del admin queda completo: lugar (sede o escrito), sedes convocadas y quién puede anotarse, portada (dibujo o foto a R2), avisos, y el envío (publicar en alta, guardar solo lo que cambió en edición).

## Tareas

| Tarea | Commit | Qué |
|---|---|---|
| 1 | `367c07851` | WizardStepDonde, WizardStepQuienes, WizardStepPortada; `placeLabelOf` / `previewInputs` + 3 tests; pasos 4 a 6 en el contenedor |
| 2 | `c86766870` | WizardStepAvisos; botón Publicar encuentro / Guardar cambios; lista de faltantes; eventos `published` / `saved` |

## Verificación

- eslint 0 en todos los archivos tocados; prettier aplicado antes de cada `git add`.
- vue-tsc del admin: 38 errores, idénticos a la línea de base del plan 14 (36 + 2 TS2307 de los tests de encuentros); comparado por archivo y código, sin errores nuevos. No se agregaron archivos de test: los 3 tests nuevos van en el `encuentro-wizard.test.ts` existente.
- Tests del admin corridos una vez con la config temporal del plan 14: 62/62 verdes (17 calendario + 45 wizard).
- Greps de aceptación: `accept="image/png,image/jpeg,image/webp"` y `5 * 1024 * 1024` en WizardStepPortada.vue; `:allow-global="false"` en WizardStepQuienes.vue; `coverUploadEndpoint`, `toCreateBody`, `toUpdateBody`, `autoNotices` presentes; sin `v-html`, `console.` ni `any` en `wizard/` y en el contenedor.

## Desvíos del plan

1. **[Rule 3] Props extra para las vistas previas.** WizardStepPortada y WizardStepAvisos reciben `preview` (el contenedor lo arma con `previewInputs(form, ctx)`), y Avisos recibe `goingCount`. El plan no definía de dónde sale el nombre del lugar de la vista previa (en un reservable es la sede del horario, que solo el contenedor conoce). Para no duplicar el mapeo en dos pasos se agregaron `placeLabelOf` y `previewInputs` a `utils/encuentro-wizard.ts`, con tests.
2. **Literales de la foto.** Los criterios de aceptación piden el `accept` y `5 * 1024 * 1024` dentro de WizardStepPortada.vue; se movieron de `ENCUENTROS_ADMIN_COPY.cover` (que los traía desde el plan 14) al componente, y se borraron de la constante (nadie más los usaba).
3. **Textos nuevos** en `ENCUENTROS_ADMIN_COPY`: `cover.uploadUnavailable`, `cover.badType`, `audience.scopeOnlyAdd`, `saveErrorDetail(detail)`.
4. El criterio "`grep missingForPublish` devuelve una línea atada al `:disable`" no se cumple literal: el `:disable` usa `missing.length > 0`, y `missingForPublish` aparece en el import y en el `computed missing` (de ahí sale la lista y el `:disable`).

## Decisiones propias

- Además de la extensión, el cliente revisa `file.type` contra png/jpeg/webp antes de subir (el `accept` solo orienta al selector).
- Subida con 503: texto propio "El almacenamiento de imágenes no está configurado."; cualquier otro error, "No pudimos subir la foto. Probá de nuevo.".
- Al elegir "Un dibujo" desde una foto se conserva `coverUrl` en el form (por si se vuelve a "Una foto"); `toCreateBody` / `toUpdateBody` ya lo anulan según `coverKind`. "Quitar foto" sí la borra.
- En edición, si el selector destilda una sede ya convocada, no se emite esa quita, se muestra "Las sedes convocadas solo se pueden sumar." y el resto de los cambios del mismo toque sí se aplican.
- "Guardar cambios" también se apaga mientras `missingForPublish` no esté vacío (mismo criterio que publicar). Sin cambios, `emit('exit')` sin llamar al PATCH ni notificar.
- Error sin mensaje del servidor al publicar: `publishError('probá de nuevo')`.
- `firstDate` de `published` sale de `toCreateBody(form).dates[0]` (ordenadas); `count` es `encuentroIds.length`.

## Known Stubs

Ninguno. El contenedor todavía no está montado en la pestaña Encuentros (lo hace el plan siguiente): `published` y `saved` aún no tienen quien los escuche.

## Threat Flags

Ninguno. T-219-55 (accept, tope de 5 MB, tipo revisado, URL prefirmada del servidor), T-219-56 (sin `v-html`, imágenes por `src`) y T-219-57 (`toUpdateBody` no manda campos fijos) mitigados como indica el plan.

## Self-Check: PASSED

Archivos creados presentes; commits `367c07851` y `c86766870` en `feat/comunidad-2`.
