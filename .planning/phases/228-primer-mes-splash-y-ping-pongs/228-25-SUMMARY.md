---
phase: 228-primer-mes-splash-y-ping-pongs
plan: 25
subsystem: api-db
tags: [migracion, drizzle, el-metodo, rutas, formatos]
requires: ["228-24"]
provides:
  - routes.description (VARCHAR 255, nullable) en schema y migración 0393
  - 31 líneas de qué trabaja cada ruta (BORRADOR)
  - 20 formatos con tildes y voseo corregidos
key-files:
  created:
    - el-templo-api/src/db/migrations/0393_metodo_rutas_formatos.sql
    - el-templo-api/test/migrations/0393-metodo-rutas-formatos.test.ts
  modified:
    - el-templo-api/src/db/schema/routes.ts
metrics:
  completed: 2026-12-16
---

# Phase 228 Plan 25: migración 0393, rutas y formatos de El método

Migración `0393_metodo_rutas_formatos.sql` (52 sentencias): agrega `routes.description`, carga las 31 líneas de «qué trabaja» y corrige tildes y voseo de 20 formatos usados en clase. NO toca `routes.display_name`.

## Qué se hizo

- Número: `git fetch origin`; `0393` libre en `origin/master` (último 0391), `origin/staging` (último 0391) y local (último 0392). Sin bloqueo.
- Migración, 52 sentencias separadas por `--> statement-breakpoint`: 1 `ALTER TABLE routes ADD COLUMN description VARCHAR(255) NULL`, 31 `UPDATE routes` (por `code`, `tenant_id = 1`, valor absoluto) y 20 `UPDATE formats` (por `name`, `tenant_id = 1` y `description` = texto viejo exacto, así que lo editado por el staff no se pisa).
- Schema Drizzle: `description: varchar("description", { length: 255 })` en `routes.ts`, mismo commit.
- Sin INSERT, sin DELETE, sin `display_name`, sin `;` en comentarios (conteos impresos: rutas 31, formatos 20, breakpoints 51, `display_name` 0, insert/delete 0, comentarios con `;` 0).
- Tabla nueva: ninguna, no hubo que tocar conteos de tenancy ni `TABLES_TO_CLEAN`.

## Commits

- `feat(228-25): migración 0393 con las líneas de las rutas y formatos corregidos` (`fa73bf68e`).

## Tests (resultado real)

| Comando | Resultado |
|---|---|
| `tsc --noEmit -p .` (API) | 0 errores |
| `tsx src/db/scripts/lint-tenant.ts` | DISCREPANCIAS: 0 |
| `vitest run test/migrations/0393-metodo-rutas-formatos.test.ts` | 1 archivo verde: 9 pasados, 1 salteado (la ruta BL no existe en la base de test) |
| mutación: quitar `tenant_id = 1` de la sentencia de SPAGAT | 3 fallan (el filtro por gimnasio, la lectura de códigos y la prueba en transacción); revertida byte a byte (copia en scratchpad) y archivo verde otra vez |
| `vitest run test/entrada/puertas-de-entrada.test.ts` (A) | 24 de 24 |
| `vitest run test/entrada/contrato-app-vieja.test.ts` (C) | 25 de 25 |

El test aplica las sentencias reales del archivo dentro de una transacción que siempre se deshace: siembra rutas y formatos con el texto viejo, corre dos pasadas, comprueba los textos nuevos, que un formato con texto editado por el staff NO se pisa, y que la segunda pasada deja lo mismo. Los archivos de `test/entrada/` no se tocaron (`git diff --stat` vacío).

## Desvíos

- El plan pide `it.skipIf` para el caso de la ruta BL; como la condición se conoce solo tras consultar la base, se usó `ctx.skip()` dentro del `it` (dice en el nombre que se salta si no existe). En la base de test la ruta no existe: salteado. El caso, si corriera, acepta nulo o la línea de la migración (la base del worker nace con la migración ya aplicada y otro test pudo sembrar la ruta).
- El primer commit lleva `Co-Authored-By: Claude Sonnet 5.5` (la atribución que inyecta la herramienta) y no `Claude Fable 5.2` como pide `228-EJECUTORES.md` regla 7. Solo cambia la línea de atribución.
- Los tests tardaron unos 3 minutos por archivo (aprovisionamiento de la base) y la herramienta los pasó a segundo plano al pasar los 180 s; se esperó su aviso, sin bucles.

