-- Transparencia de localización/fragmentación (Nodo 1 / La Paz).
-- Requiere que N1 pueda conectarse a N2-N6 por la red Docker.
CREATE EXTENSION IF NOT EXISTS postgres_fdw;

DO $$
DECLARE
  cfg RECORD;
BEGIN
  FOR cfg IN
    SELECT * FROM (VALUES
      ('srv_n2','db_n2','5432','n2_sc','remoto_n2'),
      ('srv_n3','db_n3','5432','n3_cb','remoto_n3'),
      ('srv_n4','db_n4','5432','n4_tj','remoto_n4'),
      ('srv_n5','db_n5','5432','n5_or','remoto_n5'),
      ('srv_n6','db_n6','5432','n6_be','remoto_n6')
    ) AS t(srv, host, port, db, schema_name)
  LOOP
    EXECUTE format('DROP SERVER IF EXISTS %I CASCADE', cfg.srv);
    EXECUTE format('CREATE SERVER %I FOREIGN DATA WRAPPER postgres_fdw OPTIONS (host %L, dbname %L, port %L, fetch_size %L)',
      cfg.srv, cfg.host, cfg.db, cfg.port, '5000');
    EXECUTE format('CREATE USER MAPPING FOR CURRENT_USER SERVER %I OPTIONS (user %L, password %L)',
      cfg.srv, 'bolivia', 'bolivia');
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', cfg.schema_name);
    EXECUTE format(
      'IMPORT FOREIGN SCHEMA public LIMIT TO (ventas, detalle_venta, clientes_datos_generales, inventario, productos_catalogo, almacenes)
       FROM SERVER %I INTO %I',
      cfg.srv, cfg.schema_name);
  END LOOP;
END $$;

DROP VIEW IF EXISTS join_cliente_lapaz_ventas_tarija CASCADE;
DROP VIEW IF EXISTS clientes_publicos_nacionales CASCADE;
DROP VIEW IF EXISTS detalle_venta_nacional CASCADE;
DROP VIEW IF EXISTS ventas_nacionales CASCADE;

-- Vista global: oculta la fragmentación horizontal de ventas.
CREATE VIEW ventas_nacionales AS
SELECT 1::int AS nodo_origen, 'LP'::text AS nodo, * FROM public.ventas
UNION ALL SELECT 2, 'SC', * FROM remoto_n2.ventas
UNION ALL SELECT 3, 'CB', * FROM remoto_n3.ventas
UNION ALL SELECT 4, 'TJ', * FROM remoto_n4.ventas
UNION ALL SELECT 5, 'OR', * FROM remoto_n5.ventas
UNION ALL SELECT 6, 'BE', * FROM remoto_n6.ventas;

CREATE VIEW detalle_venta_nacional AS
SELECT 1::int AS nodo_origen, * FROM public.detalle_venta
UNION ALL SELECT 2, * FROM remoto_n2.detalle_venta
UNION ALL SELECT 3, * FROM remoto_n3.detalle_venta
UNION ALL SELECT 4, * FROM remoto_n4.detalle_venta
UNION ALL SELECT 5, * FROM remoto_n5.detalle_venta
UNION ALL SELECT 6, * FROM remoto_n6.detalle_venta;

-- Vista global de clientes públicos (fragmentados horizontalmente por departamento).
CREATE VIEW clientes_publicos_nacionales AS
SELECT 1::int AS nodo_origen, * FROM public.clientes_datos_generales
UNION ALL SELECT 2, * FROM remoto_n2.clientes_datos_generales
UNION ALL SELECT 3, * FROM remoto_n3.clientes_datos_generales
UNION ALL SELECT 4, * FROM remoto_n4.clientes_datos_generales
UNION ALL SELECT 5, * FROM remoto_n5.clientes_datos_generales
UNION ALL SELECT 6, * FROM remoto_n6.clientes_datos_generales;

-- Consolidación demostrativa en N1: perfiles financieros para clientes que aparecen
-- en ventas de otros nodos (N1 es el nodo central de auditoría/crédito).
INSERT INTO public.clientes_financiero (id_cliente, limite_credito, saldo_pendiente, calificacion_riesgo, estado_credito)
SELECT DISTINCT v.id_cliente,
  round((500 + (v.id_cliente % 20000))::numeric, 2),
  0,
  (ARRAY['A','B','C'])[1 + (v.id_cliente % 3)],
  'ACTIVO'
FROM ventas_nacionales v
WHERE v.id_cliente IS NOT NULL
ON CONFLICT (id_cliente) DO NOTHING;

-- Ejemplo PDF: JOIN distribuido (datos de cliente/financiero en La Paz con ventas en Tarija/N4).
-- Usa clientes_financiero centralizado en N1 y ventas remotas de Tarija (Nodo 4).
CREATE OR REPLACE VIEW join_cliente_lapaz_ventas_tarija AS
SELECT
  cf.id_cliente,
  cf.limite_credito,
  cf.saldo_pendiente,
  cf.calificacion_riesgo,
  cf.estado_credito,
  v.id_venta,
  v.fecha_hora,
  v.departamento_id,
  v.total_bs,
  4::int AS nodo_ventas,
  'TJ'::text AS nodo_nombre
FROM public.clientes_financiero cf
JOIN remoto_n4.ventas v ON v.id_cliente = cf.id_cliente;

-- Consulta de transparencia solicitada: accesible como una tabla/vista nacional.
COMMENT ON VIEW ventas_nacionales IS 'Vista global distribuida: consolida ventas fragmentadas de N1-N6 sin exponer localización.';