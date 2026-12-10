---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 16
subsystem: app-share
tags: [capacitor, filesystem, share, android, ios]
requires: ["223-10", "223-15"]
provides:
  - "sendImage comparte un archivo temporal (cache) cuando @capacitor/filesystem esta en el build"
affects: [el-templo-app]
tech-stack:
  added: ["@capacitor/filesystem 8.1.6 (exacta)"]
  patterns: ["deps inyectables en SendDeps", "plugin opcional con isPluginAvailable y caida al camino anterior"]
key-files:
  modified:
    - el-templo-app/package.json
    - el-templo-app/pnpm-lock.yaml
    - el-templo-app/src-capacitor/package.json
    - el-templo-app/src-capacitor/pnpm-lock.yaml
    - el-templo-app/src/modules/share/send-image.ts
    - el-templo-app/src/modules/share/__tests__/send-image.test.ts
    - .planning/phases/223-la-funci-n-de-compartir-y-sus-piezas-por-canal/223-UAT.md
decisions:
  - "Archivo en Directory.Cache con ruta fija share/el-templo.jpg (SHARE_CACHE_PATH), se pisa en cada envio"
  - "Con files no se pasa url; el link va dentro del texto"
  - "Cancelacion en el camino por archivo corta la cadena; cualquier otra falla cae al data URL del plan 10"
requirements-completed: [SC-3, D-29, D-32]
metrics:
  tasks: "3/3 (Task 1 y 2 hechas por el orquestador)"
  completed: 2026-12-10
---

# Phase 223 Plan 16: plugin de archivos y envio de la imagen como archivo

Con `@capacitor/filesystem` 8.1.6, la imagen se escribe en la cache de la app y el menu del telefono recibe ese archivo (Android e iPhone); sin el plugin (app vieja) todo sigue por el camino del plan 10.

## Checkpoint (Task 1)

Franco aprobo la instalacion el 2026-12-10 ("vamos con esto"), registrado por el orquestador.

## Commits

| Tarea | Commit | Contenido |
|-------|--------|-----------|
| 2 | `0ba1a8670` | instalar `@capacitor/filesystem` 8.1.6 en los dos `package.json` y lockfiles (hecha por el orquestador) |
| 3 | `8ac6dd0c1` | `send-image.ts` + test |
| 3 | `b2f53e2e1` | hoja de prueba `223-UAT.md` (seccion E, paso 0 de J, nota de la seccion 5) |

## Paquetes nuevos en los lockfiles

`el-templo-app/pnpm-lock.yaml`:
- `@capacitor/filesystem` 8.1.6 (peer `@capacitor/core >=8.0.0`, resuelto contra 8.0.1)
- `@capacitor/synapse` 1.0.4 (dependencia directa de filesystem)
- `csstype` 3.2.3 -> 3.2.4 (CAMBIO de un paquete ya instalado: transitivo, solo trae tipos; sin script de instalacion)

`el-templo-app/src-capacitor/pnpm-lock.yaml`:
- `@capacitor/filesystem` 8.1.6 (resuelto contra `@capacitor/core` 8.2.0)
- `@capacitor/synapse` 1.0.4

Ningun paquete nuevo tiene `requiresBuild` ni `hasInstallScript`. No cambio ninguna dependencia de primer nivel salvo la agregada.

## Cambio de codigo

Solo `el-templo-app/src/modules/share/send-image.ts` y su test (`git diff --name-only 1ba984a66 -- el-templo-app/src` lista exactamente esos dos). Es el unico archivo de `src` que importa `@capacitor/filesystem`.

- `SendDeps` suma `canShareFile()`, `nativeShareFile({ text, base64 })` y `toBase64(blob)`.
- Por defecto: `Capacitor.isPluginAvailable('Filesystem')`; import dinamico del plugin, `writeFile` en `Directory.Cache` con `recursive: true`, y `Share.share({ text, files: [uri], dialogTitle })` sin `url`.
- `shareViaFile` (nativo): cancelacion -> `canceled`; cualquier otra falla -> warning con solo el mensaje y sigue al data URL, luego texto, luego descarga. `canShareFile`, `toBase64` y `nativeShareFile` estan dentro del mismo try: si lanzan, no rompen la cadena.
- Constante exportada `SHARE_CACHE_PATH = 'share/el-templo.jpg'`.
- Web sin cambios.