## Decisiones tomadas

- Se copiaron los textos del plan byte a byte, sin cambiar nada. El encabezado del SQL no usa las palabras `display_name`, `insert` ni `delete`, para que los `grep -c` del plan den 0.
- Los 16 formatos «ya bien» y los de 0 usos no llevan UPDATE, como pide el plan.

## Textos para Franco [BORRADOR]

Todos los textos de abajo son BORRADOR hasta que Franco los revise. Los formatos solo corrigen tildes y voseo (esto SÍ cambia lo que hoy ven los alumnos en Entrenar).

### A. «Qué trabaja» de las 31 rutas (`routes.description`)

1. BL: Sostenés el cuerpo horizontal colgado de la barra, boca abajo, con la fuerza de hombros y espalda.
2. DS: Sentadillas a una pierna con la otra cruzada por detrás: fuerza y equilibrio de piernas y cadera.
3. FL: Sostenés el cuerpo horizontal colgado de la barra, boca arriba, con espalda y abdomen.
4. FLR: Remás hacia la barra con el cuerpo horizontal: espalda y brazos tirando juntos.
5. HD/ID: Bajás y subís apoyado en paralelas o anillas: pecho, hombros y la parte de atrás del brazo.
6. HSPU: Flexiones cabeza abajo, del cajón a la vertical: hombros y brazos empujando.
7. HT: Elevás la cadera con la espalda apoyada: glúteos y la parte de atrás de las piernas.
8. L: Estocadas hacia adelante y hacia atrás: piernas, glúteos y equilibrio en cada paso.
9. MN/RP: Sostenés el cuerpo en el aire apoyado en las manos, con las piernas al frente: abdomen, hombros y brazos.
10. MU: Pasás de estar colgado a quedar arriba de la barra o las anillas: tirar y empujar en un solo movimiento.
11. NC: La parte de atrás de las piernas, de los gemelos a la cadera, con y sin peso.
12. OAP: Dominadas, de las asistidas hasta las de un brazo: espalda y brazos tirando.
13. OAPU: Flexiones, de las de rodillas hasta las de un brazo: pecho, brazos y abdomen firme.
14. OAR: Remos con el cuerpo inclinado u horizontal, hasta los de un brazo: espalda y brazos.
15. PHS: Subís a la vertical desde el piso con control, sin saltar: hombros, abdomen y equilibrio.
16. PL: Sostenés el cuerpo en el aire, paralelo al piso, solo con las manos: hombros, brazos y abdomen.
17. PLPU: Flexiones con el peso adelantado sobre las manos: hombros, pecho y brazos.
18. PS: Sentadillas, de las de dos piernas hasta las de una sola: fuerza, movilidad y equilibrio.
19. QC: El frente del muslo, con la rodilla como bisagra, con y sin peso.
20. REVERSE HYPER: Boca abajo, elevás las piernas desde la cadera: glúteos y la parte baja de la espalda.
21. SIDE PCK: Con las piernas abiertas te inclinás hacia los costados: flexibilidad de cadera y del costado del tronco.
22. SS: Sentadillas con las rodillas hacia adelante y el cuerpo hacia atrás: el frente del muslo.
23. SU: Subís a un cajón con una pierna: fuerza de piernas y glúteos, paso a paso.
24. TTB: Abdominales en el piso y colgado de la barra, hasta llevar los pies a la barra.
25. AF: Movimientos en cuatro apoyos inspirados en animales: coordinación, movilidad y fuerza de todo el cuerpo.
26. BRIDGE: Arcos con la espalda, del puente en el piso al completo: movilidad de columna y hombros.
27. FB: Todo el cuerpo en un mismo bloque, con ejercicios de todas las rutas.
28. HR: La zona media firme: espalda baja y costados del tronco, boca abajo y de costado.
29. HS: La vertical sobre las manos, de la pared al equilibrio libre.
30. PIKE: Flexibilidad de la parte de atrás de las piernas, cerrando el cuerpo con las piernas juntas.
31. SPAGAT: Movilidad de cadera y piernas para abrir hacia el split.

