---
phase: 224-la-llegada-del-invitado
plan: 14
subsystem: app
tags: [og-meta, whatsapp-preview, quasar-html-variables]
requires: ["224-13"]
provides: ["vista previa fija del link (og:*)", "htmlVariables.appOrigin"]
affects: ["224-16 (UAT: prueba real en WhatsApp y verificación de que el JPG exista)"]
key-files:
  created:
    - el-templo-app/public/og/invitacion-v1.jpg
    - el-templo-app/src/utils/__tests__/og-meta-source.test.ts
  modified:
    - el-templo-app/quasar.config.js
    - el-templo-app/index.html
decisions:
  - "Texto fijado por Franco el 2026-12-10: og:title 'Te invitaron a entrenar en El Templo', og:description 'Tenés sesiones gratis para probar' (decisión, no supuesto)"
metrics:
  tasks: 2
  completed: 2026-12-10
---

# Fase 224 Plan 14: Vista previa fija del link Summary

Todo link de la app pegado en WhatsApp muestra la misma imagen de marca y el texto fijado por Franco, sin quién invita ni números (D-05).

## Qué se hizo

- Imagen `el-templo-app/public/og/invitacion-v1.jpg` generada con `convert` (ImageMagick del sistema) desde `agora-olimpo.webp` y `desafio-aura/el-templo.png`, con el comando exacto del plan.
- `quasar.config.js`: `appOrigin` según `VITE_APP_ENVIRONMENT` (staging: `https://app-staging.eltemplo.org`, si no `https://app.eltemplo.org`) y `htmlVariables: { appOrigin }`. Nada más tocado.
- `index.html`: los 10 metatags `og:*` (type, site_name, title, description, url, image, image:type, image:width, image:height, image:alt), tras el `meta description` y con comentario D-05. `robots` intacto.
- Test de fuente `og-meta-source.test.ts`.

## Imagen

JPEG 1200x630, 41.758 bytes (menos de 300 KB). Mirada con la herramienta de imágenes: fondo terracota cálido (degradé de `#96593a` a marrón oscuro) con el templo del ágora apenas visible y desaturado, y el logo blanco "EL TEMPLO" (ícono del templo + texto) centrado y bien legible. No queda cortada, no hay azul ni colores fuera de la marca.

## Verificaciones

- Test `og-meta-source.test.ts`: 8 de 8 en verde (6 de metatags/config + 2 del JPG: cabecera y tamaño, SOF 1200x630).
- `grep -c 'property="og:' index.html` da 10.
- eslint de `quasar.config.js` y del test: código 0, sin errores.
- `check.sh app`: total 21, `nuevos 0`.
- No se corrió build de Quasar (no se verificó la interpolación real de `<%= appOrigin %>`; el mecanismo `htmlVariables` está documentado en `quasar-config-file.js` del plan). Queda para CI y la UAT.

## Commits

- `237b16187` feat(224-14): imagen fija de la vista previa del link (D-05)
- `045d80515` feat(224-14): vista previa fija del link con el texto de Franco (D-05)

## Supuestos

- Ninguno nuevo: texto y comando vienen fijados por el plan y por Franco.

## Desvíos

Ninguno. Plan ejecutado tal cual.

## Pendientes para Franco

- Mirar la imagen `el-templo-app/public/og/invitacion-v1.jpg` antes del estreno. Si no le gusta, se genera `invitacion-v2.jpg` y se cambia `index.html` (WhatsApp cachea por URL y nginx la sirve `immutable`).
- Prueba real pegando el link en WhatsApp: en la UAT (plan 16).
- Efecto lateral aceptado (T-224-59): links como `/register` o `/r/trial` también muestran esta vista previa.

## Threat Flags

Ninguno.

## Known Stubs

Ninguno.

## Self-Check: PASSED

JPG, test, `index.html` y `quasar.config.js` existen y están commiteados (`237b16187`, `045d80515`).
