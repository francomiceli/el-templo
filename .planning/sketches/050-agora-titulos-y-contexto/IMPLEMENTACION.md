# Sketch 050 · Plan de implementación de la A (Rótulo y filete)

Este documento no toca código: es el encargo para quien lo programe, si Franco elige la A. Referencia visual: `index.html` (botón "A · Rótulo y filete") y `capturas/A-360-detalle-2x.webp`.

Rama: `feat/comunidad-2`, worktree `/home/franco/projects/et-comunidad-2`. Es un ajuste de la portada (sketch 048), sin API, sin base de datos y sin dependencias nuevas.

## Qué se ve al terminar

```
OLIMPO ─────────────────────────────
[ tarjeta terracota, sin "OLIMPO" adentro ]

ENCUENTROS ───────────── Ver los 2 ›
[ tarjeta del encuentro, sin "PRÓXIMO ENCUENTRO" ni flecha ]
```

- Dos títulos de sección sobre la página, cada uno con su filete.
- El enlace a la lista de encuentros sube al renglón de ENCUENTROS. Ya no hay enlace al final.
- Cada nombre aparece una sola vez.

## Antes de empezar: tres cosas que decide Franco

1. **La flecha de la tarjeta del encuentro.** En la A desaparece, porque vivía en la fila del rótulo. Si la quiere, va al lado del título y en 390 y 412 los títulos medianos pasan a dos renglones.
2. **Los tres textos nuevos**, todos borradores: "Ver los 2", "Ya pasaron", "Ninguno por ahora".
3. **Si no quiere tocar `EncuentroCard`** (la comparte Mi Templo): ver "Camino corto" al final.

## Archivos

Todos bajo `el-templo-app/src/`.

### 1. `constants/agora-copy.ts`

Los dos títulos **ya existen** y se reusan: `AGORA_COPY.olimpoTitle` ('Olimpo') y `AGORA_COPY.encuentrosTitle` ('Encuentros'). Son los mismos que titulan las pantallas de detalle, así la portada y el detalle no se pueden desfasar.

Se agregan tres claves a `AGORA_COVER_COPY` y una función. Textos exactos:

```ts
export const AGORA_COVER_COPY = {
  // …lo que ya está…
  /** Sketch 050: enlace del rótulo ENCUENTROS cuando no hay próximos de más y sí pasados. */
  seePastShort: 'Ya pasaron', // [BORRADOR]
  /** Sketch 050: aviso de la portada sin encuentros, debajo del rótulo ENCUENTROS (no repite la palabra). */
  noUpcomingTitle: 'Ninguno por ahora', // [BORRADOR]
} as const

/** Sketch 050: enlace del rótulo ENCUENTROS, corto porque el rótulo ya dice de qué: "Ver los 2". */
export function seeAllShort(n: number): string {
  return `Ver los ${n}` // [BORRADOR]
}
```

- `seeAllEncuentros(n)` ("Ver los 2 encuentros") y `AGORA_COPY.pastTitle` ("Encuentros que ya pasaron") **no se borran**: pasan a ser el nombre accesible del enlace.
- `AGORA_COPY.noUpcomingTitle` ("No hay encuentros próximos") sigue usándose en el detalle.
- Actualizar el comentario de cabecera del bloque de la portada: los tres nuevos son [BORRADOR].

### 2. `utils/agora-cover.ts`

`coverEncuentrosLink` devuelve el texto corto y el nombre accesible largo. Mismas reglas de hoy:

```ts
export function coverEncuentrosLink(
  upcomingCount: number,
  pastCount: number,
): { text: string; aria: string } | null {
  if (upcomingCount > 1) {
    return { text: seeAllShort(upcomingCount), aria: seeAllEncuentros(upcomingCount) }
  }
  if (pastCount > 0) return { text: AGORA_COVER_COPY.seePastShort, aria: AGORA_COPY.pastTitle }
  return null
}
```

### 3. `modules/agora/components/AgoraCoverOlimpo.vue`

- Sacar el `<span class="agora-cover__kicker">` del template y su bloque de estilos.
- `&__ttl`: `margin-top: 0` (era 6 px, el aire que lo separaba del rótulo).
- Sacar el import de `AGORA_COPY` (era su único uso en este archivo).
- Actualizar el comentario "Rótulo, título y texto…" y el de cabecera: el rótulo ahora lo pone la página.
- Nada más cambia: `view.aria` sigue leyendo el título, el Aura y el lugar.

### 4. `modules/agora/pages/AgoraPage.vue`

Template: la pila pasa a tener dos secciones con su `<h2>`. El `<h1>` sigue siendo solo para lector de pantalla.

