# Sketch 050 · Plan de implementación de la versión final

**Estado: aprobada por Franco el 2026-12-02 ("vamos con esta versión final"). Lista para programar.**

Este documento no toca código: es el encargo para quien lo programe. Referencia visual: `index.html` (abre en "Lo último", tercera columna) y `capturas/prueba-5s-final-360.webp`.

Rama: `feat/comunidad-2`, worktree `/home/franco/projects/et-comunidad-2`. Es un ajuste de la portada (sketch 048) y de los textos del botón y del contador de encuentros. Toca la app y, por un texto cada uno, la API y el admin. Sin rutas nuevas, sin base de datos y sin dependencias nuevas.

## Qué se ve al terminar

```
[ barra de arriba, terracota, sin sombra ]
── ÁGORA · LA PLAZA DE EL TEMPLO ──     ← sobre el mismo terracota, que se deshace hacia la página

ENCUENTROS ───────────── Ver los 2 ›
[ tarjeta del encuentro: sin "PRÓXIMO ENCUENTRO", sin flecha, "nuevo" es solo el punto ]
[ pie en un renglón:  (caras) 23 irán            [ Voy  +2✦ ] ]

OLIMPO ─────────────────────────────
[ tarjeta terracota, sin "OLIMPO" adentro ]
```

Lo que pidió Franco el 2026-12-02, en orden:

1. Los nombres salen de las tarjetas a la página, con filete, a la izquierda (la A).
2. Arriba, centrada, la línea "Ágora · la plaza de El Templo".
3. Esa línea va sobre el terracota de la barra de arriba y termina en un degradé hacia el color claro de la página. **Sin ningún espacio claro entre la barra y la línea** (en una versión del sketch apareció; ver punto 6).
4. En la tarjeta del encuentro, "Nuevo" es solo el punto, sin la palabra.
5. **Primero Encuentros, después Olimpo.**
6. En el pie del encuentro, el botón va en el mismo renglón que el contador.
7. En todas las vistas de encuentros: "23 van" pasa a **"23 irán"**, y el botón dice **"Voy"** siempre (reemplaza a "Yo también" y también a "Asisto").

## Decisiones

Cerrada por Franco: **"Asisto" también pasa a "Voy"** (una sola palabra para el botón en todos lados).

Las demás no las contestó: se programa con la recomendada y se le avisa en el resumen final, para que las vea en staging.

1. ~~"Asisto" → ¿"Voy" también?~~ **Sí** (Franco, 2026-12-02). Ver archivos 7 a 9.
2. **"Quiénes van" → ¿"Quiénes irán"?** Es el título de la fila y de la hoja con la lista. Recomiendo dejar "Quiénes van" (es un nombre, no una cuenta) y cambiar solo el contador. Lo mismo para el aviso del celular "Mirá quiénes van" (lo arma la API).
3. **La flecha de la tarjeta del encuentro** desaparece, porque vivía en la fila del rótulo. La tarjeta entera sigue abriendo el encuentro.
4. **Sin la palabra "Nuevo" en la lista de encuentros también**, o solo en la portada. Franco lo pidió mirando la portada. Recomiendo los dos lugares, para que el punto signifique lo mismo.
5. **Los textos nuevos**, todos borradores: "la plaza de El Templo", "Ver los 2", "Ya pasaron", "Ninguno por ahora".
6. **Sin encuentros próximos**, la pantalla abre con el aviso "Ninguno por ahora" y el Olimpo queda abajo. Se ve bien en el sketch (estado "Sin encuentros"). Si no gusta, la regla alternativa es "sin próximos, el Olimpo sube".

## Archivos

Del 1 al 7, bajo `el-templo-app/src/`. El 8 es de la API y el 9 del admin.

### 1. `constants/agora-copy.ts`

Los dos títulos **ya existen** y se reusan: `AGORA_COPY.olimpoTitle` ('Olimpo') y `AGORA_COPY.encuentrosTitle` ('Encuentros').

Se agrega a `AGORA_COVER_COPY`:

