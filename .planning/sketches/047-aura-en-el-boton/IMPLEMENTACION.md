# Sketch 047 → instrucciones para construir el botón de anotarse

Para el agente que corrige el milestone Comunidad 2 (hallazgo H5 del UAT, `.planning/UAT-COMUNIDAD-2-HALLAZGOS.md`). Este archivo reemplaza al "Mini spec" del README, que describe una variante anterior.

**Referencia visual y de tiempos:** `index.html` de esta carpeta, columna **A · La ficha que te llevás** (pestañas "Navegar los estados" y "Tira de cuadros"). Las columnas A′, B y C y la opción "En diagonal (la carga)" quedaron descartadas: no se construyen.

## 1. Qué se construye

El botón de anotarse a un encuentro lleva el Aura como una **ficha** de marfil con filete dorado (el mismo material que el contador de Aura de Mi Templo), puesta dentro del botón, a la derecha de la palabra.

| Momento | Qué se ve |
| --- | --- |
| Reposo | Botón terracota de siempre + ficha "+5 ✦" |
| Invitación | La ficha da un saltito, la chispa titila y un reflejo la cruza. 1, 2 o 3 veces según el Aura, y se queda quieta |
| Al apretar | El botón baja (0,97) y la ficha se despega 3 px |
| Al soltar | **Sin esperar al servidor**: la ficha sale por arriba, baja una cortina salvia con "Sumaste" y entra la marca "✦5" |
| Cuando el servidor confirma | El contador de Aura de Mi Templo late y cuenta (animación que ya existe) |
| Si el servidor falla | La cortina sube, la ficha vuelve y sale el aviso de error de siempre |
| Confirmado | Pastilla salvia "Sumaste ✦5", del mismo ancho que el botón |
| Baja | La marca "✦5" cae, la cortina sube y la ficha vuelve |

Decisiones de Franco (2026-12-02), todas cerradas:

1. Dirección A con ficha. Sin estado de espera: no se usa `:loading` en este botón.
2. La ficha no lleva aro oscuro alrededor: solo el filete dorado fino y una sombra suave.
3. Palabra en la **tarjeta** (Mi Templo y Ágora): **"Yo también"** cuando la tarjeta muestra que hay anotados; si no, "Asisto".
4. Palabra en la **página del encuentro** (barra de abajo): **"Asisto"**.
5. Confirmado: **"Sumaste"** + "✦N" con el Aura ganada. Sin Aura: **"Te sumaste"**.

## 2. Qué NO se toca

- "Lista de espera" (cupo lleno), "Reservar", "Reservado" y "En espera": quedan como están hoy, con su `q-btn` y su `:loading`.
- El servidor. `CELEBRATION_EXCLUDED_SOURCES` sigue excluyendo `"encuentro"` (`el-templo-api/src/modules/aura/celebration-service.ts`): anotarse no abre la tarjeta de festejo.
- La prueba de palabras entre grupos de alumnos (está planteada en el README, no está pedida).
- La vibración: `@capacitor/haptics` no está en el proyecto nativo. No instalar nada.
- El mixin `pd-cta` y su destello: se siguen usando en el resto de la app.
- Versión de la app: sin bump.

## 3. Archivos

Todo en `el-templo-app/src/`, salvo la vista previa del admin.

### 3.1 Nuevo: `components/EncuentroCta.vue` (presentacional)

Un solo elemento que es el botón en reposo y la pastilla al confirmar (por eso no cambia de ancho). Lo usan la tarjeta y la barra de la página para los estados `asisto` y `vas`.

Props:

- `label: string` (la palabra que se ve).
- `ariaLabel: string`.
- `aura: number | null` (Aura que suma al anotarse; `null` o 0 = botón sin ficha).
- `earned: number` (Aura ya ganada, para la marca "✦N" de confirmado).
- `going: boolean` (el estado ya es `vas`).
- `busy: boolean` (hay un pedido en curso).
- `wide?: boolean` (barra de la página: ancho completo, 48 px de alto).
- `invite?: boolean` (permite la invitación; la barra de la página no la usa).

Emite `attend`.

Un `<button type="button">` nativo, no `q-btn` (el `q-btn` trae su propia estructura interna y su onda al tocar). `@click.stop`. Foco visible: `outline: 2px solid $pd-terra-ink; outline-offset: 3px`. Cuando `going` es verdadero el elemento sigue en pantalla pero no se puede tocar (`disabled` o `aria-disabled` + sin evento).

Estructura (son las clases del sketch; conviene pasarlas a BEM, `enc-cta__…`):

