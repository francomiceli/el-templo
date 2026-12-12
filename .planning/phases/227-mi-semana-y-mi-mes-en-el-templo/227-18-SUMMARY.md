---
phase: 227-mi-semana-y-mi-mes-en-el-templo
plan: 18
subsystem: admin
tags: [admin, comunicaciones, ajustes, compartir, grupo-de-prueba, D-13, D-14, D-15, D-16, D-17]
requires: ["227-03", "227-17"]
provides: ["Bloque «Compartir: grupo de prueba» en Comunicaciones › Ajustes"]
key-files:
  created:
    - el-templo-admin/src/utils/share-test-group.ts
    - el-templo-admin/src/components/comunicaciones/AjustesCompartir.vue
  modified:
    - el-templo-admin/src/composables/useShareSettingsApi.ts
    - el-templo-admin/src/components/comunicaciones/AjustesDialog.vue
requirements: [SM-07]
metrics:
  completed: 2026-12-11
---

# Phase 227 Plan 18: Grupo de prueba de compartir en el admin Summary

Dueño y admin eligen los alumnos de prueba con buscador y abren compartir a todos con un interruptor confirmado, sobre `GET`/`PUT /api/admin/share/access` del plan 03.

## Commits

- `ae3947b57` feat(227-18): API y textos del grupo de prueba en el admin (D-15)
- `dfbe187c3` feat(227-18): bloque Compartir grupo de prueba en Ajustes (D-15, D-16)

## Qué se hizo

- `useShareSettingsApi`: `getShareAccess()` y `updateShareAccess({ open?, userIds? })`, tipos `ShareAccessMember` y `ShareAccessView`, cabecera con la fase 227.
- `utils/share-test-group.ts` (puro): `SHARE_TEST_GROUP_COPY` con todos los textos de la UI-SPEC TAL CUAL, `memberLabel` («Apellido, Nombre · DNI 12345678», sin partes vacías), `sameIds` (mismo conjunto, sin orden ni repetidos) y `fitsTestGroupLimit` (tope 200).
- `AjustesCompartir.vue`: título, banner (invitación para todos, cuenta de Apple y Google), `q-toggle` con leyenda según estado y confirmación en los dos sentidos (`$q.dialog`, OK `primary`); al aceptar guarda `{ open }` con el interruptor deshabilitado; si falla queda en su posición y `notify` negativo con el motivo del servidor. Lista: `q-select` múltiple con chips `primary`, `input-debounce="300"`, `searchMembers` (mínimo 2 letras) SIN filtro por estado. «Guardar grupo» solo con cambios (`!sameIds`) y con `:loading`. Carga con spinner 18 px, error en `text-negative` con «Reintentar». Ningún texto escrito en el template.
- `AjustesDialog.vue`: separador + sección con `<AjustesCompartir />` debajo de Instagram.

## Verificaciones

- `<automated>` de la tarea 1 y de la tarea 2: todos los greps de textos y usos OK, sin `console.`/`any`/`v-html`.
- eslint de los 4 archivos: limpio.
- `check.sh admin`: total 44, `nuevos 0` (corrido tras cada tarea).
- Prettier aplicado a mis archivos (sin cambios al final).
- Sin tests nuevos en el admin: el plan lo prohíbe (no hay vitest en `node_modules` del admin). La prueba en pantalla va al UAT (captura 10 en staging).

## Supuestos

- Alumnos solo: el servidor rechaza con 400 un id que no sea alumno del gimnasio y el mensaje se muestra tal cual. `/admin/members/search` es el mismo buscador de «Dar Aura» (no se verificó si devuelve staff; si lo hiciera, el 400 del servidor lo ataja).
- Apagar/prender el interruptor solo actualiza `open` en pantalla: lo que el admin esté armando en el selector sin guardar no se pisa.
- Con el interruptor prendido la lista sigue editable (la UI-SPEC lo pide) y la leyenda dice que no cambia nada.
- El componente usa `onUnmounted` para llamar `cleanup()` del composable (igual que `AjustesInstagram.vue`); la regla de «sin `onUnmounted`» es para el interior de los composables.
- Etiqueta de respaldo `Alumno <id>` si un alumno viniera sin nombre ni DNI.

## Desvíos

Ninguno. El prompt del orquestador pedía lógica pura en `.ts` testeable: está en `share-test-group.ts`, pero no se escribe test porque el plan lo prohíbe y no hay vitest corriendo en el admin.

## Self-Check: PASSED

- `el-templo-admin/src/utils/share-test-group.ts`, `AjustesCompartir.vue`: existen.
- Commits `ae3947b57` y `dfbe187c3` en la rama `feat/compartir-logros`.