```ts
export const AGORA_COVER_COPY = {
  // …lo que ya está…
  /** Sketch 050: lo que sigue a "Ágora · " en la línea de arriba de la portada. */
  tagline: 'la plaza de El Templo', // [BORRADOR]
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
- `AGORA_COPY.newLabel` ('Nuevo') deja de mostrarse en la tarjeta (ver archivo 5). Si no queda ningún uso, se borra (el test "nada sin usar" lo va a pedir).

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
- Sacar el import de `AGORA_COPY` si era su único uso en este archivo.
- Actualizar los comentarios: el rótulo ahora lo pone la página.
- `view.aria` no cambia.

### 4. `modules/agora/pages/AgoraPage.vue`

Template. El `<h1>` deja de ser solo para lector de pantalla: es la línea de arriba. **Encuentros va primero.**

```vue
<h1 class="agora-page__ins">
  <span>{{ AGORA_TAB_LABEL }} · {{ AGORA_COVER_COPY.tagline }}</span>
</h1>

<div class="agora-page__stack">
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

  <section class="agora-page__sec" aria-labelledby="agora-sec-olimpo">
    <header class="agora-page__head">
      <h2 id="agora-sec-olimpo" class="agora-page__title">{{ AGORA_COPY.olimpoTitle }}</h2>
    </header>
    <!-- esqueleto / aviso de error / AgoraCoverOlimpo, como hoy -->
  </section>
</div>
```

- `EncuentroCard`: `:kicker="null"` (ver archivo 5). Lo demás igual.
- Aviso vacío: `:title="AGORA_COVER_COPY.noUpcomingTitle"`.
- El botón `agora-page__more` de abajo de la pila se borra: es el del encabezado.
- `COVER_SKELETON_PX` baja de 372 a **348** (se van el rótulo, 18 px, y su margen, 6 px). El esqueleto del encuentro en la portada pierde la fila del rótulo (28 px, y el cuerpo suma 4 arriba) y un renglón del pie (ver archivo 5): con nombre propio, no un número suelto. En el sketch la tarjeta mide 171 px a 360.
- Si las dos secciones cargan por separado, el esqueleto de Encuentros tiene que reservar su alto para que el Olimpo no salte al llegar el encuentro.

**La línea de Ágora (cuidado acá: no puede quedar un espacio claro entre la barra y la línea).**

```scss
// Sketch 050: la línea de la portada sigue el terracota de la barra de arriba y se deshace hacia la página.
// Va PEGADA a la barra: sin padding arriba en la página, −1 px de margen (como `.mobile-greeting` de
// MainLayout) y la barra sin sombra en esta ruta. El fondo es un ::before con máscara: el texto no se apaga.
.agora-page__ins {
  @include pd-kicker-light; // Cinzel 700, 0.14em, mayúsculas
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  gap: 10px;
  height: 38px;
  margin: -1px 0 -8px;
  padding: 4px 16px 0;
  font-size: 12px;
  line-height: 16px;
  color: $pd-terra-text; // #f2ede5, el claro de los textos sobre terracota (el de la tarjeta del Olimpo)
  white-space: nowrap;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    // Los colores del borde de abajo de la barra (su degradé es a 135°): terracota a la izquierda, dorado viejo a la derecha.
    background: linear-gradient(90deg, mix($brand-terracotta, $brand-aged-gold, 80%), $brand-aged-gold);
    mask-image: linear-gradient(180deg, #000 0%, #000 52%, rgba(#000, 0.55) 74%, rgba(#000, 0.18) 90%, transparent 100%);
  }

  // Dos filetes cortos que flanquean el texto, en marfil.
  &::after { /* o dos <i aria-hidden> como en el sketch: flex 1, 1 px de alto, margin-top 8px */ }

  @media (min-width: 412px) {
    height: 44px;
    padding-top: 6px;
  }
}
```

En el sketch el texto es `#f6ecdd`, casi igual a `$pd-terra-text`. Los filetes son `linear-gradient(90deg, rgba(246,236,221,0), rgba(246,236,221,.55))` y su espejo.

Las cuatro causas posibles del espacio claro, y cómo se evita cada una:

