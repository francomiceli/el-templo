-- ============================================================================
-- Primer mes: ¿todo alumno dado de alta llegó a Mi Templo? (fase 228, plan 22)
-- ============================================================================
-- Consulta de SOLO LECTURA. Un único SELECT (con WITH), sin escrituras.
--
-- QUE RESPONDE
--   Para un día (hora argentina) y para cada gimnasio:
--   1. cuántos alumnos se dieron de alta ese día
--   2. cuántos de ellos abrieron la app
--   3. cuántos llegaron a Mi Templo
--   4. cuántos abrieron la app y NO llegaron (esta es la cuenta a mirar)
--   5. cuántos abrieron pero no se puede saber si llegaron
--   6. cuántos nunca abrieron la app (NO es una falla: es alguien que todavía no la abrió)
--   Después de las cuentas, la lista de los de la cuenta 4 y de la cuenta 5, uno por fila.
--
-- COMO SE CORRE
--   Se fija el día con una variable de usuario ANTES de este archivo, por el canal de solo
--   lectura. El ejemplo, sin punto y coma adentro del comentario:
--       SET @dia = '2026-12-16'
--   y se termina esa línea con su punto y coma real, afuera de cualquier comentario.
--   Si no se fija @dia, usa HOY en hora argentina (se ve en la columna dia).
--   El servidor corre en UTC y no tiene cargadas las tablas de zonas horarias (la función
--   de conversión de zona devuelve NULL), por eso el desfase de Argentina es fijo: menos 3 horas.
--
-- COMO SE LEE EL RESULTADO (una sola tabla)
--   seccion       1 resumen = las 6 cuentas de cada gimnasio, una fila por cuenta.
--                 2 abrieron y no llegaron = la lista a revisar.
--                 3 no se sabe, abrieron = quienes abrieron pero no hay forma de saber si llegaron.
--   tenant_id     número del gimnasio. gimnasio = su nombre. dia = el día consultado.
--   concepto      solo en seccion 1: el nombre de la cuenta (empieza con su número).
--   cantidad      solo en seccion 1: el valor de la cuenta.
--   user_id       solo en las listas: el id del alumno. No hay nombre, email ni teléfono a propósito.
--   estado        solo en las listas: abrio_y_no_llego, no_se_sabe_app_nueva_sin_marca
--                 o no_se_sabe_app_vieja_o_sin_version (se explican abajo).
--   alta_ar       cuándo se dio de alta, hora argentina.
--   version_app   última versión de la app que se conoce de ese alumno (vacío si nunca se supo).
--   plataforma    ios, android o web (vacío si nunca se supo).
--   ultimo_error  último error que la app registró en el camino, con el paso (vacío si no hubo).
--   Las cuentas cierran: 2 = 3 + 4 + 5, y 1 = 2 + 6.
--
-- LA REGLA DE HONESTIDAD (leer antes de sacar conclusiones)
--   El evento reached_home (llegó a Mi Templo) lo manda SOLO la app nueva y SOLO para el
--   alumno del camino nuevo (el que tiene marca camino2_entered_at). Entonces:
--   - abrio_y_no_llego: tiene la marca del camino nuevo y no mandó reached_home. Es la
--     única categoría donde la ausencia de llegada es un dato. Se revisa el ultimo_error.
--     Ojo: el evento se manda con la app abierta y con red. Si el teléfono estaba sin
--     conexión la fila puede faltar aunque el alumno sí haya llegado.
--   - no_se_sabe_app_nueva_sin_marca: abrió con una app que informa su versión pero no tiene
--     la marca del camino nuevo (no entró al camino, o el servidor no pudo decidir a tiempo
--     y lo dejó entrar a Mi Templo sin marcarlo, o el gimnasio no usa el camino nuevo).
--     No se puede saber si llegó, hay que mirar a mano si es de El Templo.
--   - no_se_sabe_app_vieja_o_sin_version: abrió con una app vieja, que nunca manda
--     reached_home y no informa su versión. No se puede saber nada de su llegada.
--   - Un gimnasio que no usa el camino nuevo no tiene marcas: sus alumnos que abrieron caen
--     siempre en no se sabe, nunca en abrio_y_no_llego.
--   - Abrió la app se mide por las visitas registradas (member_logins, una por cada arranque)
--     o por cualquier evento del camino. Un alumno que se cierra y reabre la app puede
--     mandar más de un reached_home, alcanza con uno.
--
-- QUE CUENTA COMO ALTA
--   Alumno (rol member, sin baja) cuyo created_at cae entre las 00:00 y las 24:00 de
--   Argentina del día pedido. Un alta a las 00:30 de Argentina del día siguiente NO entra.
-- ============================================================================
WITH dia_ar AS (
  SELECT
    TIMESTAMP(COALESCE(@dia, DATE(UTC_TIMESTAMP() - INTERVAL 3 HOUR))) + INTERVAL 3 HOUR AS desde_utc,
    DATE_FORMAT(TIMESTAMP(COALESCE(@dia, DATE(UTC_TIMESTAMP() - INTERVAL 3 HOUR))), '%Y-%m-%d') AS dia_txt
),
alumnos_alta AS (
  SELECT
    u.id AS user_id,
    u.tenant_id AS tenant_id,
    u.created_at AS alta_utc,
    EXISTS (
      SELECT 1 FROM camino_events ev
      WHERE ev.tenant_id = u.tenant_id AND ev.user_id = u.id AND ev.event = 'reached_home'
    ) AS llego,
    (
      EXISTS (SELECT 1 FROM member_logins ml WHERE ml.tenant_id = u.tenant_id AND ml.user_id = u.id)
      OR EXISTS (SELECT 1 FROM camino_events ev WHERE ev.tenant_id = u.tenant_id AND ev.user_id = u.id)
    ) AS abrio,
    EXISTS (
      SELECT 1 FROM member_profiles mp
      WHERE mp.tenant_id = u.tenant_id AND mp.user_id = u.id AND mp.camino2_entered_at IS NOT NULL
    ) AS con_marca,
    COALESCE(
      (SELECT ml.app_version FROM member_logins ml
        WHERE ml.tenant_id = u.tenant_id AND ml.user_id = u.id AND ml.app_version IS NOT NULL
        ORDER BY ml.logged_in_at DESC, ml.id DESC LIMIT 1),
      (SELECT ev.app_version FROM camino_events ev
        WHERE ev.tenant_id = u.tenant_id AND ev.user_id = u.id AND ev.app_version IS NOT NULL
        ORDER BY ev.created_at DESC, ev.id DESC LIMIT 1)
    ) AS version_app,
    COALESCE(
      (SELECT ml.platform FROM member_logins ml
        WHERE ml.tenant_id = u.tenant_id AND ml.user_id = u.id AND ml.platform IS NOT NULL
        ORDER BY ml.logged_in_at DESC, ml.id DESC LIMIT 1),
      (SELECT ev.platform FROM camino_events ev
        WHERE ev.tenant_id = u.tenant_id AND ev.user_id = u.id AND ev.platform IS NOT NULL
        ORDER BY ev.created_at DESC, ev.id DESC LIMIT 1)
    ) AS plataforma,
    (SELECT CONCAT(ev.error_code, ' paso ', COALESCE(ev.step, '-')) FROM camino_events ev
      WHERE ev.tenant_id = u.tenant_id AND ev.user_id = u.id AND ev.event = 'error'
      ORDER BY ev.created_at DESC, ev.id DESC LIMIT 1) AS ultimo_error
  FROM users u
  CROSS JOIN dia_ar d
  WHERE u.role = 'member'
    AND u.deleted_at IS NULL
    AND u.created_at >= d.desde_utc
    AND u.created_at < d.desde_utc + INTERVAL 1 DAY
),
clasificados AS (
  SELECT
    a.*,
    CASE
      WHEN a.llego = 1 THEN 'llego'
      WHEN a.abrio = 0 THEN 'nunca_abrio'
      WHEN a.con_marca = 1 THEN 'abrio_y_no_llego'
      WHEN a.version_app IS NOT NULL THEN 'no_se_sabe_app_nueva_sin_marca'
      ELSE 'no_se_sabe_app_vieja_o_sin_version'
    END AS estado
  FROM alumnos_alta a
),
resumen AS (
  SELECT
    t.id AS tenant_id,
    t.name AS gimnasio,
    COUNT(c.user_id) AS cuenta_altas,
    COALESCE(SUM(c.abrio), 0) AS cuenta_abrieron,
    COALESCE(SUM(c.estado = 'llego'), 0) AS cuenta_llegaron,
    COALESCE(SUM(c.estado = 'abrio_y_no_llego'), 0) AS cuenta_no_llegaron,
    COALESCE(SUM(c.estado LIKE 'no_se_sabe%'), 0) AS cuenta_no_se_sabe,
    COALESCE(SUM(c.estado = 'nunca_abrio'), 0) AS cuenta_nunca_abrieron
  FROM tenants t
  LEFT JOIN clasificados c ON c.tenant_id = t.id
  GROUP BY t.id, t.name
)
SELECT
  '1 resumen' AS seccion,
  r.tenant_id AS tenant_id,
  r.gimnasio AS gimnasio,
  d.dia_txt AS dia,
  k.concepto AS concepto,
  CASE k.n
    WHEN 1 THEN r.cuenta_altas
    WHEN 2 THEN r.cuenta_abrieron
    WHEN 3 THEN r.cuenta_llegaron
    WHEN 4 THEN r.cuenta_no_llegaron
    WHEN 5 THEN r.cuenta_no_se_sabe
    ELSE r.cuenta_nunca_abrieron
  END AS cantidad,
  NULL AS user_id,
  NULL AS estado,
  NULL AS alta_ar,
  NULL AS version_app,
  NULL AS plataforma,
  NULL AS ultimo_error
