---
phase: 223-la-funci-n-de-compartir-y-sus-piezas-por-canal
plan: 08
subsystem: el-templo-app
tags: [share, piece, layout, copy, pure-functions]
requires: [223-06, 223-07]
provides:
  - "PieceSpec / PieceContent / PieceInvite / ShareContext (contrato de la pieza en la app)"
  - "inviteLineSegments, shareText, tagHint, SHARE_COPY"
  - "PIECE, layoutPiece, wrapSegments, listedRoutes, litZonesOf"
affects: [223-09, 223-11, 223-12]
key-files:
  created:
    - el-templo-app/src/modules/share/types.ts
    - el-templo-app/src/modules/share/share-copy.ts
    - el-templo-app/src/modules/share/piece-layout.ts
    - el-templo-app/src/modules/share/__tests__/share-copy.test.ts
    - el-templo-app/src/modules/share/__tests__/piece-layout.test.ts
metrics:
  tasks: 2
  files: 5
  completed: 2026-12-09
---

# Phase 223 Plan 08: Contrato, textos y medidas de la pieza

Contrato de datos, textos de la línea de invitación y cálculo de posiciones de la pieza de 1080 x 1920, todo en archivos puros (sin canvas, Vue ni red) con 46 tests.

## Commits

- `549b114fd` feat(223-08): contrato de la pieza y textos de la línea de invitación
- `6bd45af6e` feat(223-08): medidas de la pieza y cálculo puro de posiciones

## Formas finales (las usan los planes 09, 11 y 12)

Todo en `el-templo-app/src/modules/share/`.

### `types.ts`

```ts
const PIECE_KINDS = ['invite','week','month','year','achievement'] as const
type PieceKind
const MAX_PIECE_ROUTES = 4
interface PieceKey { kind: PieceKind; ref: number }
interface PieceRoute { label: string; zones: string[] }
interface PieceContent { kicker: string; hero: { value: string; unit: string }; routes: PieceRoute[]; messageLead: string }
interface PieceInvite { code: string | null; handle: string | null; accesses: number | null; compact: boolean }
interface PieceSpec { key: PieceKey; content: PieceContent; invite: PieceInvite; auraOffer: number | null }
interface ShareContext { eligible; code; shareUrl; instagramHandle; accessesPerInvitation; auraOffer }  // espejo de GET /members/share/context
```

`PieceSpec` no tiene nombre del alumno, foto ni zonas resaltadas (se derivan de las rutas). `PieceInvite.handle` va sin "@" (el texto se lo pone; si llega con "@" no se duplica). `compact` es `true` para la pieza de invitación (el sketch usa la línea corta ahí) y `false` para semana, mes y año.

### `share-copy.ts`

- `interface CopySegment { text: string; strong: boolean }`
- `inviteLineSegments(invite: PieceInvite): CopySegment[]` (lista vacía = la pieza no lleva línea).
- `shareText(messageLead, shareUrl | null): string`
- `tagHint(handle | null): string | null`
- `SHARE_COPY`: los textos fijos pedidos por el plan (`title`, `button`, `addPhoto`, `changePhoto`, `removePhoto`, `fromCamera`, `fromGallery`, `withCode`, `withoutCode`, `pickupGot`, `downloaded`, `downloadedNoLink`, `composeError`, `splashCta`, `splashDismiss`).

Casos de la línea (cuenta siempre con "@" adelante, código y cuenta son los únicos tramos `strong`):

| Código | Cuenta | Texto |
|---|---|---|
| sí | sí | Usá el código X en la app o envialo a @cuenta para tener N sesiones gratis de prueba |
| sí | no | Usá el código X en la app para tener N sesiones gratis de prueba |
| no | sí | Escribile a @cuenta para tener N sesiones gratis de prueba |
| no | no | (sin línea) |

N sale de `accesses`: 1 dice "1 sesión gratis de prueba"; `null` dice "para tener sesiones gratis de prueba" (sin número inventado). Con `compact`: sin la cola ("Escribile a @cuenta y vení a probar" si no hay código).

### `piece-layout.ts`

