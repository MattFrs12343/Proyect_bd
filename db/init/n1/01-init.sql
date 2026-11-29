-- N1 La Paz: nodo central, consolidación, auditoría y datos financieros.
CREATE EXTENSION IF NOT EXISTS postgres_fdw;

CREATE TABLE departamentos (
  departamento_id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  nodo_id INT NOT NULL
);

INSERT INTO departamentos (departamento_id, nombre, nodo_id) VALUES
('LP','La Paz',1),('SC','Santa Cruz',2),('CB','Cochabamba',3),
('TJ','Tarija',4),('CH','Chuquisaca',4),('OR','Oruro',5),
('PO','Potosí',5),('BE','Beni',6),('PA','Pando',6);

-- Replicación total: catálogo disponible localmente en todos los nodos.
CREATE TABLE productos_catalogo (
  id_producto SERIAL PRIMARY KEY,
  codigo_barras TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  descripcion TEXT,
  precio_unitario NUMERIC(12,2) NOT NULL,
  categoria TEXT NOT NULL
);

INSERT INTO productos_catalogo (codigo_barras, nombre, descripcion, precio_unitario, categoria)
SELECT
  'BOL-' || lpad(g::text, 5, '0'),
  'Producto ' || g,
  'Descripción de producto ' || g,
  round((10 + random() * 490)::numeric, 2),
  (ARRAY['Alimentos','Bebidas','Higiene','Agro','Retail','Minería'])[1 + (g % 6)]
FROM generate_series(1, 500) AS g;

-- Fragmentación vertical de Clientes: datos financieros SOLO en N1.
CREATE TABLE clientes_financiero (
  id_cliente INT PRIMARY KEY,
  limite_credito NUMERIC(14,2) NOT NULL,
  saldo_pendiente NUMERIC(14,2) NOT NULL DEFAULT 0,
  calificacion_riesgo TEXT NOT NULL,
  estado_credito TEXT NOT NULL
);

-- Datos públicos locales (también presentes por nodo; N1 conserva LP).
CREATE TABLE clientes_datos_generales (
  id_cliente INT PRIMARY KEY,
  nit_ci TEXT NOT NULL,
  razon_social TEXT NOT NULL,
  telefono TEXT,
  direccion TEXT,
  departamento_id TEXT NOT NULL REFERENCES departamentos(departamento_id)
);

INSERT INTO clientes_datos_generales
SELECT g, 'NIT-' || g, 'Cliente ' || g, '7' || lpad(g::text,7,'0'),
       'Dirección ' || g, 'LP'
FROM generate_series(1, 1200) AS g;

INSERT INTO clientes_financiero
SELECT id_cliente, round((500 + random()*20000)::numeric,2), 0,
       (ARRAY['A','B','C'])[1 + (id_cliente % 3)], 'ACTIVO'
FROM clientes_datos_generales;

-- Fragmentación horizontal: ventas LP en N1.
CREATE TABLE ventas (
  id_venta BIGSERIAL PRIMARY KEY,
  fecha_hora TIMESTAMP NOT NULL DEFAULT now(),
  departamento_id TEXT NOT NULL CHECK (departamento_id = 'LP'),
  id_cliente INT NOT NULL,
  id_empleado INT NOT NULL,
  total_bs NUMERIC(14,2) NOT NULL
);

CREATE TABLE detalle_venta (
  id_detalle BIGSERIAL PRIMARY KEY,
  id_venta BIGINT NOT NULL,
  id_producto INT NOT NULL,
  cantidad INT NOT NULL,
  precio_aplicado NUMERIC(12,2) NOT NULL,
  subtotal NUMERIC(14,2) NOT NULL
);

INSERT INTO ventas (fecha_hora, departamento_id, id_cliente, id_empleado, total_bs)
SELECT now() - (g || ' minutes')::interval, 'LP', 1 + (g % 1200), 100 + (g % 50), round((20 + random()*1000)::numeric,2)
FROM generate_series(1, 9000) AS g;

INSERT INTO detalle_venta (id_venta, id_producto, cantidad, precio_aplicado, subtotal)
SELECT id_venta, 1 + (id_venta % 500), 1 + (id_venta % 10), 50, (1 + (id_venta % 10)) * 50
FROM ventas;

CREATE TABLE almacenes (
  id_almacen SERIAL PRIMARY KEY,
  nombre_almacen TEXT NOT NULL,
  departamento_id TEXT NOT NULL,
  direccion TEXT
);
INSERT INTO almacenes (nombre_almacen, departamento_id, direccion) VALUES ('Almacén Central LP','LP','La Paz');

CREATE TABLE inventario (
  id_almacen INT NOT NULL REFERENCES almacenes(id_almacen),
  id_producto INT NOT NULL,
  stock_actual INT NOT NULL,
  stock_minimo INT NOT NULL DEFAULT 10,
  PRIMARY KEY (id_almacen, id_producto)
);
INSERT INTO inventario (id_almacen, id_producto, stock_actual)
SELECT 1, id_producto, 80 + (id_producto % 120) FROM productos_catalogo;

CREATE TABLE operaciones_log (
  id BIGSERIAL PRIMARY KEY,
  tipo TEXT NOT NULL,
  detalle JSONB,
  creado_en TIMESTAMP NOT NULL DEFAULT now()
);

CREATE OR REPLACE VIEW ventas_nacionales AS
SELECT * FROM ventas; -- vista local; el backend consolida para transparencia.

CREATE OR REPLACE VIEW dashboard_resumen AS
SELECT
  (SELECT count(*) FROM ventas) AS ventas,
  (SELECT count(*) FROM clientes_datos_generales) AS clientes_publicos,
  (SELECT count(*) FROM clientes_financiero) AS clientes_financieros,
  (SELECT coalesce(sum(stock_actual),0) FROM inventario) AS stock;
