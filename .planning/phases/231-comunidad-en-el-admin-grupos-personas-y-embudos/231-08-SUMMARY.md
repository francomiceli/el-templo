---
phase: 231
plan: 08
subsystem: analytics / verificación independiente
tags: [comunidad, verificación, sql, tests]
requires: [231-07]
provides:
  [
    verificación independiente de rasgos,
    cortes,
    embudos,
    compartir y encuentros,
  ]
key-files:
  created:
    - el-templo-api/src/db/scripts/community_verification/05_rasgos.sql
    - el-templo-api/src/db/scripts/community_verification/06_cortes.sql
    - el-templo-api/src/db/scripts/community_verification/07_embudo_aura.sql
    - el-templo-api/src/db/scripts/community_verification/08_embudo_lista.sql
    - el-templo-api/src/db/scripts/community_verification/09_compartir.sql
    - el-templo-api/src/db/scripts/community_verification/10_encuentros.sql
    - el-templo-api/src/db/scripts/community_verification/README.md
  modified:
    - el-templo-api/src/db/scripts/community_verification/_personas.sql
    - el-templo-api/src/db/scripts/community_verification/compare-lib.ts
    - el-templo-api/test/analytics/_community-verification-dataset.ts
    - el-templo-api/test/analytics/community-verification.test.ts
    - el-templo-api/test/unit/community-verification-lib.test.ts
commits: [012022078, 539748e67]
---

# Fase 231 Plan 08: segunda mitad de la verificación independiente

Seis consultas SQL nuevas (rasgos, cortes, embudo de Aura, embudo de la lista, compartir,
encuentros) escritas desde las definiciones, sin mirar el servicio. Con las cuatro del plan
07 son diez, y la respuesta de `/community/numbers` se compara entera, sin filtro de
bloques. **Cero diferencias** entre el servicio y las consultas en todos los alcances.

## Commits

- `012022078` rasgos y cortes: `_personas.sql` extendido, `05`, `06`, comparador y datos de prueba.
- `539748e67` embudos, compartir y encuentros: `07` a `10`, README, comparador final y tests.

## Resultados reales

- `test/analytics/community-verification.test.ts`: 38 pasaron, 1 salteado, 0 fallaron
  (MySQL en memoria). El salteado es "la quincena anterior como elegida": la respuesta
  de los datos de prueba trae una sola opción de quincena.
- `test/unit/community-verification-lib.test.ts`: 25 pasaron.
- `tsc --noEmit` (proyecto): limpio. No corrí `lint:tenant` ni el chequeo de tipos de tests
  (los corre el orquestador).

## Números comparados por alcance (respuesta entera)

| Alcance                           | Números en la respuesta | Comparados | Recalculados | Diferencias |
| --------------------------------- | ----------------------- | ---------- | ------------ | ----------- |
| Argentina                         | 907                     | 882        | 53           | 0           |
| Sede A                            | 683                     | 662        | 45           | 0           |
| Sede B                            | 658                     | 642        | 43           | 0           |
| Sede C                            | 661                     | 642        | 43           | 0           |
| Sede de España (con `country=ES`) | 631                     | 611        | 41           | 0           |
| España                            | 652                     | 631        | 43           | 0           |
| Sede sin nadie                    | 186                     | 222        | 9            | 0           |

"Recalculados" son marcas, `few` y `worst` (los recalcula el comparador desde `tam.*` y
`lost`). Cada alcance tiene 2 controles en cero. Por bloque, en Argentina: groups 26,
movement 23, near 8, comeback 18, traits 164, cuts 518, giftFunnel 63, listFunnel 33,
shareFunnel 29, encuentros 25.

## Diferencias servicio contra consulta

Ninguna. Las diferencias que aparecieron en el camino eran todas de mis consultas (ver
Desvíos), no del servicio.

## Mutaciones (5 en total, una por vez, restauradas con `cp` y `diff`)

| Mutación                                                                 | Qué toca           | Resultado                          |
| ------------------------------------------------------------------------ | ------------------ | ---------------------------------- |
| Sacar `tenant_id = 1` de `share_pieces` en `09`                          | aislamiento        | falla: `saw` 21 contra 18          |
| Sacar `tenant_id = 1` de `member_notifications` en `10`                  | aislamiento        | falla: avisados 55 contra 52       |
| `_personas.sql` deja entrar coach y recepción como alumnos               | permisos           | falla en groups, 158 personas      |
| D-21: `<=` pasa a `<` en el límite del día siguiente al cierre           | regla más delicada | falla: `has_app.lost` 25 contra 22 |
| `06`: la tasa del resto pesa por el total de la franja y no por el corte | tasa ajustada      | falla: rest 69 contra 31           |