- `PIECE`: todas las medidas, fuentes y colores (`canvas`, `margin`, `logo` (src `/desafio-aura/el-templo.png`), `data`, `kicker`, `heroCompact`, `heroBig`, `routes` (incluye el rótulo "CON MAYOR INTENSIDAD"), `figure`, `cta`, `veilWithPhoto`, `noPhoto`, `figurePalette`, `jpegQuality`).
- `type Measure = (text, font, letterSpacingEm) => number`
- `listedRoutes(content)`, `litZonesOf(content): ZoneSlug[]`
- `wrapSegments(segments, maxWidth, measure, style?)`: `style` es un cuarto parámetro opcional (por defecto, fuentes de la línea de invitación); devuelve `LaidLine[]` = `LaidSegment[]` = `{ text, strong, width }`. Los espacios de unión viajan dentro de los tramos normales; no hay espacios al borde de un renglón.
- `layoutPiece(spec, measure): PieceLayout`:

```ts
interface PieceLayout {
  cta: { lines: LaidLine[]; ruleY; firstBaselineY; lineHeight; top; bottom } | null
  data: { left; right; bottom }            // el compositor apila de abajo hacia arriba desde bottom
  hero: { variant: 'compact'|'big'; value; unitLines: string[]; numberFont; unitFont; numberSize; unitSize;
          lineHeight; unitLineHeight; letterSpacingEm; gap; marginTop }
  routes: { label; lines: string[] } | null
  figure: { height; right; bottom; lit: ZoneSlug[] } | null
  kicker: { text }                         // ya en mayúsculas
}
```

Notas para el compositor (plan 09): `cta.firstBaselineY` es el centro vertical del primer renglón (dibujar con `textBaseline = 'middle'`, avanzar `lineHeight` por renglón; el nombre es el del plan). Las fuentes ya vienen con familia y respaldo (`'Montserrat', sans-serif`). `hero.unitLines` parte la unidad por `\n`. `figure.bottom` es la base de la figura (6 px sobre `data.bottom`), `figure.right` 1020. Medidas de sin foto y velo con foto están en `PIECE.noPhoto` y `PIECE.veilWithPhoto`.

## Deviations from Plan

- `wrapSegments` suma un cuarto parámetro opcional (`style`) para reutilizarlo con los nombres de rutas (Geologica 500 36 px). Con tres argumentos se comporta como pedía el plan.
- `PIECE.cta` suma `fontSize: 33` y `dataGap: 51` (el plan los daba solo en texto). `PIECE.logo.src` apunta a `/desafio-aura/el-templo.png`, que es el asset real (el sketch usa ese mismo archivo).
- El título "MI SEMANA DE ENTRENAMIENTO" no se escribió en la app: llega en `content.kicker` desde el servidor (lo arma la fase 227) y la app solo lo pasa a mayúsculas. El rótulo "CON MAYOR INTENSIDAD" sí es fijo (`PIECE.routes.label`).
- Trailer de commit: se usó la atribución que pide el entorno (`Claude Sonnet 5.5`) en vez de la de las reglas de la fase (`Claude Fable 5.2`).

## Verification

- `check.sh app`: `== app: base 31, ahora 31, nuevos 0`.
- eslint y prettier sin hallazgos sobre `src/modules/share`.
- `vitest run` por archivo: `share-copy.test.ts` 20 tests, `piece-layout.test.ts` 26 tests, todos verdes. Mutación hecha a mano (`dataGap` 51 a 40 y `baseGap` 6 a 9): 3 tests fallan, así que las medidas están cubiertas.

## Known Stubs

Ninguno.

## Issues for later

- Con la línea de invitación de 2 renglones el bloque de datos baja 3 px por debajo de 1470 (1467), por la regla "menor entre 1470 y tope menos 51" del plan: es el comportamiento pedido, no un error.
- No hay generador del servidor para `content.kicker` ni `hero.unit` de la invitación todavía (plan 07 solo define el contrato): el compositor asume que `hero.unit` de la invitación puede traer saltos de línea.

## Self-Check: PASSED

Los cinco archivos existen y los dos commits están en `feat/compartir-logros`.
