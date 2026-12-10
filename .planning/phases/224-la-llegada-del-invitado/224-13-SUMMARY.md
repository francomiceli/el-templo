---
phase: 224-la-llegada-del-invitado
plan: 13
subsystem: app-pages
tags: [invitacion, codigo-manual, mi-templo, planes, d-12, d-14, d-08]
requires: ["224-12"]
provides: ["codeEntryState", "activationRouteFor", "showInvitationCodeEntry", "InvitationCodeDialog"]
key-files:
  created:
    - el-templo-app/src/utils/invitation-code-entry.ts
    - el-templo-app/src/utils/__tests__/invitation-code-entry.test.ts
    - el-templo-app/src/utils/__tests__/invitation-code-entry-source.test.ts
    - el-templo-app/src/components/InvitationCodeDialog.vue
  modified:
    - el-templo-app/src/modules/progression/pages/MiTemplo.vue
    - el-templo-app/src/modules/plan/pages/PlanesPage.vue
metrics:
  tasks: 2
  commits: 2
---

# Fase 224 Plan 13: "Tengo un código de invitación"

Quien tiene cuenta y no tiene membresía puede escribir a mano el código que leyó en una imagen y pasar a Activar. Las reglas de quién puede ser invitado (D-14) siguen en el servidor.

## Commits

- `9281bbe95` feat(224-13): modelo de "Tengo un código de invitación" (D-12)
- `0147e1317` feat(224-13): "Tengo un código de invitación" en Mi Templo y Planes (D-12)

## Dónde quedó cada link

- **Mi Templo**: `q-btn` flat justo después de `<TodayCard>` (fuera de la card), `v-if="showInvitationCodeEntry(todayCard.kind)"`, o sea solo en `sin-plan-nunca` y `sin-plan-vencio`. No agrega esqueletos ni cargas.
- **Planes**: al final de `.planes-wrap`, `v-if="userStore.subscriptionLoaded && !userStore.hasActiveSubscription"`. El enlace de vuelta a Oráculo y las secciones no se movieron.
- Ambos abren `InvitationCodeDialog` (v-model). Al seguir: `router.push(activationRouteFor(code))` hacia `activar-invitacion` con `query.code`, que Activar vuelve a normalizar.

## Comportamiento del diálogo

- `codeEntryState`: mayúsculas, quita todo lo que no sea `A-Z0-9-`, vacío sin mensaje, más de 24 caracteres válidos con el aviso del plan (con el ejemplo FRAN-7K2Q). "Seguir" está deshabilitado sin código válido y `Enter` hace lo mismo que el botón; con forma inválida no navega.
- Marco `PremiumDialogCard tone="light"` y campo `pd-input` (paleta cálida, sin azul), igual que los demás diálogos de trámite. El campo arranca limpio cada vez que se abre.

## Verificación

| Chequeo | Resultado |
| --- | --- |
| `invitation-code-entry.test.ts` | 11 tests en verde |
| `invitation-code-entry-source.test.ts` | 8 tests en verde |
| Fuente existentes (`planes-page-source` 12, `mi-templo-comienzo-source` 13, `mi-templo-gift-source` 3) | en verde |
| Los 5 archivos juntos | 47 tests en verde |
| Carpetas `modules/progression`, `modules/plan`, `components` | 23 archivos, 686 tests en verde |
| `check.sh app` | total 21, nuevos 0 (tras cada commit) |
| eslint de los 7 archivos (4 `.ts`/`.vue` nuevos y 3 `.vue` tocados) | sin errores |

No se tocó la API: `lint:tenant` y los conteos de tenancy no aplican. Sin dependencias nuevas.

## Supuestos

- El criterio de Planes es el que fija el plan (`subscriptionLoaded && !hasActiveSubscription`): una suscripción en pausa cuenta como vigente y no ve la opción. Mi Templo usa los dos estados sin membresía de la card de hoy.
- Color del link en Mi Templo: literal `#7e4529` (el `$pd-kicker-ink` de la marca, 6.5:1 sobre la página). Mi Templo no importa el partial `premium-card` y no se lo sumé para no arrastrar sus estilos; Planes usa la variable.
- `maxlength` 30 en el campo (del plan) permite tipear espacios o símbolos que luego se limpian; el aviso solo aparece si, ya limpio, supera los 24.

## Desvíos

Ninguno.

## Bugs o sorpresas

Ninguno. No hay test de render de los `.vue` (no existe `@vue/test-utils`): se cubren con test de fuente y tipos; la parte visual (alto del link, contraste sobre la foto de fondo) queda para la UAT.

## Self-Check: PASSED

Los 6 archivos existen y los commits `9281bbe95` y `0147e1317` están en `feat/compartir-logros`.
