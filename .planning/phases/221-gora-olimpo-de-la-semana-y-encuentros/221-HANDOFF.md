# Handoff — fases 220.1 y 221 (Comunidad 2)

Escrito el 2026-12-01 a las 18:24, antes de un posible corte por el límite de uso. **Nada tiene push.**

Para retomar, decile a Claude: **"retomá la 221 desde el handoff"** (`.planning/phases/221-gora-olimpo-de-la-semana-y-encuentros/221-HANDOFF.md`).

> **Actualización 18:27:** los planes 19 y 20 terminaron y la copia temporal YA SE JUNTÓ con la principal (commit `bafbdc090`) y se borró, junto con su rama. Todo está ahora en `/home/franco/projects/et-comunidad-2`, rama `feat/comunidad-2`. De los pasos de abajo solo quedan el 3 (si falta `221-21-API-RESULTADOS.md`), el 6 (plan 21) y el 7 (cierre). La tabla y los pasos 2, 4 y 5 quedan como registro.

> **Actualización 18:50 (cierre del día, a pedido de Franco: "terminá lo que estés haciendo y no empieces algo nuevo"):** los 23 planes de la 221 están ejecutados. El plan 21 dejó `221-UAT.md` y `221-21-SUMMARY.md` (commit `eeeecc7b9`); la app verificó sin defectos nuevos. **Lo único que puede faltar:** `221-21-API-RESULTADOS.md` (la corrida final de tests de API y admin seguía en curso al cerrar). Mañana: (1) si ese archivo existe y está commiteado, compararlo con la sección 3 de `221-21-SUMMARY.md` y corregirla si difiere; si no existe, relanzar esa verificación; (2) si aparece algún rojo que no sea de los 8 previos, es un hallazgo a mirar antes de dar la fase por cerrada; (3) actualizar `STATE.md` y la memoria. El aviso automático de la sesión quedó borrado.

> **Actualización 18:55:** Franco pidió cortar. Se frenó la corrida final de tests de API y admin ANTES de que terminara: `221-21-API-RESULTADOS.md` NO existe. Mañana hay que relanzarla desde cero (paso 3). No cambia código: solo corre tests y controles y deja ese archivo.

## Dónde está cada cosa

| Copia de trabajo | Rama | Qué tiene |
|---|---|---|
| `/home/franco/projects/et-comunidad-2` (la de siempre) | `feat/comunidad-2` | 220.1 completa, master mezclado, y de la 221 toda la API y el admin: planes 01 a 13, 22 (tabla "Aura del mes") y 23 (dos arreglos de la revisión) |
| `/home/franco/projects/et-comunidad-2-app` (**temporal**, creada el 1/12 para trabajar en paralelo) | `feat/comunidad-2-app` | Sale de la anterior. Tiene la app de la 221: planes 14 a 18 hechos y verificados; 19 y 20 en curso al escribir esto |

## Estado plan por plan (221)

- **Hechos y verificados:** 01 a 18, 22 y 23.
- **En curso al cortar:**
  - Planes **19 y 20** (punto rojo de Ágora y apertura desde el aviso del lunes), en la copia temporal. Hecho = existe `221-19-SUMMARY.md` / `221-20-SUMMARY.md` commiteado en esa copia.
  - **Mitad de API de la verificación final**, en la copia principal. Hecho = existe `221-21-API-RESULTADOS.md` commiteado.
- **Falta:** juntar las dos copias, y el plan **21** (verificación final de la app + `221-UAT.md`).

## Pasos para terminar