```
button.cta
  span.sq                    ← lo que se achica al apretar y rebota al confirmar
    span.shadow              ← sombra del botón, en un elemento aparte para poder apagarla con opacity
    span.ring                ← anillo dorado del impacto
    span.body                ← recorta (overflow hidden, radio 10)
      span.mat--terra        ← fondo terracota
      span.face--rest        ← palabra + copia invisible de la ficha (reserva el lugar)
      span.curtain           ← cortina salvia con "✓ Sumaste" y la marca "✦N"
    span.tokpos              ← la ficha visible, FUERA de .body para que pueda salir por arriba
      span.tokw
        i.tok__sh            ← sombra de la ficha levantada (se anima con opacity)
        span.tok             ← "+N ✦" y adentro i.tok__sheen (reflejo)
```

Todas las capas decorativas con `aria-hidden="true"`. El nombre accesible sale de `ariaLabel`.

Sin Aura (`aura` nulo o 0): la misma estructura sin `ring`, `tokpos` ni copia de la ficha; la palabra centrada.

### 3.2 `utils/encuentro-view.ts` (funciones puras nuevas, con tests)

```ts
/** La palabra del botón de anotarse. "Yo también" solo en la tarjeta y solo si la tarjeta muestra anotados. */
export function attendLabel(e: MemberEncuentro, where: 'card' | 'page'): string

/** Cuántas veces invita la ficha antes de quedarse quieta. */
export function inviteTimes(aura: number): 0 | 1 | 2 | 3

export type CtaPhase = 'rest' | 'reward' | 'going' | 'leave'
export type CtaEvent = 'tap' | 'going-on' | 'going-off' | 'request-ended' | 'anim-end'
/** Máquina de fases del botón. `going` = el estado del encuentro ya es "vas". */
export function nextCtaPhase(phase: CtaPhase, event: CtaEvent, going: boolean): CtaPhase
```

- `attendLabel`: en `'card'`, "Yo también" si `goingCounter(e)` tiene texto (`main` o `suffix`); en cualquier otro caso `ENCUENTROS_COPY.attend`. Así nunca dice "Yo también" con el pie vacío.
- `inviteTimes`: 0 o inválido → 0; 1 → 1; 2 y 3 → 2; 4 o más → 3.
- `nextCtaPhase`:

  | Fase | Evento | Resultado |
  | --- | --- | --- |
  | `rest` | `tap` | `reward` |
  | `rest` | `going-on` (sin toque: llegó de otro lado) | `going`, sin animación |
  | `reward` | `anim-end` con `going` verdadero | `going` |
  | `reward` | `anim-end` con `going` falso | `reward` (sigue esperando al servidor, ya quieto) |
  | `reward` | `going-on` | `reward` si la animación no terminó; `going` si ya terminó |
  | `reward` | `request-ended` con `going` falso | `leave` (falló) |
  | `going` | `going-off` | `leave` (baja) |
  | `leave` | `anim-end` | `rest` |
  | cualquier otra combinación | | la misma fase |

  Fase inicial: `going ? 'going' : 'rest'`. **Nunca se festeja al abrir la pantalla.** "Si la animación ya terminó" se puede resolver con una marca en el componente; lo importante es que la función sea pura y tenga su tabla de tests.

`asistoAuraBackdrop` no cambia de regla (es el número de la ficha). Se puede renombrar a `ctaAura` en el mismo cambio.

### 3.3 `constants/encuentros-copy.ts`

- Agregar `attendToo: 'Yo también'`, `joinedWithAura: 'Sumaste'`, `joined: 'Te sumaste'`.
- `attendWithAura(amount)` pasa a recibir la palabra: `attendWithAura(label, amount)`. Con "Yo también" el nombre accesible es **"Yo también voy. Sumás 5 de Aura"**; con "Asisto", "Asisto. Sumás 5 de Aura".
- `going: 'Vas'` solo se usa en las dos pastillas que se reemplazan (tarjeta y barra): se puede borrar. `chipGoing: 'Vas'` (chips de otras fechas) **queda**.
- `attendSuccess` (el aviso "Vas a… Sumaste N de Aura.") queda como está. Es lo que lee un lector de pantalla y no hay decisión de cambiarlo.

### 3.4 `modules/progression/components/EncuentroCard.vue`

