---
phase: 231-comunidad-en-el-admin-grupos-personas-y-embudos
verified: 2026-12-22T23:30:00Z
status: human_needed
score: 7/7 criterios del ROADMAP verificados en código y pruebas (17/17 REQ; REQ-15, REQ-16 y REQ-17 con parte manual pendiente)
overrides_applied: 0
human_verification:
  - test: "Subir a staging (con el OK de Franco) y mirar la suite completa de CI (231-HUMAN-UAT.md, 1)"
    expected: "Verde: tipos, integración, aislamiento (manifiesto 672, casos 69) y build"
    why_human: "El push necesita autorización y la suite corre en CI"
  - test: "Comparación contra producción con compare.ts, después del deploy (231-HUMAN-UAT.md, 2; REQ-16)"
    expected: "Cero diferencias en Argentina completa, cada sede y España; salida guardada en la carpeta de la fase"
    why_human: "Necesita producción y la descarga de Franco; sin esto la fase no se cierra"
  - test: "Revisar Analíticas → Comunidad en computadora y teléfono contra la maqueta (231-HUMAN-UAT.md, 3; REQ-15 y REQ-17)"
    expected: "Orden y textos de la maqueta, sin gráficos ni bloques viejos; cada lista tiene tantos nombres como el número tocado; buscar sin tilde encuentra con tilde; la ficha abre"
    why_human: "Revisión visual; el admin no tiene pruebas de componentes"
  - test: "Usuario admin_sede (231-HUMAN-UAT.md, 4)"
    expected: "Solo su sede, sin el corte por sede"
    why_human: "Necesita un usuario real"
  - test: "Primer día con filas de community_usage_days (231-HUMAN-UAT.md, 5)"
    expected: "2026-12-22, igual a USAGE_MEASUREMENT_SINCE"
    why_human: "Consulta a producción"
  - test: "Jujuy con la quincena del 21/12 al 3/1 (231-HUMAN-UAT.md, 6; P-10)"
    expected: "Si no se sostiene con 8 puntos, se le cuenta a Franco"
    why_human: "Espera datos futuros y una decisión"
---

# Fase 231: Comunidad en el admin. Informe de verificación

**Objetivo:** Analíticas → Comunidad responde las cinco preguntas con los datos que ya existen, con la lista de personas detrás de cada número.
**HEAD verificado:** `9ba9a64f7` en `feat/comunidad-analiticas` (11 planes, sin subir).
**Estado:** human_needed. Sin huecos en el código ni en las pruebas. Verificación inicial.

Se leyó el código y las pruebas; no se corrió vitest, ni tsc, ni lint, ni build, ni se tocó ninguna base. Se toman como dato del usuario: 399 de integración pasan y 1 se saltea, 189 unitarias pasan, tsc 0, lint:tenant 0 y build del admin bien.

## Criterios del ROADMAP

| #   | Criterio                                                           | Estado                                               |
| --- | ------------------------------------------------------------------ | ---------------------------------------------------- |
| 1   | Un solo grupo por alumno y cuántos cambiaron                       | VERIFICADO                                           |
| 2   | Cada número abre su lista, nombre y sede por calle, filas = número | VERIFICADO                                           |
| 3   | "Sin medir" con razón, nunca cero; cada porcentaje con su base     | VERIFICADO                                           |
| 4   | Comparación por franja y "no se sostiene"                          | VERIFICADO                                           |
| 5   | Sin gráficos y sin bloques viejos                                  | VERIFICADO en código; falta mirarlo en pantalla      |
| 6   | Cada número coincide con una consulta independiente                | VERIFICADO sobre la base de tests; falta producción  |
| 7   | Pantalla fiel a la maqueta; listas con buscador                    | VERIFICADO contra el código; falta mirarla con datos |

## Requisitos

Pruebas en `el-templo-api/test/analytics/` salvo que se indique. Las afirmaciones se leyeron: comparan contra la siembra o contra reglas escritas aparte, no contra el servicio.