## Verificacion

- Tests: `send-image.test.ts` 27 -> 41 (14 nuevos, los 27 del plan 10 siguen pasando con `canShareFile: false` por defecto en `makeDeps`). Corrida en primer plano.
- Mutaciones: sacar el corte por cancelacion del camino por archivo hace fallar 1 test; ignorar `canShareFile` hace fallar 13.
- Lint (`eslint -c ./eslint.config.js` en los dos archivos): 0 errores. Prettier aplicado.
- Typecheck: ver desvio 1. Base 65 errores `TS`, despues 65, diff identico (0 nuevos).
- `grep -c isPluginAvailable` = 1, `grep -c Directory.Cache` = 1, `grep -rln capacitor/filesystem src` = solo `send-image.ts`.

## Recordatorios (no se hizo nada de esto en esta fase)

1. **Build de tiendas:** el plugin llega a los telefonos solo con un build nuevo de Android e iPhone. Esta fase NO sube la version de la app. Quien tenga la app vieja sigue con el camino anterior (en Android, texto + link sin imagen).
2. **Manifiesto de privacidad de Apple:** antes de subir el build de iPhone, revisar si hay que declarar `NSPrivacyAccessedAPICategoryFileTimestamp`. El plugin usa fechas de archivos (ctime/mtime en `IONFileStructures+Converters.swift`). El paquete 8.1.6 instalado no trae `PrivacyInfo.xcprivacy` propio y el proyecto tampoco tiene uno, asi que puede hacer falta declararlo en el de la app.
3. `cap sync` lo corren los workflows de build; no se corrio en local y no se editaron archivos nativos.
4. La prueba real (hoja `223-UAT.md`, seccion E) necesita un build nuevo instalado en el telefono.

## Deviations from Plan

**1. [Rule 3 - Blocking] `check.sh` y `vue-tsc` no existen**
- El script que nombra el plan ya no existe y `node_modules/.bin/vue-tsc` no esta en el `node_modules` propio del worktree (no se instalo nada).
- Se uso `node_modules/.bin/tsc --noEmit -p tsconfig.json` (si existe). No cubre los `.vue`, pero este plan no toca ninguno. La base ya traia 65 errores preexistentes (ej. `src/boot/__tests__/axios-refresh-lock.test.ts`, sin `.quasar` generado); el criterio "0 nuevos" se cumple (lista identica antes y despues; archivos en `/tmp/claude-1000/-home-franco-projects-el-templo/43e6837d-30ae-4893-a180-6e76c4e4a42e/scratchpad/tsc-base.txt` y `tsc-after.txt`).

**2. Verificacion del guard de rama de worktree**
- La regla de commit del agente exige ramas `worktree-agent-*`; este worktree esta en `feat/compartir-logros` por indicacion expresa del orquestador. Se commiteo ahi, sin tocar el checkout principal.

**3. Test y codigo en un solo commit**
- El ciclo TDD no se separo en commits rojo/verde: el commit `8ac6dd0c1` lleva codigo y test juntos (los tests se corrieron y se mutaron para comprobar que detectan las fallas).

## Cambios extra en la hoja de prueba

Ademas de la seccion E: se actualizo el paso 24 (Instagram + WhatsApp), el 25 (sin segundo menu al cancelar), el 27 (ahora "la app vieja sigue funcionando"), el paso 0 de la seccion J y la nota de la seccion 5 sobre `@capacitor/filesystem`.

## Known Stubs

Ninguno.

## Threat Flags

Ninguno nuevo. Mitigaciones del plan: cache privada de la app y ruta fija (T-223-68), solo la URI del archivo por `FileProvider` con `cache-path` ya declarado (T-223-69), `isPluginAvailable` + caida con tests (T-223-70), aprobacion de Franco (T-223-71), privacidad de Apple como recordatorio (T-223-72).

## Self-Check: PASSED

- `8ac6dd0c1` y `b2f53e2e1` existen en la rama `feat/compartir-logros`; `0ba1a8670` anterior.
- Archivos modificados presentes; sin borrados en los commits.