| Causa | Qué hacer |
|-------|-----------|
| El `padding` de arriba de la página o de la pila | La línea va **afuera** de `.agora-page__stack`, como primer hijo de la página, y la pila no lleva `padding-top` |
| La sombra de la barra (`elevated`) cae sobre la línea y dibuja un borde | `MainLayout.vue`: la barra no se eleva en la portada de Ágora (archivo 6) |
| Una línea de 1 px por redondeo entre la barra y la página | `margin-top: -1px`, igual que `.mobile-greeting` |
| El color de arriba de la línea no coincide con el de abajo de la barra | El fondo de la línea usa los colores del borde de abajo de la barra, no el degradé a 135° desde cero. Revisarlo en el teléfono a 360 y a 412 |

Si en un teléfono real igual aparece una costura, el plan B es meter la línea **adentro** de `q-header`, debajo del toolbar (una sola superficie pintada), y dejar afuera solo el degradé.

**Las secciones.** Hay que sumar `@import 'src/css/brand';` (ahí vive `mt-block-title`).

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

.agora-page__more {
  order: 2; // después del filete
  align-self: center; // era flex-end
  min-height: 16px; // era 30: ahora comparte renglón con el título
  margin: -7px 0; // no hace más alto el renglón
  white-space: nowrap;
}
```

`.agora-page__more` conserva tipografía, color (`$pd-kicker-ink`), foco y el área tocable de 44 px de su `::after`.

`.agora-page__stack` (la separación entre las dos secciones es mayor que entre título y tarjeta, para que cada título se lea con lo suyo):

| Ancho | De la línea de Ágora al primer título | Entre secciones (`gap`) | Título a su tarjeta | `padding` de la pila |
|-------|------|------|------|------|
| hasta 389 | 8 px | 22 px | 8 px | 8px 14px 12px |
| 390 a 411 | 8 px | 22 px | 8 px | 8px 14px 14px |
| 412 o más | 10 px | 24 px | 10 px | 10px 16px 16px |

(El `padding` de arriba de la pila es el aire entre la línea y el primer título, ya descontado el `margin-bottom: -8px` de la línea, que hace que el degradé termine justo donde empieza ENCUENTROS.)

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

- **Solo el punto.** Se borra `<span class="enc-card__new">{{ AGORA_COPY.newLabel }}</span>` en los dos lugares donde está (al lado del título y al lado del rótulo). Queda `<NoveltyDot />`, que ya trae su palabra para lector de pantalla ("Novedad"), así que no se pierde nada. El punto solo necesita `margin-top: 6px` para quedar a la altura del primer renglón del título. Se borra también el estilo `&__new`.
- **El pie en un renglón.** No hace falta cambiar ningún estilo: con "Voy" el botón mide unos 118 px (con "Yo también", 177) y a 360 entra al lado de las caras y del contador con unos 50 px de sobra. Se deja el `flex-wrap: wrap` como red para letra grande del sistema. Actualizar el comentario que hoy dice "en teléfonos de 360 px el botón (177 px con "Yo también") baja a un renglón propio".
- Con cupo ("23 de 40 lugares") el contador es más largo: si no entra, se parte el contador en dos renglones y el botón se queda en su renglón. Mirarlo en staging con un encuentro con cupo.

### 6. `layouts/MainLayout.vue`

La barra de arriba no lleva sombra en la portada de Ágora, igual que en Mi Templo:

```ts
import { AGORA_PATH } from 'src/utils/nav-tabs'
const isAgoraCover = computed(() => route.path === AGORA_PATH)
```

```vue
:elevated="!isMiTemplo && !isAgoraCover"
```

Solo la portada (`/agora`): el Olimpo y la lista de encuentros (`/agora/olimpo`, `/agora/encuentros`) siguen con la barra de siempre.

### 7. `constants/encuentros-copy.ts` ("23 irán" y "Voy")

```ts
attend: 'Voy',           // era 'Asisto'
// attendToo se borra (era 'Yo también'): ya no hay dos palabras
goingNoCount: 'irán',    // era 'van' (con la cantidad oculta)
emptySheet: 'Tocá "Voy" y sé el primero.',                        // era 'Tocá "Asisto"…'
noticeCancelledDetail: 'Te avisamos porque habías puesto "Voy".', // era '…puesto "Asisto".'

