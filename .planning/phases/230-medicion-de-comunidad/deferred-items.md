# Fase 230: pendientes fuera de alcance

## `test/aura/gifts-push.test.ts` falla en local (7 de 13)

- **Visto en:** plan 230-03, 2026-12-21 alrededor de las 22:35 (-03).
- **Casos:** (1), (2), (3), (4), (5), (10) y (11): el aviso del regalo no aparece al leer la bandeja por la ruta.
- **No lo causa el cambio de 230-03:** con `gift-member-routes.ts` como estaba antes del plan fallan los mismos 7. No se corrió contra el commit base de la fase.
- **Causa:** no investigada. Hipótesis sin verificar: `inbox-service.ts:308` compara `shownAt` (lo pone la app) con `NOW()` (lo pone MySQL), y en local los dos relojes pueden no estar en la misma zona.
- **Qué hacer:** mirar el resultado de este archivo en CI. Si también falla ahí, es un bug aparte.

**Actualización (cierre, plan 230-04):** el orquestador comprobó que falla 7 de 13 también sobre `origin/master` sin nada de la fase (copia limpia de `95791ea0e`). Es preexistente y ajeno a la fase.