- Sacar el Aura de fondo de la 220.1: el bloque `enc-card__aura` de la plantilla, la clase `enc-card__foot--aura` y sus estilos (`&__foot--aura`, `&__aura`, `&__aura-num`, `&__aura-spark` y sus cortes por ancho).
- Reemplazar el `q-btn` de `asisto` y la pastilla de `vas` por un solo `<EncuentroCta v-if="state === 'asisto' || state === 'vas'" …>`. Los otros cuatro estados quedan igual.
- `label = attendLabel(encuentro, 'card')`, `aura = asistoAuraBackdrop(encuentro)`, `earned = encuentro.viewer.auraEarned`, `going = state === 'vas'`, `invite = true`.
- Pie: `flex-wrap: wrap` y el contador con `min-width: 4.6em`, para que en teléfonos de 360 px el botón baje a un renglón propio, alineado a la derecha (`margin-left: auto`), en vez de apretar el contador.
- `cardFaceCount` no cambia.
- Corregir el comentario del prop `busy` (ya no hay `:loading` en este botón).

### 3.5 `components/EncuentroActionBar.vue`

- Estado `asisto`: `<EncuentroCta wide :label="ENCUENTROS_COPY.attend" …>` y debajo la nota "Sumás ✦ N de Aura al anotarte", como hoy.
- Estado `vas`: el mismo `<EncuentroCta wide going …>` y debajo, centrado, el enlace "Darme de baja" (hoy la pastilla y el enlace van en una fila; pasa a ser pastilla ancha arriba y enlace abajo, como en el sketch).
- Para que el botón y la pastilla sean el mismo elemento entre `asisto` y `vas`, las dos ramas tienen que compartir el componente (un solo `v-if="state === 'asisto' || state === 'vas'"`), no dos ramas que lo desmontan y lo vuelven a montar.

### 3.6 El contador de Aura de Mi Templo

Hoy anotarse no mueve el contador (solo sale el aviso). Hace falta un cable chico:

- `composables/useAuraCelebration.ts`: método nuevo `bump(from: number, amount: number)`. Reusa `startCount` (latido, "+N" que sube y conteo), **sin** abrir la tarjeta de festejo. Arranca con `CELEBRATION_COUNT_DELAY_MS` de retraso. No hace nada si hay una tarjeta en pantalla o `canShow()` es falso. Con movimiento reducido llama a `onTotal(from + amount)` de una.
- `components/MiTemploHeader.vue`: `defineExpose({ bumpAura })`.
- `modules/progression/pages/MiTemplo.vue`, en `onAttendEncuentro`: si `attend` devuelve `'ok'` y `encuentrosStore.next?.viewer.auraEarned > 0`, llamar `bumpAura(esa cantidad)`.
- Baja: no lleva animación. Verificar que al volver a Mi Templo el total quede bien; si el perfil no se vuelve a pedir, restar con `userStore.setAuraEarned`.
- Ágora y la página del encuentro no tienen contador a la vista: ahí la recompensa termina en el botón.

### 3.7 `el-templo-admin/src/components/comunidad/EncuentroCardPreview.vue`

Es la copia de la tarjeta que ve el admin. Dejarla igual al reposo nuevo: sin Aura de fondo, botón con ficha, sin animaciones.

## 4. Comportamiento, en detalle

- **Toque**: `nextCtaPhase(phase, 'tap', going)` y `emit('attend')` en el mismo momento. Mientras la fase no sea `rest`, o `busy` sea verdadero, los toques se ignoran.
- **Presión**: con CSS (`:active`), no con JavaScript.
- **Confirmación**: `going` pasa a verdadero cuando el store refresca el encuentro. El botón ya está mostrando "Sumaste": no hay salto.
- **Falla**: `busy` vuelve a falso y `going` sigue falso → fase `leave` (unos 560 ms) → `rest`. El aviso de error lo sigue mostrando `useEncuentroActions`, sin cambios.
- **Cupo que se llena justo** (`ENCUENTRO_LLENO`): el store recarga y el estado pasa a `lleno`; el componente se reemplaza por el botón "Lista de espera" de hoy. No hace falta animar ese caso.
- **Doble toque**: `useEncuentroActions.attend` ya ignora un segundo pedido; el componente además no emite si no está en `rest`.
- **Invitación**: arranca con un `IntersectionObserver` cuando el botón entra en pantalla (en un componente sí se puede usar `onBeforeUnmount` para desconectarlo). Una sola vez por encuentro y por sesión: un `Set` de ids a nivel de módulo. La cantidad de repeticiones va en la variable CSS `--inv` (`inviteTimes(aura)`); con 0 no se pone la clase.
- **Movimiento reducido**: todas las animaciones van dentro de `@media (prefers-reduced-motion: no-preference)`, como en el resto de la app. Sin movimiento quedan las poses: al tocar, el botón pasa directo a "Sumaste ✦N".

## 5. Estilo: valores exactos

Usar los tokens de `src/css/_premium-card.scss`; entre paréntesis, el valor.