/** "irán" / "irá" (un solo anotado). */
export function goingLabel(count: number): string {
  return count === 1 ? 'irá' : 'irán'
}
```

- Con eso cambian solos el contador de la tarjeta (Mi Templo, portada y lista de Ágora), la página del encuentro y el subtítulo de la hoja de anotados ("132 irán · sábado 19 de diciembre"): todos salen de `goingCounter` y `attendeesSubtitle` en `utils/encuentro-view.ts`.
- `attendLabel()` (en `utils/encuentro-view.ts`) existía para elegir entre "Yo también" y "Asisto". Ya no elige nada: se borra, y quien la llamaba usa `ENCUENTROS_COPY.attend`. En `EncuentroCta.vue` la palabra "se congela al tocar" porque podía cambiar de ancho al sumarse el primer anotado: con una sola palabra ese cuidado sobra (sacarlo solo si queda claramente más simple; si no, dejarlo).
- `attendWithAura` pierde el caso especial de "Yo también voy": el nombre accesible queda "Voy. Sumás 3 de Aura".
- Actualizar los comentarios que nombran "Asisto" o "Yo también" como texto del botón (`EncuentroCard.vue`, `EncuentroCta.vue`, `EncuentroActionBar.vue`, `MiTemplo.vue`, `AttendeesSheet.vue`). **Los nombres internos no se tocan**: el modo `asisto`, el estado `'asisto'` del botón, `asistoAuraBackdrop`, `awardAsisto` y demás siguen llamándose igual.

**No cambia:** "Quiénes van" (`whoIsGoing`), "no ves quiénes van", `going: 'Vas'`, `chipGoing: 'Vas'`.

### 8. API: `el-templo-api/src/modules/aura/movement-labels.ts`

El alumno lee este texto en el detalle de su Aura, así que tiene que decir lo mismo que el botón:

```ts
: `Pusiste "Voy": ${title}`;   // era `Pusiste "Asisto": ${title}`
```

Se arma al leer, no se guarda: los movimientos viejos pasan a decir "Voy" solos, sin migración. Tests que lo esperan: `test/unit/aura-movement-labels.test.ts` y `test/aura/member-aura-movements.test.ts` (los demás archivos de test que dicen "Asisto" lo usan como nombre del modo, en descripciones: no cambian).

El aviso del celular "Mirá quiénes van" (`modules/notifications/types.ts`) **no cambia**.

### 9. Admin: `el-templo-admin/src/constants/encuentros-copy.ts`

El staff arma el encuentro viendo el botón del alumno, y varios textos lo citan. Todos pasan a "Voy":

| Clave | Hoy | Queda |
|-------|-----|-------|
| `attend` (vista previa de la tarjeta) | Asisto | Voy |
| `asistoTitle` | Con "Asisto" | Con "Voy" |
| `auraHelpOn` | Se suma al tocar "Asisto" y se retira… | Se suma al tocar "Voy" y se retira… |
| `sundayNote` | …o hacelo con "Asisto". | …o hacelo con "Voy". |
| `cancelNotice` | …a quienes pusieron "Asisto". | …a quienes pusieron "Voy". |
| `reminder` | …a quienes pusieron "Asisto" | …a quienes pusieron "Voy" |
| aviso al cancelar (función, 2 textos) | …quien puso / que pusieron "Asisto". | …"Voy". |

- Si la vista previa (`EncuentroCardPreview.vue`) dibuja el contador con "van" o el botón con "Yo también", llevarlos a "irán" y "Voy" para que muestre lo que va a ver el alumno.
- "Mostrar cuántos van" (`showGoingCount`) **no cambia**.
- `src/utils/__tests__/encuentro-wizard.test.ts`: cambiar solo los casos que comparan estos textos; los que dicen "modo Asisto" en la descripción quedan.

Son tres componentes (app, API y admin): van en el mismo push.

## Tests

No se corren en local (van en CI). En local: `vue-tsc` de la app y lint.

**`utils/__tests__/agora-cover.test.ts`** (reemplaza los casos de `coverEncuentrosLink`):

- 2 próximos, 5 pasados → `{ text: 'Ver los 2', aria: 'Ver los 2 encuentros' }`
- 30 próximos, 0 pasados → `{ text: 'Ver los 30', aria: 'Ver los 30 encuentros' }`
- 1 próximo, 3 pasados → `{ text: 'Ya pasaron', aria: 'Encuentros que ya pasaron' }`
- 0 próximos, 1 pasado → igual que el anterior
- 1 próximo, 0 pasados → `null`
- 0 y 0 → `null`

**`constants/__tests__/agora-copy.test.ts`**:

- En "textos fijos": `tagline` es 'la plaza de El Templo', `seeAllShort(2)` es 'Ver los 2', `seePastShort` es 'Ya pasaron', `AGORA_COVER_COPY.noUpcomingTitle` es 'Ninguno por ahora'.
- Sumar `seeAllShort` y `tagline` al recorrido del test de vocabulario (la palabra prohibida).
- El test "nada sin usar" tiene que seguir pasando: `seeAllEncuentros` y `pastTitle` se usan en `agora-cover.ts`; `newLabel` se borra si quedó sin uso.

**`modules/agora/components/__tests__/agora-portada-source.test.ts`**:

- Cambiar "un `<h1>` con AGORA_TAB_LABEL, solo para lector de pantalla": sigue habiendo un solo `<h1>`, ahora con clase `agora-page__ins`, con `AGORA_TAB_LABEL` y `AGORA_COVER_COPY.tagline`, y está **antes** y **afuera** de `agora-page__stack`.
- Cambiar "dos piezas en orden fijo…": el orden es `<h1`, título Encuentros, enlace, `<EncuentroCard`, título Olimpo, `<AgoraCoverOlimpo`. **Encuentros antes que Olimpo.** El enlace va antes de la tarjeta y adentro de `agora-page__head`.
- Cambiar "el encuentro es EncuentroCard…": `:kicker="null"` en lugar de `ENCUENTROS_COPY.kicker`.
- Nuevos:
  - hay exactamente dos `<h2`, con `AGORA_COPY.encuentrosTitle` y `AGORA_COPY.olimpoTitle`, en ese orden;
  - **nada se nombra dos veces**: `AGORA_COPY.olimpoTitle` no aparece en el template de `AgoraCoverOlimpo.vue`, y `ENCUENTROS_COPY.kicker` no aparece en `AgoraPage.vue`;
  - **sin hueco arriba**: el bloque `.agora-page__ins` tiene `margin: -1px` arriba y el bloque `.agora-page__stack` no tiene `padding` de arriba mayor a 10 px en ningún ancho; `MainLayout.vue` contiene `!isAgoraCover` en `:elevated`;
  - el bloque `.agora-page__title` incluye `@include mt-block-title` y `color: $pd-ink`;
  - el enlace lleva `:aria-label="encuentrosLink.aria"` y sigue teniendo el `::after` de 44 px;
  - la tarjeta del Olimpo ya no tiene `agora-cover__kicker` ni en el template ni en los estilos;
  - el aviso vacío usa `AGORA_COVER_COPY.noUpcomingTitle`.
- `expectNoMeasuring` sigue igual: no se mide nada con código.

**`modules/progression/components/__tests__/encuentro-card-source.test.ts`**:

- La prop `kicker` acepta `null`; la fila `enc-card__head` lleva `v-if="kicker !== null"`.
- `enc-card--bare` existe y solo cambia el `padding-top` del cuerpo.
- El template ya no contiene `AGORA_COPY.newLabel` ni `enc-card__new`; sigue habiendo `<NoveltyDot` en los dos contextos.
- En "las cuatro props de siempre…": Mi Templo sigue pasando `ENCUENTROS_COPY.kicker` (leer `MiTemplo.vue`).

**`utils/__tests__/encuentro-view.test.ts`** (los que hoy esperan las palabras viejas):

- `goingLabel(132)` es 'irán' y `goingLabel(1)` es 'irá'.
- `goingCounter` con 132 anotados: `{ main: '132', suffix: 'irán', waitLine: null }`; con la cantidad oculta, `suffix: 'irán'`.
- Se borran los casos de `attendLabel` (la función ya no existe). Queda uno que fija la palabra: `ENCUENTROS_COPY.attend` es 'Voy'.
- `attendWithAura(ENCUENTROS_COPY.attend, 3)` es 'Voy. Sumás 3 de Aura'; se borra el caso "lo dice como frase" y los que usan `attendToo`.
- El subtítulo de la hoja: "132 irán · sábado 19 de diciembre".
- Todos los `'Asisto'` que comparan el texto del botón pasan a `'Voy'`: en este archivo, en `attendees-view.test.ts` (`label: 'Voy'`) y el `detail` del aviso de cancelación ('…habías puesto "Voy".'). Los que dicen "botón Asisto" en el nombre del caso se pueden dejar o actualizar.

**`components/__tests__/encuentro-cta-source.test.ts`**: los que leen `ENCUENTROS_COPY.attend` siguen valiendo (la clave no cambia de nombre); revisar los que nombren `attendToo` o `attendLabel`.

**API** (`el-templo-api/test/`): `unit/aura-movement-labels.test.ts` y `aura/member-aura-movements.test.ts` esperan 'Pusiste "Voy": …'.

**Admin**: `src/utils/__tests__/encuentro-wizard.test.ts`, solo los casos que comparan los textos de la tabla del archivo 9.

## Cómo comprobarlo

0. `grep -rn 'Yo también\|"Asisto"' el-templo-app/src el-templo-admin/src el-templo-api/src`: no tiene que quedar ningún texto que vea una persona (sí pueden quedar comentarios sobre el modo y nombres internos).

1. `vue-tsc` y lint de la app en local (CI no revisa tipos de la app).
2. En staging, en un teléfono de 360 de ancho: **entre la barra y la línea de Ágora no se ve ninguna franja clara ni una raya**, quieto y al desplazar. Lo mismo a 412.
3. Con dos encuentros publicados y uno nuevo de título largo: la portada entra sin desplazar (en el sketch sobran 32 px a 360; la tarjeta real puede medir unos px distinto). El pie del encuentro en un renglón: caras, "23 irán" y "Voy".
4. Los cinco estados del sketch: con puesto, un solo encuentro (sin enlace), sin encuentros ("Ninguno por ahora" y "Ya pasaron", arriba del Olimpo), sin Aura, y quien no participa.
5. Un encuentro con cupo y uno con la cantidad oculta: el pie no se rompe.
6. Lector de pantalla: "Ágora, la plaza de El Templo, encabezado 1; Encuentros, encabezado 2; Ver los 2 encuentros, botón; …; Olimpo, encabezado 2". El encuentro nuevo se anuncia con "Novedad".
7. Mi Templo: la tarjeta del próximo encuentro conserva su rótulo "PRÓXIMO ENCUENTRO" y su flecha, y ahora dice "irán" y "Voy" (y si marca novedad, solo el punto).
8. El Olimpo y la lista de encuentros (`/agora/olimpo`, `/agora/encuentros`): la barra de arriba sigue con su sombra.

## Lo que no entra

- El cartel de quien no participa sigue diciendo "El Olimpo de El Templo" debajo de OLIMPO. Ese texto (`OLIMPO_GATE_COPY`) lo comparte el detalle. Si Franco lo quiere cambiar, es un texto aparte.
- La frase larga de qué es Ágora (README, 1a). Si se quiere, va solo en la primera visita, con la marca `agora-portada` que ya existe.
- "Quiénes van", "Mostrar cuántos van" y el aviso del celular "Mirá quiénes van": se quedan como están.
- "Encuentros que ya pasaron" en el detalle es el único título de página que no va en tinta: se puede alinear en otro momento.

## Documentos del proyecto

Al implementar, anotar en las decisiones de la fase 221 lo que cambia respecto del sketch 048: el orden (Encuentros primero), el rótulo "OLIMPO" fuera de la tarjeta, la tarjeta del encuentro de la portada sin fila de rótulo, la línea de Ágora a la vista (Oráculo decidió no tener título, D-22) y los textos "irán" y "Voy" (una sola palabra para el botón, sin "Asisto" ni "Yo también").
