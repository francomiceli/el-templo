---
phase: 232-compartir-una-sola-decision
plan: 05
subsystem: share
tags: [verificacion, capturas, uat, compartir]
requires: ["232-04"]
provides: [232-VERIFICATION.md, 232-UAT.md, láminas de Compartir]
key-files:
  created:
    - .planning/phases/232-compartir-una-sola-decision/capturas/
    - .planning/phases/232-compartir-una-sola-decision/232-VERIFICATION.md
    - .planning/phases/232-compartir-una-sola-decision/232-UAT.md
  modified:
    - el-templo-app/src/pages/ShareDemoPage.vue
    - el-templo-app/src/pages/SharePage.vue
    - el-templo-app/src/modules/share/components/ShareTagBand.vue
    - el-templo-app/src/modules/share/__tests__/demo-piece-source.test.ts
    - el-templo-app/src/modules/share/__tests__/share-page-source.test.ts
    - el-templo-app/src/modules/share/__tests__/share-tag-band-source.test.ts
key-decisions:
  - "Hasta 340 px de ancho «Sticker» pone el ícono arriba para que la cuenta entre en un renglón"
requirements-completed: [D-01, D-02, D-03, D-04, D-06, D-07, D-08]
---

# Fase 232, plan 05: la fase vista, medida y con sus pruebas escritas

La pieza ocupa 47,3 % de la pantalla a 360×640 y 70,9 % a 390×844, igual en todos los estados. Las capturas encontraron cuatro defectos, arreglados. D-05 y D-09 dependen de código nativo que no se ejecutó.

## Commits

- `690490ea0` el marco de la demo se achica a una ventana chica
- `bd3392e37` fix: la cinta angosta mide lo del boceto y la pieza llega al 47 %
- `2f4fd1315` fix: «Armando…» se ve encendido
- `e655143f3` fix: «✓ sumado» no tapa «Compartir»
- `0c6c65261` fix: a 320 px la cuenta entra en un renglón
- `8ac47e05c` 23 láminas WebP (2,8 MB en total)
- `613adf46c` `232-VERIFICATION.md`
- `34b42ffc2` `232-UAT.md`
- docs: este resumen

## Verificación

- Suite entera de la app, en dos mitades en paralelo: **333 archivos, 7982 tests en verde**.
- Tipos: **13 errores**, los de la base.
- `eslint` de los 48 `.ts` y `.vue` de la app que cambió la fase: limpio.
- Alcance del diff contra `590a8f415`: sin API, admin, `package.json`, lockfiles, versión ni proyectos nativos generados. `year-layout-golden` sin cambios.
- `quasar.config.js` y `public/` quedaron como estaban.

## Medidas

| Pantalla | Área de la pieza | Alto de la pieza | Sin cinta (área / alto) |
| -------- | ---------------- | ---------------- | ----------------------- |
| 360×640  | 47,3 %           | 68,8 %           | 49,4 % / 70,3 %         |
| 390×844  | 70,9 %           | 76,3 %           | 73,1 % / 77,5 %         |
| 320×568  | 42 %             | 64,8 %           |                         |

Botones visibles en Compartir (ancho × alto):

| Botón                | 360                       | 390             |
| -------------------- | ------------------------- | --------------- |
| Cerrar               | 48×48                     | 48×48           |
| Poné tu foto o video | 167×50 a 194×70           | 181×58 a 211×70 |
| Cámara               | 56×50 a 64×70             | igual rango     |
| Compartir            | 328×66                    | 358×66          |
| Sticker              | 114×56 a 66 (76×66 a 320) |                 |
| Copiar               | 48×48                     | 48×48           |

«Cambiar» 117×48, ítems de menú 236×52, «Ocultar mi código» 187×52, botones de las tarjetas de 48 o más. Los únicos toques por debajo de 48 están en «Mi 2026» y ya estaban.

## Desvíos

1. **[Regla 1] Cuatro defectos de dibujo** vistos en las capturas, cada uno con su test visto en rojo y su commit. Tocan `SharePage.vue` y `ShareTagBand.vue`, que el plan no listaba.
2. La suite corrió en dos mitades, no en una sola corrida.
3. Se sumó 320×568 a los tamaños mirados.
4. Solo para las capturas, el servidor de desarrollo sirvió la demo con Aura de mentira y «Mi 2026» a pantalla completa. El código no cambió por eso.

## Opciones elegidas ante una duda

- A 320 px el sketch no entraba, así que no había diseño aprobado: se adaptó solo hasta 340 px, sin tocar 360 ni 390.
- Lo que cumple el diseño y podría mejorarse quedó anotado en `232-VERIFICATION.md`, sin cambios.

## Herramienta

`.docs/tools/capturas-232.cjs` (ignorada por git): `node .docs/tools/capturas-232.cjs --estado e01,e03 --tam 390x844`. Levanta y apaga su propio servidor.

## Sin comprobar

- Nada nativo: el Java pasó solo por `javac`, el Swift no se compiló, no se corrió Gradle ni un test instrumentado.
- Teléfono real, historias de Instagram, TalkBack y VoiceOver.
- El rebote, los pulsos y el latido (capturas con movimiento reducido).
- El iPhone (WebKit): las capturas son de Chrome.
- `quasar build` de producción.

## Known Stubs

Ninguno.

## Self-Check: PASSED

Los tres documentos, las 23 láminas y los ocho commits existen.