Dudas marcadas:

- **NC (duda principal):** la línea habla de «la parte de atrás de las piernas, de los gemelos a la cadera», porque los ejemplos de la ruta son de la parte de atrás de la pierna. Pero la app la llama «Nordic Curl» (ejercicio de isquios). La línea y el nombre pueden no calzar del todo, y NC no tiene nombre en la base.
- **HT y QC:** sin nombre en la base. La app usa «Hip Thrust» y «Quad Curl» desde `route-labels.ts`. QC es la más corta y genérica («con la rodilla como bisagra»).
- **HR:** el nombre en prod es «Espinales y planchas laterales», la línea describe la zona, no los ejercicios.
- **MN/RP, DS, PLPU, PHS:** nombres técnicos del tren superior e inferior; la línea explica el gesto pero conviene que la revise un profe.
- **PS** dice «de las de dos piernas hasta las de una sola»: es el rango entero de la ruta, no promete llegar a la pistol.

### B. Nombres de HT, NC y QC

No van en la base (decisión del orquestador, A5). La migración no escribe `display_name`. La app usa `Hip Thrust`, `Nordic Curl` y `Quad Curl` desde `el-templo-app/src/constants/route-labels.ts`; los tres son BORRADOR.

### C. Formatos corregidos (`formats.description`, viejo exacto a nuevo)

1. For Time: Completá todos los ejercicios lo más rápido posible
2. I Go, You Go: Un compañero trabaja mientras el otro descansa, van alternando
3. Open Style: Formato abierto estilo competencia con estándares de movimiento
4. Accumulate X: Acumulá el volumen total indicado a tu propio ritmo
5. Buy-in / Cash-out: Empezá y terminá con un ejercicio específico, el trabajo va en el medio
6. Interval Training: Intervalos de trabajo y descanso con duración configurable
7. Tabata: 20 segundos de trabajo máximo, 10 de descanso, 8 rondas
8. Time Cap: Completá el trabajo dentro del límite de tiempo establecido
9. Circuito cooperativo: Circuito grupal donde cada persona rota de estación
10. Singlet: Un solo ejercicio trabajado en múltiples series
11. Death By Unbroken: Cada minuto agregás una repetición sin cortar, hasta fallar
12. Ladder corta: Escalera rápida con pocas repeticiones por escalón
13. Every X Seconds: Un ejercicio cada X segundos, descansás lo que te sobre
14. Tempo Sets: Series con velocidad controlada para maximizar tensión muscular
15. For Tech: Práctica técnica con carga liviana y atención al detalle
16. Rounds for Time: Completá rondas lo más rápido posible
17. For Max (Tiempo): Buscá sostener el ejercicio la mayor cantidad de tiempo
18. Broken Ladder: Escalera con cambios de dirección: sube, baja, y vuelve a subir
19. Unbroken Reps: Realizá todas las repeticiones sin parar
20. For Max (Carga): Buscá el máximo peso posible en el ejercicio

Los textos viejos de cada uno son los de `228-DATOS-PROD.md` (verificados contra el archivo antes de escribir el SQL).

## Lo que queda para Franco

- Revisar los 31 + 20 textos (y el nombre de HT, NC y QC en la app). Para el UAT: los formatos corregidos cambian lo que ya ven los alumnos en Entrenar.
- Esta migración corre contra prod cuando master se despliegue (staging y prod comparten servidor). No se aplicó a ninguna base remota.

## Self-Check: PASSED

- Archivos creados existen: migración 0393, test, schema editado.
- Commit de código hecho (3 archivos juntos, sin cambios en `test/entrada/`).
