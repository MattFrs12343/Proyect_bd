# Fase 1 — Arquitectura y Modelado (SGBDD BoliviaDistribución)

## 1. Contexto
Migración desde arquitectura centralizada a un Sistema de Base de Datos Distribuida para 9 departamentos de Bolivia, garantizando autonomía operativa local, menor latencia en operaciones regionales y alta disponibilidad ante cortes de conectividad.

## 2. Topología de nodos

| Nodo | Departamento(s) | Rol | Operación predominante | DB Docker | Puerto host |
|---|---|---|---|---|---|
| N1 | La Paz (LP) | Nodo central administrativo y consolidación | Consultas ejecutivas, auditoría, facturación central | `n1_lp` | 54321 |
| N2 | Santa Cruz (SC) | Centro logístico agroindustria/retail | Alto volumen de ventas e inventario | `n2_sc` | 54322 |
| N3 | Cochabamba (CB) | Hub de distribución central y ensamblaje | Traspasos interdepartamentales | `n3_cb` | 54323 |
| N4 | Tarija (TJ), Chuquisaca (CH) | Sub-nodo Sur | Operaciones comerciales regionales y despacho | `n4_tj` | 54324 |
| N5 | Oruro (OR), Potosí (PO) | Sub-nodo Occidente/Minería | Importaciones, aduana interior, stock pesado | `n5_or` | 54325 |
| N6 | Beni (BE), Pando (PA) | Sub-nodo Oriente/Amazonía | Bajo ancho de banda, sincronización diferida | `n6_be` | 54326 |

## 3. Esquema global (entidades)
- `PRODUCTOS_CATALOGO(id_producto, codigo_barras, nombre, descripcion, precio_unitario, categoria)`
- `CLIENTES_DATOS_GENERALES(id_cliente, nit_ci, razon_social, telefono, direccion, departamento_id)`
- `CLIENTES_FINANCIERO(id_cliente, limite_credito, saldo_pendiente, calificacion_riesgo, estado_credito)` — sensible.
- `VENTAS(id_venta, fecha_hora, departamento_id, id_cliente, id_empleado, total_bs)`
- `DETALLE_VENTA(id_detalle, id_venta, id_producto, cantidad, precio_aplicado, subtotal)`
- `ALMACENES(id_almacen, nombre_almacen, departamento_id, direccion)`
- `INVENTARIO(id_almacen, id_producto, stock_actual, stock_minimo)`

Tablas auxiliares de operación: `departamentos`, `operaciones_log`.

## 4. DER global (Mermaid)

```mermaid
erDiagram
  DEPARTAMENTOS ||--o{ VENTAS : genera
  CLIENTES_DATOS_GENERALES ||--o{ VENTAS : compra
  CLIENTES_DATOS_GENERALES ||--o| CLIENTES_FINANCIERO : perfil_crediticio
  VENTAS ||--|{ DETALLE_VENTA : contiene
  PRODUCTOS_CATALOGO ||--o{ DETALLE_VENTA : referencia
  ALMACENES ||--o{ INVENTARIO : almacena
  PRODUCTOS_CATALOGO ||--o{ INVENTARIO : stock
```

## 5. Esquema fragmentado

### 5.1 Fragmentación horizontal (alto volumen local)
- **VENTAS / DETALLE_VENTA** por `departamento_id`:
  - `FV1 = σ_{departamento_id='LP'}(VENTAS)` → N1
  - `FV2 = σ_{departamento_id='SC'}(VENTAS)` → N2
  - `FV3 = σ_{departamento_id='CB'}(VENTAS)` → N3
  - `FV4 = σ_{departamento_id∈{'TJ','CH'}}(VENTAS)` → N4
  - `FV5 = σ_{departamento_id∈{'OR','PO'}}(VENTAS)` → N5
  - `FV6 = σ_{departamento_id∈{'BE','PA'}}(VENTAS)` → N6
- **INVENTARIO** derivado del almacén/departamento local: cada nodo gestiona el stock de sus almacenes.

### 5.2 Fragmentación vertical (seguridad/auditoría)
- **CLIENTES**:
  - `FC1` datos públicos/operativos: `clientes_datos_generales` fragmentado horizontalmente por `departamento_id` en N1–N6 (facturación local rápida).
  - `FC2` datos financieros/riesgo: `clientes_financiero` almacenado **exclusivamente en N1 (La Paz)**.

### 5.3 Replicación
- **PRODUCTOS_CATALOGO**: replicación total en los 6 nodos (lectura masiva, baja frecuencia de actualización).
- **Actualización**: publicación/suscripción lógica PostgreSQL desde N1 (`catalogo_pub` / `catalogo_sub`), propagación asíncrona de cambios. Carga inicial sincronizada para integridad operativa local.

## 6. Transparencia
En N1 se configuran servidores/tablas foráneas `postgres_fdw` hacia N2–N6 (servicio `federation`) y se crean vistas globales:
- `ventas_nacionales` — consolida ventas fragmentadas.
- `detalle_venta_nacional` — consolida detalle.
- `clientes_publicos_nacionales` — consolida clientes públicos.
- `join_cliente_lapaz_ventas_tarija` — ejemplo de JOIN distribuido (cliente/financiero en La Paz con ventas en Tarija/N4).

Consulta transparente:
```sql
SELECT * FROM ventas_nacionales;
```

## 7. Justificación
- **Horizontal**: reduce latencia y permite autonomía; ventas quedan cerca del origen.
- **Vertical**: protege datos financieros sensibles y centraliza auditoría/crédito.
- **Replicación de catálogo**: evita dependencia de red en cada venta.
- **FDW/vistas globales**: oculta localización al analista.
- **2PC**: garantiza atomicidad en traspasos interdepartamentales.