```vue
<div class="agora-page__stack">
  <section class="agora-page__sec" aria-labelledby="agora-sec-olimpo">
    <header class="agora-page__head">
      <h2 id="agora-sec-olimpo" class="agora-page__title">{{ AGORA_COPY.olimpoTitle }}</h2>
    </header>
    <!-- esqueleto / aviso de error / AgoraCoverOlimpo, como hoy -->
  </section>

  <section class="agora-page__sec" aria-labelledby="agora-sec-encuentros">
    <header class="agora-page__head">
      <h2 id="agora-sec-encuentros" class="agora-page__title">{{ AGORA_COPY.encuentrosTitle }}</h2>
      <button
        v-if="encuentrosLink"
        type="button"
        class="agora-page__more"
        :aria-label="encuentrosLink.aria"
        @click="goEncuentros"
      >
        {{ encuentrosLink.text }}<q-icon name="chevron_right" size="18px" aria-hidden="true" />
      </button>
    </header>
    <!-- esqueleto / aviso de error / aviso vacío / EncuentroCard, como hoy -->
  </section>
</div>
```

- `EncuentroCard`: `:kicker="null"` (ver punto 5). Lo demás igual.
- Aviso vacío: `:title="AGORA_COVER_COPY.noUpcomingTitle"`.
- El botón `agora-page__more` de abajo de la pila se borra: es el del encabezado.
- Constantes de alto: `COVER_SKELETON_PX` baja de 372 a **348** (se van el rótulo, 18 px, y su margen, 6 px). El esqueleto del encuentro en la portada pasa a `ENCUENTRO_CARD_SKELETON_PX - 24` (se va la fila del rótulo, 28 px, y el cuerpo suma 4 px arriba); con nombre propio, no un número suelto.

Estilos, con los mixins reales. Hay que sumar `@import 'src/css/brand';` (ahí vive `mt-block-title`).

```scss
// Sección de la portada: el título a 8 px de su tarjeta, como `.profile-section` de Perfil.
.agora-page__sec {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

// Título de sección + filete que se apaga a la derecha (el de `agora-cover__lbl`, en terracota) + enlace.
.agora-page__head {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 16px;
  margin: 0 2px;

  &::after {
    content: '';
    order: 1;
    flex: 1;
    height: 1px;
    background: linear-gradient(90deg, rgba($pd-terra-ink, 0.5), rgba($pd-terra-ink, 0.1));
  }
}

// Sobre la PÁGINA va en tinta (terracota no llega a AA ahí): igual que `.profile-title` y `.planes-title`.
.agora-page__title {
  @include mt-block-title;
  margin: 0;
  line-height: 16px;
  color: $pd-ink;
  white-space: nowrap;
}
```

`.agora-page__more` conserva tipografía, color (`$pd-kicker-ink`), foco y el área tocable de 44 px del `::after`. Cambia:

```scss
.agora-page__more {
  order: 2; // después del filete
  align-self: center; // era flex-end
  min-height: 16px; // era 30: ahora comparte renglón con el título
  margin: -7px 0; // no hace más alto el renglón
  white-space: nowrap;
}
```

`.agora-page__stack` (la separación entre las dos secciones es mayor que entre título y tarjeta, para que cada título se lea con lo suyo):

| Ancho | `gap` entre secciones | Título a su tarjeta (`gap` de `__sec`) | `padding` |
|-------|----------------------|------|-----------|
| hasta 389 | 18 px | 8 px | 12px 14px 12px |
| 390 a 411 | 18 px | 8 px | 14px |
| 412 o más | 24 px | 10 px | 18px 16px 16px |

### 5. `modules/progression/components/EncuentroCard.vue`

- Prop `kicker: string | null` (hoy `string`). Mi Templo y la fila del detalle siguen pasando su texto: no cambian.
- `<div class="enc-card__head" v-if="kicker !== null">`. La flecha está adentro de esa fila y se va con ella.
- Clase `enc-card--bare` en la raíz cuando `kicker === null`, y:

```scss
// Sin fila de rótulo (portada de Ágora, sketch 050): el cuerpo recupera el aire de arriba.
&--bare &__body {
  padding-top: 12px;
}
```

- "Nuevo" queda donde está (al lado del título, aspecto de Mi Templo).
- Actualizar el comentario de la prop y el de cabecera.

## Tests

No se corren en local (van en CI). En local: `vue-tsc` de la app y lint.

**`utils/__tests__/agora-cover.test.ts`** (reemplaza los cuatro casos de `coverEncuentrosLink`):

- 2 próximos, 5 pasados → `{ text: 'Ver los 2', aria: 'Ver los 2 encuentros' }`
- 30 próximos, 0 pasados → `{ text: 'Ver los 30', aria: 'Ver los 30 encuentros' }`
- 1 próximo, 3 pasados → `{ text: 'Ya pasaron', aria: 'Encuentros que ya pasaron' }`
- 0 próximos, 1 pasado → igual que el anterior
- 1 próximo, 0 pasados → `null`
- 0 y 0 → `null`

