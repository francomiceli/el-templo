---
phase: 226
plan: 17b
status: complete
---

# 226-17b: revisión de las capturas contra el sketch 059 (hecha por el orquestador)

Las capturas se miraron una por una contra `.planning/sketches/059-mis-hazanas/capturas/` (dirección A, Monedas).

## Resultado por superficie

| Superficie | Capturas | Veredicto |
|---|---|---|
| Barra | `barra-320/360/390/430` | Sin pisar la ficha de Aura en ningún alumno (arreglo 16b). 390 = sketch; 360 achica; 320 pasa a 2×2. |
| Mis hazañas | `hazanas-*` | Igual al sketch en estructura y textos (nombres de Franco). El podio lista cada podio con su botón (decisión del planificador, va al UAT). |
| Aviso | `aviso-*` | Igual al sketch. La captura original cortaba los botones (marco de 844 px debajo de la barra de la demo): se recapturó a 1000 px de alto y «Compartir» + «Ahora no» están. |
| Pieza | `pieza-*` | Igual al sketch: moneda con halo, contramarca, número grande sin dígitos fundidos (-.03em se lee bien), franja del código intacta. |

## Ajustes (commit `fix(226-17b)`)

1. La contramarca decía «2años» / «6meses» (unidad pegada): margen de la unidad de 0,12em a 0,25em. Recapturado a 360 px: se lee «2 años» y sigue sin pisar.
2. Una semana dentro del mismo mes decía «del 16 de noviembre al 22 de noviembre»: ahora «del 16 al 22 de noviembre» (test nuevo; la semana que cruza mes o año no cambia).

Verificación: vitest `src/modules/share` 45 archivos / 1307 tests en verde; `check.sh app` nuevos 0; eslint limpio.

## Preguntas de gusto para el UAT (no son errores)

- El +2 del aviso es la ficha animada de Aura («✦ +2»), no la etiqueta «+2 ✦ AURA» del sketch.
- La pieza de podio en cobre para el 1.º y bronce para 2.º/3.º.
- El pie de la pieza de podio va en un solo color.
- La lista de podios en «La Olímpica» con botón por podio (hasta 10) puede hacer larga la tarjeta.
