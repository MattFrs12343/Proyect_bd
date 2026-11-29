-- N4 Tarija y Chuquisaca.
CREATE TABLE departamentos (departamento_id TEXT PRIMARY KEY, nombre TEXT NOT NULL, nodo_id INT NOT NULL);
INSERT INTO departamentos VALUES ('TJ','Tarija',4), ('CH','Chuquisaca',4);

CREATE TABLE productos_catalogo (
  id_producto SERIAL PRIMARY KEY, codigo_barras TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL,
  descripcion TEXT, precio_unitario NUMERIC(12,2) NOT NULL, categoria TEXT NOT NULL
);
INSERT INTO productos_catalogo (codigo_barras, nombre, descripcion, precio_unitario, categoria)
SELECT 'BOL-' || lpad(g::text, 5, '0'), 'Producto ' || g, 'Descripción de producto ' || g,
  round((10 + random() * 490)::numeric, 2), (ARRAY['Alimentos','Bebidas','Higiene','Agro','Retail','Minería'])[1 + (g % 6)]
FROM generate_series(1, 500) AS g;

CREATE TABLE clientes_datos_generales (
  id_cliente INT PRIMARY KEY, nit_ci TEXT NOT NULL, razon_social TEXT NOT NULL,
  telefono TEXT, direccion TEXT, departamento_id TEXT NOT NULL CHECK (departamento_id IN ('TJ','CH'))
);
INSERT INTO clientes_datos_generales
SELECT g, 'NIT-' || g, 'Cliente Sur ' || g, '4' || lpad(g::text,7,'0'), 'Dirección Sur ' || g,
  CASE WHEN g % 2 = 0 THEN 'TJ' ELSE 'CH' END
FROM generate_series(7201, 8400) AS g;

CREATE TABLE ventas (
  id_venta BIGSERIAL PRIMARY KEY, fecha_hora TIMESTAMP NOT NULL DEFAULT now(),
  departamento_id TEXT NOT NULL CHECK (departamento_id IN ('TJ','CH')), id_cliente INT NOT NULL,
  id_empleado INT NOT NULL, total_bs NUMERIC(14,2) NOT NULL
);
CREATE TABLE detalle_venta (
  id_detalle BIGSERIAL PRIMARY KEY, id_venta BIGINT NOT NULL, id_producto INT NOT NULL,
  cantidad INT NOT NULL, precio_aplicado NUMERIC(12,2) NOT NULL, subtotal NUMERIC(14,2) NOT NULL
);
INSERT INTO ventas (fecha_hora, departamento_id, id_cliente, id_empleado, total_bs)
SELECT now() - (g || ' minutes')::interval, CASE WHEN g % 2 = 0 THEN 'TJ' ELSE 'CH' END,
  7201 + (g % 1200), 400 + (g % 40), round((20 + random()*800)::numeric,2)
FROM generate_series(1, 6000) AS g;
INSERT INTO detalle_venta (id_venta, id_producto, cantidad, precio_aplicado, subtotal)
SELECT id_venta, 1 + (id_venta % 500), 1 + (id_venta % 8), 48, (1 + (id_venta % 8)) * 48 FROM ventas;

CREATE TABLE almacenes (id_almacen SERIAL PRIMARY KEY, nombre_almacen TEXT NOT NULL, departamento_id TEXT NOT NULL, direccion TEXT);
INSERT INTO almacenes (nombre_almacen, departamento_id, direccion) VALUES ('Almacén TJ','TJ','Tarija'), ('Almacén CH','CH','Sucre');
CREATE TABLE inventario (
  id_almacen INT NOT NULL REFERENCES almacenes(id_almacen), id_producto INT NOT NULL,
  stock_actual INT NOT NULL, stock_minimo INT NOT NULL DEFAULT 10, PRIMARY KEY (id_almacen, id_producto)
);
INSERT INTO inventario SELECT 1, id_producto, 50 + (id_producto % 90) FROM productos_catalogo;
CREATE TABLE operaciones_log (id BIGSERIAL PRIMARY KEY, tipo TEXT NOT NULL, detalle JSONB, creado_en TIMESTAMP NOT NULL DEFAULT now());
CREATE OR REPLACE VIEW dashboard_resumen AS
SELECT (SELECT count(*) FROM ventas) AS ventas, (SELECT count(*) FROM clientes_datos_generales) AS clientes_publicos, (SELECT coalesce(sum(stock_actual),0) FROM inventario) AS stock;