**`constants/__tests__/agora-copy.test.ts`**:

- En "textos fijos": `seeAllShort(2)` es 'Ver los 2', `seePastShort` es 'Ya pasaron', `AGORA_COVER_COPY.noUpcomingTitle` es 'Ninguno por ahora'.
- Sumar `seeAllShort` al recorrido del test de vocabulario (la palabra prohibida).
- El test "nada sin usar" tiene que seguir pasando: `seeAllEncuentros` y `pastTitle` ahora se usan en `agora-cover.ts` como nombre accesible.

**`modules/agora/components/__tests__/agora-portada-source.test.ts`**:

- Cambiar "dos piezas en orden fijo…": el orden es título Olimpo, `<AgoraCoverOlimpo`, título Encuentros, enlace, `<EncuentroCard`. El enlace va **antes** de la tarjeta y adentro de `agora-page__head`.
- Cambiar "el encuentro es EncuentroCard…": `:kicker="null"` en lugar de `ENCUENTROS_COPY.kicker`.
- Nuevos:
  - hay exactamente dos `<h2`, con `AGORA_COPY.olimpoTitle` y `AGORA_COPY.encuentrosTitle`, en ese orden, y un solo `<h1`;
  - **nada se nombra dos veces**: `AGORA_COPY.olimpoTitle` no aparece en el template de `AgoraCoverOlimpo.vue`, y `ENCUENTROS_COPY.kicker` no aparece en `AgoraPage.vue`;
  - el bloque `.agora-page__title` incluye `@include mt-block-title` y `color: $pd-ink`;
  - el enlace lleva `:aria-label="encuentrosLink.aria"` y sigue teniendo el `::after` de 44 px;
  - la tarjeta del Olimpo ya no tiene `agora-cover__kicker` ni en el template ni en los estilos;
  - el aviso vacío usa `AGORA_COVER_COPY.noUpcomingTitle`.
- `expectNoMeasuring` sigue igual: no se mide nada con código.

**`modules/progression/components/__tests__/encuentro-card-source.test.ts`**:

- La prop `kicker` acepta `null`; la fila `enc-card__head` lleva `v-if="kicker !== null"`.
- `enc-card--bare` existe y solo cambia el `padding-top` del cuerpo.
- En "las cuatro props de siempre…": Mi Templo sigue pasando `ENCUENTROS_COPY.kicker` (leer `MiTemplo.vue`).

## Cómo comprobarlo

1. `vue-tsc` y lint de la app en local (CI no revisa tipos de la app).
2. En staging, en un teléfono de 360 de ancho, con dos encuentros publicados y uno "Nuevo" de título largo: la portada tiene que entrar sin desplazar. En el sketch sobran 19 px; la tarjeta real puede medir unos px distinto.
3. Los cinco estados del sketch: con puesto, un solo encuentro (sin enlace), sin encuentros ("Ninguno por ahora" y "Ya pasaron"), sin Aura, y quien no participa.
4. Lector de pantalla: "Ágora, encabezado 1; Olimpo, encabezado 2; …; Encuentros, encabezado 2; Ver los 2 encuentros, botón".
5. Mi Templo: la tarjeta del próximo encuentro tiene que verse igual que antes.

## Lo que no entra

- El cartel de quien no participa sigue diciendo "El Olimpo de El Templo" debajo de OLIMPO. Ese texto (`OLIMPO_GATE_COPY`) lo comparte el detalle, donde hoy pasa lo mismo. Si Franco lo quiere cambiar, es un texto aparte.
- La frase de qué es Ágora (README, 1a). Si se quiere, va solo en la primera visita, con la marca `agora-portada` que ya existe.
- Las pantallas de detalle, la tarjeta de Mi Templo y la API.
- "Encuentros que ya pasaron" en el detalle es el único título de página que no va en tinta: se puede alinear en otro momento.

## Camino corto (sin tocar `EncuentroCard`)

Si no se quiere cambiar la tarjeta compartida: la portada pasa otro texto por la prop que ya existe, `:kicker="AGORA_COVER_COPY.nextKicker"` con `nextKicker: 'El próximo'` [BORRADOR], y la fila con la flecha se queda. Cuesta 24 px: a 360, con dos encuentros y título de dos renglones, hay que desplazar unos 5 px (hoy son 13). Quedan dos rótulos en mayúsculas apilados (ENCUENTROS y EL PRÓXIMO), que es lo que la A quería evitar. Son 4 archivos en lugar de 5.

## Documentos del proyecto

Al implementar, anotar en las decisiones de la fase 221 que el rótulo "OLIMPO" sale de la tarjeta y que la tarjeta del encuentro de la portada va sin fila de rótulo (cambia lo decidido en el sketch 048).
