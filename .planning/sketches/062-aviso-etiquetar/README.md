---
sketch: 062
name: aviso-etiquetar
question: "¿Cómo es el aviso de etiquetar a El Templo (@eltemplomdp / @eltemplobcn según la sede del alumno) que aparece al tocar «Compartir» en las piezas nuevas: A · La mención, B · La placa o C · El sello?"
winner: null
tags: [app, compartir, instagram, etiquetar, aura, olimpo]
---

# Sketch 062: Aviso de etiquetar a El Templo

## Pedido (Franco, 2026-12-15)

Para la próxima build de tiendas: un aviso de «Etiquetá a El Templo» (@eltemplomdp o @eltemplobcn, según dónde sea el alumno) al compartir cualquiera de las imágenes nuevas. Y el Aura por compartir tiene que sumar en el Olimpo.

## How to View

Abrir `index.html`. Arriba se elige la sede (Mar del Plata / Barcelona) y el momento (la pantalla de compartir de hoy / al tocar «Compartir»). Capturas en `capturas/`.

## Variants

- **A · La mención**: el lenguaje de Instagram. Una tarjeta blanca muestra la etiqueta puesta sobre tu propia pieza y la @ de la barra de stickers marcada.
- **B · La placa**: el lenguaje de la app. Una hoja crema con el relieve de las anillas y la cuenta tallada en terracota. Trae «Copiado, pegalo en tu historia» y «No volver a mostrar».
- **C · El sello**: ceremonia. La cuenta como una moneda de oro, como las de Mis hazañas, a pantalla completa.

## Igual en las tres

- El aviso se abre con el toque en «Compartir». El menú del teléfono se abre con el toque en el botón del aviso: así sigue siendo un gesto del alumno y el teléfono no lo bloquea (`share-flow.ts`).
- El botón copia la cuenta (`copyWithFallback`, sin dependencias nuevas), para pegarla en Instagram.
- Cerrar el aviso no comparte ni suma Aura.
- La línea chica de hoy (`tagHint`, `data-testid="share-tag-hint"`) se va: el aviso la reemplaza.

## Datos (exploración 2026-12-15, origin/master `83b0e1670`)

- La cuenta ya existe por sede: `branches.instagram_handle` (mig 0384), editable en admin › Comunicaciones, y llega a la app como `ShareContext.instagramHandle`. Hoy está VACÍA en todas las sedes, por eso la línea chica no se ve en prod.
- `/mi-2026` comparte sin pasar por `SharePage` (`Mi2026Page.vue` → `useYear2026.ts` → `runShare`): necesita el mismo aviso.
- Olimpo: el +2 de compartir es `manual_adjustment` con `referenceType = 'share_piece'` y queda fuera de `weekFilter()` (`aura/olimpo-tables.ts`) por la lista cerrada. Test que lo fija: `test/share/achievement-events.test.ts` caso (14).

Textos propuestos por Claude, sin revisar por Franco.
