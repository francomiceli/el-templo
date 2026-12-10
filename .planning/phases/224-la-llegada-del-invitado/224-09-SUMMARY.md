---
phase: 224-la-llegada-del-invitado
plan: 09
subsystem: app-deep-links
tags: [deep-links, app-links, universal-links, invitacion]
requires: ["224-08"]
provides: ["resolveDeepLink", "/invitacion/ en App Links y AASA"]
key-files:
  created:
    - el-templo-app/src/utils/deep-link-route.ts
    - el-templo-app/src/utils/__tests__/deep-link-route.test.ts
    - el-templo-app/src/utils/__tests__/deep-link-files-source.test.ts
  modified:
    - el-templo-app/src/boot/deep-links.ts
    - el-templo-app/src-capacitor/android/app/src/main/AndroidManifest.xml
    - el-templo-app/public/.well-known/apple-app-site-association
    - deploy/nginx/app.eltemplo.org
    - deploy/nginx/app-staging.eltemplo.org
metrics:
  tasks: 2
  commits: 2
---

# Fase 224 Plan 09: el link de invitación abre la app

Resolución pura del deep link (`resolveDeepLink`) con lista blanca de `utm_campaign` y `utm_content`, boot que lleva la invitación directo a `/invitacion/<CÓDIGO>` sin canje ni `/login`, App Links de Android, AASA, nginx del repo y un test de fuente que vigila todo.

## Commits

- `6da54cd41` feat(224-09): el link de invitación abre la página de llegada dentro de la app (D-06)
- `f484d30e5` feat(224-09): App Links y Universal Links también para /invitacion/ (D-06)

## Qué se hizo

- `src/utils/deep-link-route.ts`: `resolveDeepLink(url)` → `{kind:'trial'|'invitation', route}` o null. Invitación: path `^/invitacion/([A-Za-z0-9-]{1,24})/?$`, código en mayúsculas, solo `utm_campaign` y `utm_content` con valor `^[a-z0-9-]{1,40}$`, en ese orden. No mira el host.
- `src/boot/deep-links.ts`: constantes locales borradas, `resolveDeepLinkRoute` queda como `resolveDeepLink(url)?.route ?? null`. La rama `invitation` hace `router.push(route)` con `.catch` a `log.warn`, sin token, sin `setPendingRoute`, sin `/login`. La rama trial no cambió.
- `AndroidManifest.xml`: `<data ... pathPrefix="/invitacion/">` en el mismo filtro `autoVerify`.
- AASA: `paths` = `["/r/trial", "/r/trial*", "/invitacion/*"]`.
- nginx (prod y staging): `location = /.well-known/apple-app-site-association { default_type application/json; }` antes de `location /` (se respetaron los finales de línea CRLF de los archivos).

## Verificación

| Chequeo | Resultado |
| --- | --- |
| `deep-link-route.test.ts` | 22 tests en verde |
| `test/deep-links.test.ts` (sin cambios) | 10 en verde |
| `deep-link-files-source.test.ts` | 6 en verde (manifest, AASA, guardia del entitlement, assetlinks, nginx x2) |
| `check.sh app` | total 21, nuevos 0 |
| eslint de los 5 archivos de código | sin errores |
| `pnpm check-well-known` | exit 0, OK con 2 warnings (las dos huellas TODO, esperadas) |
| `git diff` de `App.entitlements` y `assetlinks.json` | vacío |
| `grep -c 'pathPrefix="/invitacion/"'` en el manifest | 1 |
| Rama `invitation` del boot | sin `/login` ni `setPendingRoute` |

## Desvíos

- [Rule 1] Primer intento de `log.warn(msg, err)` fallaba el tipado (`LogData` es un objeto): se pasa `{ err: mensaje }`. Corregido antes del commit.
- Prettier reformateó el test de fuente (solo formato).

## Supuestos

- Se acepta código de 1 a 24 caracteres sin validar la forma `PREFIJO-XXXX`: la página de llegada y la API deciden si existe (igual que el plan).
- Valores de la pieza en mayúsculas se descartan (la lista blanca es solo minúsculas, como pide el plan).

## Para Franco (lo usa el plan 16)

1. Pegar en `assetlinks.json` la huella real del certificado de firma de Play (prod) y la de staging (hoy `TODO_*`). Después correr `pnpm check-well-known --strict`.
2. Crear el perfil de aprovisionamiento nuevo de Apple con Associated Domains y recién entonces descomentar `com.apple.developer.associated-domains` (`applinks:app.eltemplo.org`) en `App.entitlements`. El test de fuente fallará a propósito al descomentarlo: actualizarlo junto con ese cambio.
3. Aplicar en el servidor las dos configs de `deploy/nginx/` (location de la AASA como `application/json`) y recargar nginx. Verificar con `curl -I https://app.eltemplo.org/.well-known/apple-app-site-association`.
4. Publicar un build nuevo de Android (el filtro `/invitacion/` va en el manifest) y de iPhone con el entitlement.
5. Probar con la app instalada: tocar `https://app.eltemplo.org/invitacion/CODIGO?utm_campaign=...&utm_content=...` abre la página de llegada con y sin sesión.

## Known Stubs

Ninguno.

## Self-Check: PASSED

Archivos creados y commits `6da54cd41`, `f484d30e5` presentes.