| Pieza | Valor |
| --- | --- |
| Botón | `min-width: 96px`, alto mínimo 44 px (48 en `wide`), radio 10, Geologica 600 15 px, `letter-spacing: .3px`, blanco |
| Fondo | degradé de `pd-cta`: `135deg, $pd-btn-a (#a35f3c), $pd-btn-b (#7e4529)` + `inset 0 1px 0 rgba(255,255,255,.18)`. **Sin** el destello `::after` de `pd-cta` |
| Sombra del botón | `0 4px 14px rgba(126,69,41,.45)`, en `.shadow` |
| Relleno de la cara | `0 5px 0 18px`, separación de 12 px entre palabra y ficha (`wide`: 7 px a la derecha; la palabra centrada en el espacio que queda) |
| Ficha | alto mínimo 34 px, `padding: 0 10px`, radio 8, fondo `linear-gradient(180deg, $pd-aura-ivory-a (#fffdf8), $pd-gold-tint (#f6efdc))`, `box-shadow: inset 0 0 0 1.5px #d9bf74, 0 1px 2px rgba(58,26,8,.4)` |
| Número de la ficha | Montserrat 800 19 px, `$pd-aura-deep` (#6a5217). Chispa "✦" al 72 % del tamaño, `$pd-aura-spark` (#c9a227) |
| Posición de la ficha | absoluta, centrada en vertical, a 5 px del borde derecho (7 en `wide`) |
| Sombra de la ficha levantada | `0 4px 7px rgba(38,16,4,.55)`, opacidad 0 en reposo |
| Reflejo | `linear-gradient(100deg, transparent calc(50% - 9px), rgba(212,180,106,.5) 50%, transparent calc(50% + 9px))` |
| Anillo | `border: 2px solid $pd-gold (#d4b46a)`, `box-shadow: 0 0 10px rgba(212,180,106,.7)`, radio 10, opacidad 0 |
| Cortina | fondo `$pd-sage-tint` (#e9f0e6), texto `$pd-sage` (#3f6a47), 14 px, ícono `check_circle` de 18 px, relleno `0 14px`, separación 8 px |
| Marca ganada "✦N" | Montserrat 800 13 px, `$pd-gold-ink` (#7d6520) |

El alto de la ficha y del botón van con `min-height`, no con alto fijo, para que crezcan si el teléfono agranda la letra.

Intensidad según el Aura, con una variable `--n` (el Aura, mínimo 1):

- Rebote del impacto: `scale(calc(1.012 + .008 * var(--n)))` → 1,02 con Aura 1 y 1,05 con Aura 5.
- Opacidad inicial del anillo: `calc(.2 + .15 * var(--n))` → 0,35 con Aura 1 y 0,95 con Aura 5.

Animaciones. Solo `transform` y `opacity`. En el sketch los retrasos están escritos como `calc(Xms - var(--t))` y hay un `animation-play-state: var(--ps)`: eso es solo para poder congelar los cuadros de la tira. **En la app el retraso es X a secas.**

| Cuándo | Elemento | Animación | Duración | Retraso | Curva |
| --- | --- | --- | --- | --- | --- |
| Invitación | ficha (`tokw`) | reposo → `translateY(-3px) scale(1.06)` al 3 % → reposo al 7 % de un ciclo de 5 s | 5 s × `--inv` | 1200 ms | sube `cubic-bezier(.2,.8,.2,1)`, baja `cubic-bezier(.5,0,.8,.4)` |
| Invitación | sombra de la ficha | opacidad 0 → 1 al 3 % → 0 al 7 % | igual | igual | lineal |
| Invitación | chispa | `scale(1.5) rotate(45deg)` al 4 % → `scale(1) rotate(90deg)` al 10 % | igual | igual | `cubic-bezier(.3,1.6,.5,1)` y `ease-out` |
| Invitación | reflejo | `translateX(-110%)` → `translateX(110%)` al 14 % | igual | igual | `ease-in-out` |
| Presión | `sq` | → `scale(.97)` | 100 ms | 0 | `ease-out` |
| Presión | ficha | → `translateY(-3px) scale(1.06)`; su sombra a opacidad 1 | 100 ms | 0 | `ease-out` |
| Recompensa | `sq` | `scale(1)` → rebote al 35 % → `scale(1)` | 400 ms | 0 | `cubic-bezier(.2,1.3,.4,1)` |
| Recompensa | anillo | opacidad inicial → 0, `scale(1)` → `scale(1.08, 1.3)` (`wide`: `scale(1.035, 1.3)`) | 520 ms | 0 | `ease-out` |
| Recompensa | ficha | `translateY(-3px) scale(1.06)` → `translateY(-38px) scale(1.14)`; opacidad 1 hasta el 55 %, 0 al final | 340 ms | 40 ms | `cubic-bezier(.3,0,.6,1)` |
| Recompensa | cortina | `translateY(-101%)` → 0 | 260 ms | 200 ms | `cubic-bezier(.2,.8,.2,1)` |
| Recompensa | sombra del botón | opacidad 1 → 0 | 220 ms | 200 ms | lineal |
| Recompensa | marca "✦N" | `translateY(130%)` → 0 (dentro de un recorte) | 240 ms | 560 ms | `cubic-bezier(.2,.8,.2,1)` |
| Recompensa | chispa de la marca | `scale(1.5) rotate(45deg)` al 40 % → `scale(1) rotate(90deg)` | 450 ms | 780 ms | `cubic-bezier(.3,1.6,.5,1)` |
| Baja o falla | marca "✦N" | → `translateY(130%)` | 240 ms | 0 | `cubic-bezier(.5,0,.8,.4)` |
| Baja o falla | cortina | → `translateY(-101%)` | 220 ms | 240 ms | `cubic-bezier(.5,0,.8,.4)` |
| Baja o falla | sombra del botón | opacidad 0 → 1 | 220 ms | 240 ms | lineal |
| Baja o falla | ficha | `translateY(-14px)`, opacidad 0 → reposo | 240 ms | 300 ms | `cubic-bezier(.2,.8,.2,1)` |

El botón queda en "Sumaste ✦N" a los 800 ms; la última chispa termina a los 1.230 ms (después de eso, `anim-end`). La baja dura unos 560 ms.

Poses quietas (lo que queda cuando no hay animación corriendo, y con movimiento reducido):

- `going` y `reward`: cortina abajo, marca a la vista, ficha con opacidad 0, sombra del botón con opacidad 0.
- Solo en `going`: el fondo terracota y la cara de reposo con opacidad 0 (si no, asoman en las esquinas redondeadas).

El CSS de referencia está en `index.html`: bloque "Comunes a los tres", bloque "A (ficha) · LA FICHA QUE TE LLEVÁS", `.curtain`, `.face--vas` y `.earn`.

## 6. Tests

En `el-templo-app/src/utils/__tests__/encuentro-view.test.ts`:

- `describe('attendLabel')`: tarjeta con anotados → "Yo también"; tarjeta sin anotados → "Asisto"; tarjeta con el contador vacío → "Asisto"; página con anotados → "Asisto".
- `describe('inviteTimes')`: 0, 1, 2, 3, 4, 5, 8, negativo y `NaN`.
- `describe('nextCtaPhase')`: una fila por cada renglón de la tabla de 3.2, más "abrir ya anotado no festeja" y "un segundo toque en `reward` no cambia nada".
- `attendWithAura`: actualizar a la firma nueva (dos casos: "Asisto. Sumás 3 de Aura" y "Yo también voy. Sumás 3 de Aura").
- `asistoAuraBackdrop`: sus filas siguen valiendo.
- La prueba de textos D-15 tiene que seguir pasando con las claves nuevas.

`modules/progression/components/__tests__/encuentro-card-source.test.ts` lee el `.vue` como texto y hoy afirma que existe el Aura de fondo y que no hay animaciones: rehacerlo. Lo que tiene que afirmar ahora: no queda `enc-card__aura` ni `enc-card__foot--aura`; la tarjeta usa `EncuentroCta` para `asisto` y `vas`; la palabra sale de `attendLabel` y el número de `asistoAuraBackdrop`; no hay `:loading` en ese botón. Un test parecido para `EncuentroCta.vue`: las animaciones están dentro de `prefers-reduced-motion: no-preference` y solo aparecen `transform` y `opacity` en los `@keyframes`.

Revisar también `modules/agora/components/__tests__/agora-encuentros-source.test.ts` por si afirma algo del botón.

## 7. Cómo se da por terminado

- `vue-tsc` del app y del admin sin errores, y lint.
- A 360, 390 y 412 px: el botón mide 44 px de alto o más, no se sale del pie y la palabra no se corta. Medidas esperadas con "Yo también": 177 px de ancho; a 390 y 412 px entra al lado del contador; a 360 px baja a un renglón propio.
- Con Aura 0, cupo lleno y reservable no aparece nada dorado.
- Con "reducir movimiento" prendido no se mueve nada y el resultado es el mismo.
- Abrir la pantalla ya anotado no dispara ninguna animación.

Queda para Franco, sobre lo ya construido: medir el rendimiento con el procesador frenado (procedimiento en el README) y mirarlo en un iPhone.