| Req    | Estado                 | Evidencia                                                                                                                                                                                                                               |
| ------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REQ-01 | SATISFECHO             | `groupOf` (`community-definitions.ts:120`) decide en orden y deja uno solo; `community-groups.test.ts:342` suma por grupo y total, con staff y borrados afuera (`:382`); bordes en `community-people.test.ts:487-591`                   |
| REQ-02 | SATISFECHO             | `community-groups.test.ts:420` por fila, columna y `cambiaron`; `:484` sede actual                                                                                                                                                      |
| REQ-03 | SATISFECHO             | `community-groups.test.ts:519` recorre las 20 `listKey`: `total` y filas iguales al número, nombre completo y sede por `branches.name`; también en `community-near.test.ts:354` y `community-comparisons.test.ts:709`                   |
| REQ-04 | SATISFECHO             | `community-near.test.ts:287` (3 entran, 2 no, los tres casos del cartel) y `:302` (el "no" nunca entra)                                                                                                                                 |
| REQ-05 | SATISFECHO             | `community-near.test.ts:314`, `:320` (compañero o profe hasta el último día), `:327` (el día siguiente o anulado no saca), `:339`                                                                                                       |
| REQ-06 | SATISFECHO             | `community-comeback.test.ts:319-403` (solo quienes asistieron las dos semanas, "x de y", dejaron, sede)                                                                                                                                 |
| REQ-07 | SATISFECHO             | `community-comeback.test.ts:431`, `community-class-funnels.test.ts:778`, `community-share-funnel.test.ts:267`, `community-encuentros-funnel.test.ts:390,415`; tabla única `community-unmeasured.ts`                                     |
| REQ-08 | SATISFECHO             | `community-class-funnels.test.ts:733,870,944`; compartir `community-share-funnel.test.ts:192`; encuentros `:134`                                                                                                                        |
| REQ-09 | SATISFECHO             | `community-class-funnels.test.ts:746` (QR, a mano y Wellhub suman todas) y `:766`                                                                                                                                                       |
| REQ-10 | SATISFECHO             | `compareAdjusted` (`community-definitions.ts:533`); `community-comparisons.test.ts:446`; `test/unit/community-comparison.test.ts` (franja vacía de un lado, `excluded`)                                                                 |
| REQ-11 | SATISFECHO             | `markOf` (`:622`) con 10, 8 y 30 como constantes (`:467,475,481`); `test/unit/community-comparison.test.ts:40-175` con 7,9 / 8 / 9,9 / 10, 9,96, 29 / 30 por cada tamaño; `community-cuts.ts:196` usa el 8, `community-traits.ts` el 10 |
| REQ-12 | SATISFECHO             | `community-groups.test.ts:846` (23:30 / 00:30 y día más atrasado); `community-people.test.ts:637-669` (Madrid contra Buenos Aires); `community-share-funnel.test.ts:297`. Sin hora fija de Buenos Aires en el servicio                  |
| REQ-13 | SATISFECHO             | `ratio()` (`:501`) y `assertPctHasBase` (`_community-fixtures.ts:873`), usado en cada bloque y en la respuesta completa (`community-encuentros-funnel.test.ts:667`)                                                                     |
| REQ-14 | SATISFECHO             | `community-access.test.ts:264` (matriz de roles, 401/403/200/400), `:333,434,495,547,587` (sede, país, gimnasio 2, respuesta entera de `admin_sede`); ISO-03 en `test/tenancy/iso-03-analytics.test.ts`; manifiesto 672 y casos 69      |
| REQ-15 | SATISFECHO (código)    | Sin `chart`, `svg` ni `canvas` en `ComunidadTab.vue` ni en `comunidad/`; los bloques viejos, `community-service.ts` y su test borrados; ninguna referencia viva. Pantalla pendiente                                                     |
| REQ-16 | PARTE MANUAL PENDIENTE | Diez SQL independientes + `compare.ts`; `community-verification.test.ts:191-300,328,510` da cero diferencias en Argentina, sede, España, sede vacía, y con mutaciones que sí fallan; `PENDING_BLOCKS` vacía. Falta producción           |
| REQ-17 | SATISFECHO (código)    | `ComunidadPersonasPanel.vue:142-144` busca con `normalizeText` (sin tildes ni mayúsculas) sobre la lista completa, sin paginar; `:93` enlaza a `/alumnos/:userId` (ruta existe). Pantalla pendiente                                     |

## Cumplimiento de los `must_haves`

