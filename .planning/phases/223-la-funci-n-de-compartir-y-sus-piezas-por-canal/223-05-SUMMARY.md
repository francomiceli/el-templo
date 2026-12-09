---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 05
subsystem: admin
tags: [share, instagram, comunicaciones, ajustes, admin-ui]
requires: ["223-04"]
provides:
  - "utils/instagram-handle.ts: cleanInstagramHandle, instagramHandleError, INSTAGRAM_HANDLE_MAX"
  - "composables/useShareSettingsApi.ts: getBranchInstagram, updateBranchInstagram"
  - "components/comunicaciones/AjustesInstagram.vue montado en AjustesDialog"
affects: [223-06 imagen de invitacion]
tech-stack:
  added: []
  patterns: ["estado de guardado por fila", "una sola funcion de validacion en el admin"]
key-files:
  created:
    - el-templo-admin/src/utils/instagram-handle.ts
    - el-templo-admin/src/composables/useShareSettingsApi.ts
    - el-templo-admin/src/components/comunicaciones/AjustesInstagram.vue
    - el-templo-admin/src/utils/__tests__/instagram-handle.test.ts
  modified:
    - el-templo-admin/src/components/comunicaciones/AjustesDialog.vue
key-decisions:
  - "Una arroba sola es error en el cliente (el servidor la rechaza con 400), no 'vacio'."
  - "El error de guardado se muestra en el propio campo y ademas por notify, y se limpia al volver a tipear. Lo tipeado no se pierde."
requirements-completed: [D-16]
completed: 2026-12-09
---

# Phase 223 Plan 05: Cuenta de Instagram por sede en el admin Summary

El engranaje de Ajustes de Comunicaciones tiene ahora el bloque "Instagram de cada sede": una fila por sede activa que devuelve la API, con guardado independiente por fila y validacion de formato antes de mandar.

## Tareas y commits

| Tarea | Commit |
| ----- | ------ |
| 1. Regla de la cuenta y cliente de la API | `856653223` |
| 2. Bloque en Ajustes | `020fdff38` |
| (extra) Test de la regla, escrito y sin correr | `19c0e96bc` |

## Comportamiento

- Rutas usadas tal como quedaron en el plan 04: `GET /admin/share/instagram` (lee `branches`) y `PUT /admin/share/instagram/:branchId` con `{ handle }`. El cliente `api` ya antepone `/api`.
- Estados cubiertos: cargando, error al cargar (texto en la card + boton "Reintentar" + notify), cero sedes ("No hay sedes activas."), cuenta vacia (se guarda como `null` y borra), formato invalido (mensaje en el campo, boton deshabilitado), error al guardar (motivo del servidor en el campo y en notify, lo tipeado queda).
- Cualquier cantidad de sedes: la lista se arma con `v-for` sobre lo que llega. Ningun nombre, cuenta ni cantidad escritos en el admin (grep limpio).
- Enter en el campo tambien guarda.

## Verificacion

- `check.sh admin`: `== admin: base 42, ahora 42, nuevos 0` (con los dos primeros commits y tambien con el componente).
- eslint sin errores en los archivos tocados; prettier sin cambios pendientes.
- grep de `any`, `console.` y nombres de sede: limpio.

## Deviations from Plan

- **Test de la regla (extra)**: el plan permitia escribir un test. Se escribio `instagram-handle.test.ts` y NO se corrio: `vitest` no esta en `node_modules` del admin. Ademas, con el archivo presente `check.sh admin` da `nuevos 1` (`Cannot find module 'vitest'`), igual que le pasa a los demas tests del admin que importan vitest. Por eso va en un commit aparte, posterior a los dos de codigo, que si dan `nuevos 0`. Si se prefiere `nuevos 0` estricto en el arbol final, se puede revertir ese commit.
- El hint de "Sede virtual" se reemplaza por el mensaje de error mientras haya uno (comportamiento normal de `q-input`).
- Se uso `prettier`/`eslint` desde `node_modules/.bin` (sin `npx`), como pedia el plan.

## Issues / riesgos

- La validacion del cliente no verifica que la cuenta exista en Instagram (T-223-17 aceptado en el plan 04).
- Los 403 (staff sin rol) se ven recien al guardar o al cargar, como mensaje del servidor; el componente no oculta el bloque por rol.
- No se probo en navegador: solo tipos, lint y lectura.

## Known Stubs

None.

## Threat Flags

None: sin superficie nueva fuera de T-223-18 a T-223-20.

## Self-Check: PASSED

Archivos creados y commits `856653223`, `020fdff38`, `19c0e96bc` verificados.