FROM resumen r
CROSS JOIN dia_ar d
CROSS JOIN (
  SELECT 1 AS n, '1 dados de alta ese dia' AS concepto
  UNION ALL SELECT 2, '2 abrieron la app'
  UNION ALL SELECT 3, '3 llegaron a Mi Templo'
  UNION ALL SELECT 4, '4 abrieron y NO llegaron (revisar)'
  UNION ALL SELECT 5, '5 abrieron y no se puede saber (app vieja o sin marca)'
  UNION ALL SELECT 6, '6 nunca abrieron la app (no es falla)'
) k
UNION ALL
SELECT
  '2 abrieron y no llegaron',
  c.tenant_id,
  r.gimnasio,
  d.dia_txt,
  NULL,
  NULL,
  c.user_id,
  c.estado,
  DATE_FORMAT(c.alta_utc - INTERVAL 3 HOUR, '%Y-%m-%d %H:%i'),
  c.version_app,
  c.plataforma,
  c.ultimo_error
FROM clasificados c
JOIN resumen r ON r.tenant_id = c.tenant_id
CROSS JOIN dia_ar d
WHERE c.estado = 'abrio_y_no_llego'
UNION ALL
SELECT
  '3 no se sabe, abrieron',
  c.tenant_id,
  r.gimnasio,
  d.dia_txt,
  NULL,
  NULL,
  c.user_id,
  c.estado,
  DATE_FORMAT(c.alta_utc - INTERVAL 3 HOUR, '%Y-%m-%d %H:%i'),
  c.version_app,
  c.plataforma,
  c.ultimo_error
FROM clasificados c
JOIN resumen r ON r.tenant_id = c.tenant_id
CROSS JOIN dia_ar d
WHERE c.estado LIKE 'no_se_sabe%'
ORDER BY tenant_id, seccion, concepto, user_id;