1. **Mirar qué quedó a medias.** En cada copia: `git status --short` y `git log --oneline -8`. Si hay cambios sin commitear de un ejecutor cortado, revisarlos antes de relanzar (no descartarlos sin mirar).
2. **Si faltan el 19 o el 20:** relanzarlos en la copia temporal (`gsd-executor`, modelo sonnet; el plan y `221-EJECUTORES.md` tienen todo; en esa copia cada ruta `…/et-comunidad-2/…` de los documentos se lee como `…/et-comunidad-2-app/…`).
3. **Si falta `221-21-API-RESULTADOS.md`:** relanzar esa verificación en la copia principal (solo corre tests y controles de API y admin, no cambia código).
4. **Juntar las copias**, con las dos quietas:
   ```
   cd /home/franco/projects/et-comunidad-2
   git merge --no-ff feat/comunidad-2-app
   ```
   No debería haber choques: la copia temporal solo tocó `el-templo-app` y los SUMMARY 14 a 20. Después borrar la temporal: `git worktree remove /home/franco/projects/et-comunidad-2-app` y `git branch -d feat/comunidad-2-app`.
5. **Verificar la mezcla:** `.planning/phases/220.1-aura-que-invita/verificar-plan.sh <commit anterior a la mezcla> .planning/phases/221-gora-olimpo-de-la-semana-y-encuentros/221-TYPECHECK-BASELINE.md`.
6. **Plan 21** en la copia principal: verificación de la app (suite completa sin `test/level-display.test.ts`, tipos por pares, estilos) y `221-UAT.md`, usando `221-21-API-RESULTADOS.md` para la parte de API. El UAT tiene que incluir la tabla mensual (D-29), los dos arreglos del plan 23 y los hallazgos abiertos de `221-REVIEW.md`.
7. **Cerrar:** actualizar `ROADMAP.md` (221 ejecutada), `STATE.md`, la memoria, y borrar el aviso automático de la sesión si sigue vivo.

## Lo que Franco tiene que decidir o probar

1. **Límite de regalos (220.1, plan 07 opcional, sin ejecutar):** hoy un alumno no le puede regalar más de 2 veces por semana a la misma persona. Si se saca, dos amigos que comparten 5 clases suman 15 de Aura cada uno por semana solo regalándose. ¿Se saca o queda?
2. **Probar la 220.1** con `220.1-UAT.md`: nadie vio en un teléfono el "+N" de fondo en "Asisto" ni el "+5" de la foto.
3. **Probar la 221** con `221-UAT.md` cuando esté: nadie vio Ágora en pantalla.
4. **A confirmar en la prueba de la 221:**
   - el nombre "Aura del mes";
   - con tres tablas, los botones se deslizan de costado a 360 px;
   - "fueron" en un encuentro reservable pasado cuenta a todos los que tenían reserva, también a los marcados ausentes;
   - el administrador de una sede ve los encuentros de todo su país;
   - el aviso del lunes solo llega a quien respondió el pop-up, así que al principio lo recibe poca gente.
5. **Al publicar:** cargar la fecha de corte del consentimiento (sin ella, los adultos de Argentina que no respondieron quedan visibles para siempre); la migración 0368 crea un índice sobre el libro de Aura real y no se midió cuánto tarda en producción.
6. **Push:** no se hizo ninguno. Va junto con 218 a 221.

## Datos útiles

- Rojos de tests que ya estaban antes y no cuentan: `el-templo-app/test/level-display.test.ts` (2), `gifts-push.test.ts` (7), `gift-eligibility.test.ts` (1).
- Migraciones de la 221: 0368 (índice del libro de Aura), 0369 (`encuentros.country`), 0370 (`member_profiles.agora_seen_at`). La 220.1 no lleva migración.
- Rutas nuevas de alumno: 5 (`ENTRADAS_BASELINE` 624 → 629).
- Revisión independiente de la API: `221-REVIEW.md` (1 crítico y 1 alto, los dos arreglados en el plan 23; 5 medios y 10 bajos abiertos).
- Lecciones para ejecutores: `221-EJECUTORES.md`. Decisiones tomadas sin Franco: `221-DECISIONES-PLANIFICADOR.md` (DP-1 a DP-46) y `220.1-DECISIONES-PLANIFICADOR.md`.