## Desvíos

1. **[Rule 1] Colación en `06_cortes.sql`.** `Illegal mix of collations (utf8mb4_bin,NONE)`
   al unir valores de CASE. Se arregló con `CONVERT(... USING utf8mb4) COLLATE utf8mb4_bin`
   (no `CAST ... CHARACTER SET`, porque el test de solo lectura rechaza la palabra `set`).
2. **[Rule 1] MySQL duplicaba filas.** `personas` unido con un conjunto de usuarios sacado de
   `asist_n` devolvía cada fila dos veces (353 filas daban 675, con la clave distinta
   igual). `asist_n` unido a sí mismo daba bien. Se resolvió armando `asistentes` desde
   `sede_q`. Fue un problema de las consultas, no del servicio. Ver lecciones.
3. **[Rule 3] Límite de expansión de CTE** en 05, 06 y 07: se rehicieron con CROSS JOIN
   contra una tabla chica de claves y funciones de ventana, y se derivó por persona desde
   `asist_n` en lugar de `personas`.
4. `_personas.sql`: `zonas` ahora arranca en 1970 (D-21, sin límite hacia atrás), con comentario.
5. `compare-lib.ts`: `{{hoy}}` opcional (por omisión, hoy en Buenos Aires), solo lo usa `10`.
6. El test unitario "bloque pendiente" ahora pasa `pending` explícito: la lista por omisión quedó vacía.
7. **Excepción de independencia, declarada:** al armar un test hice `grep` sobre
   `el-templo-api/src/modules/analytics/community-types.ts` para ver los nombres de los
   tipos (solo interfaces, sin lógica; el test del plan 07 ya lo importaba). No abrí
   ningún otro `community-*.ts`, ni los tests `community-(definitions|comparison)`, ni los
   SUMMARY 02 a 05. No toqué `src/modules`.

## Lo que NO leí

`community-*.ts` de `src/modules/analytics` (salvo lo dicho arriba), los tests
`community-definitions` y `community-comparison`, los SUMMARY 02 a 05. Sí leí:
CONTEXT, reglas/precisiones/interfaces del plan 01, SUMMARY 06 y 07, los schemas de
Drizzle, `_community-fixtures.ts`, `test/helpers.ts`, `src/modules/share/types.ts`,
`piece-kinds.ts`, las líneas de kind/refId de `encuentros/push.ts` y las consultas
de `.docs/comunidad-2026-12-21/consultas`. De la respuesta del servicio miré solo claves y cantidades.

## Dudas para Franco (lecturas que hice de definiciones ambiguas)

1. Teléfono "por tokens cuando es uno solo": leí "una sola plataforma distinta" (dos
   android dan android, android más ios dan desconocido). La otra lectura sería "un solo token".
2. Compartir: "en alguna pieza" lo leí como existe en alguna pieza de ese tipo, no el mínimo entre piezas.
3. `habitual_3`: al menos 3 otros alumnos distintos, cada uno coincidiendo en al menos 3 clases de la quincena.
4. `pct` y `difference` salen del valor sin redondear.
5. `previousGave` = regalaron sobre abrieron la app, de la quincena anterior.
6. Encuentros: si el aviso tiene más de 90 días contra `{{hoy}}`, no hay filas de avisados, leyeron ni sin aviso.
7. La clave de fila `enc_<id>` la tomé de la respuesta real: si cambia, hay que tocar `10`.
8. Un rasgo sin franja comparable en alguna quincena no trae comparación.
9. En compartir y encuentros la sede de la persona es la de la quincena actual, y si no asistió, la de la ficha.

## Lecciones para los planes siguientes

- Para una consulta con muchas CTE, no unas `personas` con otra CTE derivada de la misma
  base por `user_id` sin probar el conteo de filas: ese choque duplicó filas sin avisar. Probar `COUNT(*)` contra `COUNT(DISTINCT)` en cada unión.
- El límite de expansión de CTE aparece al referenciar muchas veces un grafo grande:
  conviene un desdoblado con una tabla chica de claves y CROSS JOIN con CASE.
- Con una sede de otro país hay que pedir `branchId` y `country` juntos, si no la respuesta viene vacía.
- Para pasar de texto a clave con colación distinta, usar `CONVERT(... USING utf8mb4) COLLATE utf8mb4_bin`.
- Un archivo temporal de volcado (`zz-dump`) ayudó a ver qué archivo SQL falla; borrarlo antes de commitear.

## Self-Check: PASSED

Archivos y commits verificados con `git log` y `ls`.
