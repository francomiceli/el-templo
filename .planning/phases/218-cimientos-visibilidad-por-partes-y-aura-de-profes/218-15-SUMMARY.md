---
phase: 218-cimientos-visibilidad-por-partes-y-aura-de-profes
plan: 15
subsystem: admin
tags: [admin, aura, regalos, gerencia, quasar, vue]
requires: ["218-03", "218-06", "218-14"]
provides:
  - "Marca de gerencia por profe y sesión que pasó el umbral (D-13)"
  - "Ajuste 'Aviso al profe' (umbral 1 a 50) en Gerencia → Comunidad → Regalos de Aura"
affects: [el-templo-admin]
key-files:
  created:
    - el-templo-admin/src/utils/regalos-por-profe.ts
    - el-templo-admin/src/utils/__tests__/regalos-por-profe.test.ts
  modified:
    - el-templo-admin/src/composables/useAuraGiftsApi.ts
    - el-templo-admin/src/components/comunidad/RegalosPorProfeCard.vue
    - el-templo-admin/src/components/comunidad/RegalosTab.vue
requirements: [PROF-02, PROF-01]
---

# Fase 218 Plan 15: Marca de gerencia y ajuste "Aviso al profe" Summary

Gerencia ve en la tabla "Regalos por profe" qué profes pasaron el umbral en alguna sesión (etiqueta "Más de N en X sesión(es)" y lista de día, hora y cantidad), y dueño y admin ajustan ese umbral en la misma pestaña. Todo en `el-templo-admin`.

## Commits

- `b66b4c159` feat(218-15): marca de gerencia por profe que pasó el umbral de regalos en una sesión
- `218bff00c` feat(218-15): tarjeta "Aviso al profe" en la pestaña Regalos de Aura

## Qué se hizo

- `useAuraGiftsApi.ts`: tipo `CoachOverSession`; `GiftsByCoachRow.overSessions`, `GiftsByCoach.warnAfter`, `GiftSettings.coachGiftWarnAfter`; `saveSettings(patch)` manda el patch tal cual (nuevo tipo `GiftSettingsPatch`).
- `utils/regalos-por-profe.ts`: `overSessionsBadge`, `overSessionLine`, `warnAfterSummary`, `overLegend`. El día de la semana sale del `YYYY-MM-DD` en UTC al mediodía (no depende de la zona del navegador) y la hora se muestra como la manda el servidor. Singular y plural en la etiqueta y en "1 regalo" / "N regalos".
- `RegalosPorProfeCard.vue`: fila con clase `regalos-by-coach-row--over` (fondo cálido, sin azul), `q-badge color="warning"` y lista de sesiones bajo el nombre; leyenda bajo la tabla solo si hay marcas. Los datos salen del servidor (`warnAfter` y `overSessions`); si `overSessions` no viene (API vieja) la fila queda como antes, sin marca y sin error.
- `RegalosTab.vue`: tarjeta "Aviso al profe" debajo de la del valor, con el mismo control de permisos (`canEditValue`: owner y admin editan; admin_sede lo ve de solo lectura "Lo cambia el dueño."). `isValidAmount` reemplazado por `isIntegerInRange(value, min, max)` (valor 1-10, aviso 1-50). El texto largo vive en la constante `WARN_DESCRIPTION`.

## Criterios de aceptación (evidencia)

- `grep -c` de los tres tipos en `useAuraGiftsApi.ts`: 3.
- `data-test` `regalos-by-coach-over`, `-over-session` y `-legend` en la tarjeta por profe: 3.
- `data-test` `regalos-warn`, `-input`, `-save`, `-readonly` en `RegalosTab.vue`: 4.
- `isIntegerInRange(` en `RegalosTab.vue`: 7 usos (definición más seis); `function isValidAmount`: 0.
- "Tiene que ser un número entero entre 1 y 50.": 1. Sin `color="blue"` ni `console.*` en los archivos tocados.
- `@ts-expect-error TS2307` justo antes del import de vitest en el test nuevo: 1.
- ESLint sobre los 5 archivos: 0 errores. Prettier aplicado antes de cada `git add`.
- `vue-tsc` del admin: 36 errores, idénticos a la línea base por archivo y código; ninguno en los archivos del plan (se corrió después de escribir el test).
- El test nuevo no se corre (el admin no tiene vitest).

## Desvíos respecto del plan

Ninguno de fondo. Detalles menores:

- `saveWarnAfter` toma los dos valores de la respuesta pero no pisa el borrador del otro campo (y `saveAmount` también actualiza el valor guardado del aviso), para no perder una edición sin guardar.
- En la tarjeta por profe la lectura de `overSessions` pasa por `overOf(coach)`, que tolera que el campo falte, aunque el tipo lo declare siempre presente (el contrato del servidor lo trae siempre).
- `overSessionLine` recorta la hora a `HH:MM` y escribe "1 regalo" en singular (el plan solo mostraba el plural).

## Decisiones propias

- El texto del aviso al fallar es el del plan ("No pudimos guardar el aviso. Probá de nuevo."), sin distinguir 400 de 403: se revierte el valor en ambos casos.
- Si falta `warnAfter` en la respuesta (API vieja) tampoco hay marcas, así que nunca se muestra "Más de undefined".

## Known Stubs

Ninguno.

## Qué mirar en el UAT (Franco)

1. Como dueño: Gerencia → Comunidad → Regalos de Aura, la tarjeta "Aviso al profe" aparece debajo del valor del regalo, con 3 por defecto y el texto "regalo número 4".
2. Cambiar a 5 y guardar: notificación "Listo...", el valor del regalo del profe no cambia; recargar y confirmar que queda en 5. Probar 0, 51 y 2,5: no deja guardar.
3. Como admin de sede: la tarjeta se ve de solo lectura con "Lo cambia el dueño."; como profe o recepción no tiene acceso a esa pantalla.
4. Con un profe que dio más regalos que el umbral en una misma sesión: en "Regalos por profe" su fila sale resaltada con la etiqueta "Más de N en X sesión(es)" y las sesiones "lun 23/11 18:00 · 5 regalos".
5. Cambiar el umbral y recargar la tabla: el número de la etiqueta y de la leyenda sigue al nuevo umbral.
6. Cambiar de semana y de sede: las marcas siguen a la semana elegida; sin marcas no aparece la leyenda.

## Lecciones para los ejecutores siguientes

- Prettier reformatea el archivo entero al escribirlo: correrlo y recién ahí hacer los greps de aceptación sobre los textos.
- `vue-tsc` del admin sigue en 36 (línea base) con estos cambios; el test nuevo no suma errores gracias al `@ts-expect-error TS2307`.
- Contrato del admin: `saveSettings` recibe un patch (`{ coachGiftAmount? , coachGiftWarnAfter? }`) y la respuesta trae siempre los dos valores.

## Self-Check: PASSED

Archivos creados y commits `b66b4c159` y `218bff00c` verificados en `git log`.
