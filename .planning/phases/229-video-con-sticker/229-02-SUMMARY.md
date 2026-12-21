---
phase: 229-video-con-sticker
plan: 02
subsystem: app/native-plugin
tags: [capacitor-plugin, media3, lockfile, manifest]
requires: [229-01]
provides: [paquete local templo-video, enganche link:, queries VIDEO_CAPTURE]
affects: [229-03..229-07]
key-files:
  created:
    - el-templo-app/src-capacitor/plugins/templo-video/package.json
    - el-templo-app/src-capacitor/plugins/templo-video/TemploVideo.podspec
    - el-templo-app/src-capacitor/plugins/templo-video/Package.swift
    - el-templo-app/src-capacitor/plugins/templo-video/.gitignore
    - el-templo-app/src-capacitor/plugins/templo-video/android/build.gradle
    - el-templo-app/src-capacitor/plugins/templo-video/android/src/main/AndroidManifest.xml
    - el-templo-app/test/templo-video-package.test.ts
  modified:
    - el-templo-app/src-capacitor/package.json
    - el-templo-app/src-capacitor/pnpm-lock.yaml
    - el-templo-app/src-capacitor/android/app/src/main/AndroidManifest.xml
requirements: [VS-01, VS-07]
---

# Phase 229 Plan 02: Paquete local templo-video Summary

Esqueleto del plugin `templo-video` enganchado por `link:` para que `cap sync` lo descubra en Android e iOS, con Media3 1.11.2 fijado y `<queries>` para grabar video.

## Hecho

- Paquete con `package.json` (clave `capacitor`, sin `main`/`types`), `TemploVideo.podspec`, `Package.swift` (producto `TemploVideo`, targets `TemploVideoPlugin` y `TemploVideoPluginTests` con `resources: [.copy("Fixtures")]`), `.gitignore` y módulo Android (`com.eltemplo.video`, Media3 transformer/effect/common 1.11.2, Java 21, sin Kotlin).
- `src-capacitor/package.json`: `"templo-video": "link:./plugins/templo-video"` al final de `dependencies`.
- Lockfile editado A MANO: 3 líneas sumadas, 0 quitadas (`git diff --numstat`: `3 0`).
- Manifest de la app: `<queries>` con `android.media.action.VIDEO_CAPTURE`; permisos y `<provider>` intactos; sin `RECORD_AUDIO`.
- Test de fuente `test/templo-video-package.test.ts` (12 tests): enganche, lockfile vs package.json (specifier de cada dependencia y ninguna de más), clave `capacitor`, sin `.js/.ts`, nombres fijos, Media3, queries, permisos prohibidos, `MainActivity` sin `registerPlugin`.

## Commits

- `64d815f24` feat(229-02): paquete local templo-video
- `7a1f456ee` feat(229-02): enganche link:, queries y candado

## Verificación

- RED confirmado: 3 de 12 tests fallaban antes de editar package.json, lockfile y manifest.
- `test/templo-video-package.test.ts` + `test/ios-info-plist.test.ts`: 17 tests en verde.
- `check.sh app`: `app total 12 nuevos 0`.
- eslint sobre el test: limpio.
- Suite entera de la app: 313 archivos, 7317 tests, todo en verde (sin rojos; antes 7305, +12 nuevos).
- No se tocaron `capacitor.settings.gradle`, `capacitor.build.gradle`, `Podfile`, `project.pbxproj` ni `MainActivity.java`.

## Supuestos

- Podspec: licencia `'Proprietary'`, homepage `https://eltemplo.org`, autor `El Templo`, source git ficticio con tag de versión (el plan pedía valores fijos propios).
- `android/build.gradle` copia del molde `buildscript` (AGP 8.13.0) y `release { minifyEnabled false }` como `@capacitor/share`; no se agregó `proguard-rules.pro` (el molde tampoco lo trae y minify está apagado en el módulo).
- No se incluyó `androidxCoreVersion` porque el plan no lo lista; el módulo no depende de `androidx.core` directamente (llega transitivo vía appcompat). Si los planes 03/04 lo necesitan, se suma ahí.
- `version: link:plugins/templo-video` en el lockfile tal cual lo dice el plan (`excludeLinksFromLockfile: false` está en el lockfile, o sea que pnpm registra los `link:`).

## Desvíos

Ninguno.

## Sin compilar / sin verificar en esta máquina

- Que `pnpm install --frozen-lockfile` acepte la entrada escrita a mano: solo lo confirma el workflow del plan 07 o el primer build de tiendas.
- Que `cap sync` descubra el plugin y que `Package.swift`/podspec resuelvan (no hay Xcode ni `cap sync` local).
- Que Gradle resuelva Media3 1.11.2 y que el módulo compile (aún no hay clases Java; `./gradlew` prohibido).
- Los dirs `ios/Sources/TemploVideoPlugin`, `ios/Tests/TemploVideoPluginTests/Fixtures` y los fuentes Java no existen todavía: `Package.swift` apunta a ellos y los crean los planes 04-06.

## Para el plan siguiente

- El paquete ya está listo para recibir `android/src/main/java/com/eltemplo/video/*.java`; el módulo ya trae appcompat, activity y Media3.
- `@CapacitorPlugin` debe quedar al comienzo de línea (`cap sync` lo busca así).

## Self-Check: PASSED