- Los 11 planes: artefactos presentes, con contenido y conectados. Rutas `numbers` y `people` con `requireAdminAnalytics`, `requireBranchAccess`, `enforceBranchScope` y `requireCountryUnlessBranch` (`routes.ts`); el país sale de `request.scope`.
- Servicio con `tenantWhere` en las lecturas del cargador (22), de compartir (5) y de encuentros (9); los embudos y la vuelta trabajan sobre ese conjunto.
- Los nombres solo viajan en `/community/people` (`community-access.test.ts:495`).
- Q-02 y Q-03: `weeklyGiftUsage`, `weeks`, `giversPct` y su bloque salen; el resto de `RegalosTab.vue`, `giftsByCoach` y `listAdminGifts` quedan. El manifiesto pasó de 671 a 672 con comentario fechado.
- Sin marcadores de deuda, `any`, `console.*` ni `.only` en los 77 archivos de código tocados. Único salto: `community-verification.test.ts:255`, de la quincena anterior, que se saltea solo si los datos ofrecen una sola opción (es el que ya viste).
- Los tests preexistentes modificados (`iso-01-manifiesto`, `iso-03-*`, `tenant-manifest`, `aura-gift-rules`, `gifts-admin-list`) cambian solo conteos y quitan lo de la medición semanal retirada. No hay aserciones aflojadas.

## Maqueta contra la pantalla

Cinco secciones, mismas preguntas, mismo orden, mismas tablas y mismos textos fijos (encabezados, definiciones de grupos, "a un paso", movimiento, vuelta, embudos, cortes). Diferencias:

| Dónde                        | Maqueta                                                            | Pantalla                                                                                            | Explicada                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Cortes, filas de plan        | Mensual, 3 a 4, 6 o más, **Wellhub**, prueba, bonificado, sin plan | Mensual, 3 a 4, 6 o más, **De prueba, Bonificado, Wellhub**, sin plan                               | Sí en D-16 (`231-CONTEXT.md`) y en `231-04-SUMMARY.md:73`. No figura en la lista de diferencias de `231-HUMAN-UAT.md` |
| Compartir                    | "Desde el 15 de diciembre, por tipo de pieza."                     | Agrega "Se cuentan personas."                                                                       | D-22                                                                                                                  |
| Pasos sin medir en compartir | "Sin medir" sin razón                                              | "Sin medir" con la razón                                                                            | P-03 / T-06                                                                                                           |
| Vuelta, Encuentros           | "…Hubo un solo encuentro."                                         | Sin esa frase                                                                                       | Sí, `231-HUMAN-UAT.md` y `community-unmeasured.ts`                                                                    |
| Filtros                      | Sucursal y Quincena dentro de la pestaña                           | Quincena y "Descargar números" en la pestaña; sede y país en la barra de la página                  | D-23 (un país por vez); la página oculta plan, turno, fechas y KPI en esta pestaña                                    |
| Fila de peor paso            | Resaltada a mano (Regaló, Abrió la lista)                          | La marca `worst` la calcula la API y agrega "(donde se pierden más)" solo para lectores de pantalla | Plan 05; el criterio es el mismo                                                                                      |
| Texto de los datos de hoy    | No está                                                            | Aclaración al pie de los rasgos y nota del teléfono en los cortes                                   | D-18 y D-11                                                                                                           |
| Panel de personas            | Solo "Nadie con ese nombre."                                       | Agrega "No hay nadie en este grupo."                                                                | Caso vacío; no contradice nada                                                                                        |

La única diferencia sin explicar en el documento de verificación humana es el orden de las filas de plan; sí está en D-16.

## Observaciones (no bloquean)

- `vue-tsc` del admin no figura entre lo que corriste y el CI no lo corre (la pantalla nueva suma unos 1.300 renglones de Vue y tipos). Conviene correrlo a mano antes de subir.
- El admin no tiene pruebas de componentes: REQ-15 y REQ-17 dependen de la revisión en pantalla (punto 3 de `231-HUMAN-UAT.md`).
- `community-groups.test.ts:519` exige personas en al menos `keys.length - 8` listas (12 de 20): es un piso, no una igualdad. La igualdad de cada lista con su número sí es exacta.
- La prueba de "sin medir" de la vuelta compara contra `UNMEASURED` (`community-comeback.test.ts:431`): asegura la forma y que no hay cero, no el texto de la razón. El texto se fija en la tabla única.
- El lunes siguiente al cierre la quincena todavía se mueve un poco (D-21); está en el documento de verificación humana.

---

_Verificado: 2026-12-22_
_Verificador: Claude (gsd-verifier)_
