-- 0369_encuentros_country.sql
-- Fase 221 Encuentros por pais (D-21, D-22, DP-9).
--
-- Un encuentro es para todas las sedes de su pais, y lo unico que separa es el
-- pais. Hasta ahora el pais no estaba guardado: se deducia de las sedes
-- convocadas (scope_branch_ids). Esta migracion lo guarda en una columna propia:
--   encuentros.country   VARCHAR(2) NOT NULL DEFAULT 'AR', igual que branches.country
--
-- scope_branch_ids NO se borra ni se relaja. Staging y produccion comparten
-- servidor MySQL y el codigo que hoy corre en produccion todavia la escribe y
-- la exige. Queda en la tabla sin lectores y las altas nuevas escriben una lista
-- vacia.
--
-- Relleno de los encuentros que ya existian. El pais sale de la sede del lugar
-- (branch_id) y, si el encuentro era en otro lugar, de la PRIMERA sede que tenia
-- convocada. Si no hay ninguna de las dos queda en AR. Un encuentro viejo que
-- convocaba sedes de DOS paises queda con un solo pais: el de su lugar o el de
-- su primera sede convocada.
--
-- El relleno se puede repetir. Un encuentro nuevo de otro lugar en Espana se
-- guarda con scope_branch_ids vacio y su pais ya puesto: el WHERE lo deja afuera
-- y una segunda corrida no le pisa el pais con AR. Los que tienen lugar o lista
-- se recalculan al mismo valor.
--
-- Solo agrega una columna y actualiza esa misma columna. No borra ni renombra nada.
--
-- Escrita a mano (db:generate sigue roto por el drift de goal_plan_type).
-- Sin punto y coma en los comentarios: el runner parte por ese separador antes
-- de quitar los comentarios.

ALTER TABLE encuentros
  ADD COLUMN country VARCHAR(2) NOT NULL DEFAULT 'AR' AFTER scope_branch_ids;

UPDATE encuentros e
  LEFT JOIN branches place ON place.id = e.branch_id AND place.tenant_id = e.tenant_id
  LEFT JOIN branches convened ON convened.id = CAST(JSON_UNQUOTE(JSON_EXTRACT(e.scope_branch_ids, '$[0]')) AS UNSIGNED) AND convened.tenant_id = e.tenant_id
  SET e.country = COALESCE(place.country, convened.country, 'AR')
  WHERE e.branch_id IS NOT NULL OR JSON_LENGTH(e.scope_branch_ids) > 0;
