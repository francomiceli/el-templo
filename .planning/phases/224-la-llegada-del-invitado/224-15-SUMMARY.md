---
phase: 224-la-llegada-del-invitado
plan: 15
subsystem: admin
tags: [referrals, invitations, staff, code-lookup, admin]
requires: ["224-08"]
provides:
  - "Botón 'Buscar código' en Alumnos con diálogo: quién invita, sede, si puede invitar, cupo y Copiar link"
  - "useInvitationCodeLookupApi, invitationCodeLookupView, canLookupInvitationCodes"
affects: [224-16]
key-files:
  created:
    - el-templo-admin/src/composables/useInvitationCodeLookupApi.ts
    - el-templo-admin/src/utils/invitation-code-lookup-view.ts
    - el-templo-admin/src/utils/__tests__/invitation-code-lookup-view.test.ts
    - el-templo-admin/src/components/InvitationCodeLookupDialog.vue
  modified:
    - el-templo-admin/src/types/report.ts
    - el-templo-admin/src/pages/AlumnosPage.vue
    - el-templo-admin/src/components/ReferrerSelect.vue
requirements-completed: [D-13, D-10]
---

# Phase 224 Plan 15: "Buscar código" en el admin Summary

Recepción y gerencia escriben un código que llegó por Instagram en Alumnos y ven de quién es, su sede, si hoy puede invitar y cuánto cupo usó, con un botón para copiar el link y otro para abrir la ficha de quien invita.

## Qué se hizo

- `InvitationCodeLookup` en `types/report.ts` (unión por `found`, espejo del contrato del plan 08).
- `useInvitationCodeLookupApi`: `lookupCode(code)` devuelve el resultado o `null` (el motivo queda en `error`); `loading`, `error`, `cleanup()`, sin `onUnmounted`.
- `invitation-code-lookup-view.ts` (puro, solo `import type` relativo): `canLookupInvitationCodes`, `INVITATION_LOOKUP_ROLES` (espejo de `INVITATION_ROLES`) e `invitationCodeLookupView` con los textos exactos del plan.
- `InvitationCodeLookupDialog.vue`: código en mayúsculas (`maxlength` 24, Enter busca), error visible, resultado con banner verde o de advertencia según `tone`; `Copiar link` ("Link copiado"; si el portapapeles falla, aviso "No se pudo copiar: copiá el link a mano" y el link en un campo de solo lectura), `Ver ficha` (`/alumnos/<id>`) y `Cerrar`. Se limpia al reabrir. `cleanup()` en su `onUnmounted`.
- `AlumnosPage.vue`: botón `Buscar código` (`qr_code_2`, outline, primary) con `v-if="canLookupInvitationCodes(authStore.user?.role)"`, antes de "Nuevo en Prueba". El diálogo también va con `v-if` por rol.
- `ReferrerSelect.vue`: hint por defecto "Buscá por nombre, DNI o código al socio que lo invitó".

## Commits

- `3491e3e8a` feat(224-15): consulta de código en el admin (tipo, composable y modelo)
- `d98f7f7e3` feat(224-15): "Buscar código" en Alumnos con el link listo para copiar (D-13)

## Verificaciones

- Test del modelo con el vitest de la app (`--root . --dir src/utils/__tests__`): 7 tests en verde (inexistente, puede invitar, cupo agotado, sin membresía, ningún texto dice "clase", roles permitidos, roles no permitidos).
- `check.sh admin`: total 43, nuevos 0 (tras cada commit).
- ESLint de los 7 archivos: sin errores.
- Prettier sin diferencias; `grep` del verify de la tarea 2 en verde; `cleanup` en el composable (3, `onUnmounted` 0) y `cleanup()` en el diálogo (2).
- Sin cambios en la API: no aplican `lint:tenant` ni los conteos.

## Supuestos

- El admin no tiene helper de portapapeles compartido (cada pantalla llama a `navigator.clipboard` directo): el diálogo hace lo mismo, con `try/catch` y respaldo visible, sin crear un helper nuevo.
- Solo se cambió el hint por defecto de `ReferrerSelect`, como pide el plan. `InvitationCreateDialog.vue` (línea 32) pasa su propio hint "Buscá por nombre o DNI al socio que invita" y no se tocó. El buscador de la API ya acepta el código ahí también; si se quiere anunciarlo, es un cambio de una línea.
- Botón con `color="primary"` (el mismo que "Crear alumno"); los banners usan `positive` y `warning` de la paleta del admin, sin azul.
- El diálogo no es `persistent` (se puede cerrar con Esc o clic afuera): no hay datos para perder.

## Desvíos

Ninguno.

## Bugs / sorpresas

Ninguno. El diálogo no se probó en el navegador (sin runner de componentes en el admin): queda para la UAT del plan 16.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno: T-224-60 (botón oculto por rol, 403 en el servidor), T-224-62 (portapapeles con respaldo) cubiertos.

## Self-Check: PASSED
