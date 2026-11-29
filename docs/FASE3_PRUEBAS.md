# Fase 3 — Lógica Distribuida y Pruebas

## 1. Transparencia y consultas distribuidas (N1)
Ejecutar en N1 (`n1_lp`, puerto 54321):

```sql
-- Transparencia: ventas nacionales sin conocer fragmentación.
SELECT * FROM ventas_nacionales ORDER BY fecha_hora DESC LIMIT 20;
SELECT nodo, count(*) FROM ventas_nacionales GROUP BY nodo ORDER BY nodo;

-- JOIN distribuido (ejemplo PDF): datos financieros en La Paz + ventas en Tarija/N4.
SELECT * FROM join_cliente_lapaz_ventas_tarija LIMIT 20;

-- Detalle global
SELECT count(*) FROM detalle_venta_nacional;
```

## 2. 2PC / traspaso interdepartamental (SC → Beni)
Desde la UI (Panel → Laboratorio 2PC): origen **N2 Santa Cruz**, destino **N6 Beni**, cantidad válida. Verificar fases: `REQUEST → PREPARE → VALIDATE → READY → COMMIT → DONE`.

Equivalencia técnica: backend usa `PREPARE TRANSACTION` / `COMMIT PREPARED` / `ROLLBACK PREPARED` (`backend/src/index.js`).

## 3. Simulación de fallo de red / autonomía local
```bash
docker stop bd_n6_beni
```
- La UI debe mostrar N6 desconectado.
- N1–N5 deben seguir operativos (consultas locales, snapshots de nodos activos).
- Iniciar 2PC hacia N6 debe abortar/rechazarse según disponibilidad.

Restaurar:
```bash
docker start bd_n6_beni
```

## 4. Rollback automático si Beni cae durante el traspaso
Prueba controlada:
1. Preparar traspaso N2→N6.
2. Detener N6 en el momento crítico de red/participante (o simular indisponibilidad).  
3. Verificar en UI/logs `ABORT/ROLLBACK` y que N2 no quede con inconsistencia de stock comprometido.

> Nota: el punto exacto “a mitad” depende de la ventana de red; el backend garantiza que ante fallo de participante no se confirma COMMIT global y se ejecuta rollback de prepared cuando aplica.

## 5. Consistencia de catálogo (actualización desde La Paz)
Publicación/suscripción: `catalogo_pub` (N1) → `catalogo_sub` (N2–N6), `copy_data=false` con datos iniciales sincronizados.

Actualizar en N1:
```sql
-- en n1_lp
UPDATE productos_catalogo
SET precio_unitario = precio_unitario + 1,
    descripcion = descripcion || ' [ACTUALIZADO N1]'
WHERE id_producto = 1;
```

Verificar propagación asíncrona (esperar unos segundos) en N2/N4/N6:
```sql
SELECT id_producto, precio_unitario, descripcion FROM productos_catalogo WHERE id_producto = 1;
```

Comprobar estado de replicación:
```sql
-- N1
SELECT * FROM pg_publication_tables;
SELECT * FROM pg_stat_replication;
-- N2-N6
SELECT * FROM pg_subscription;
SELECT * FROM pg_stat_subscription;
```

## 6. Evidencia sugerida para sustentación
- Capturas: dashboard con 6 nodos, 2PC COMMIT y 2PC ROLLBACK por nodo caído.
- Capturas/logs: `ventas_nacionales`, JOIN distribuido, `pg_stat_subscription`.
- Captura: catálogo antes/después de actualización en N1 y réplica en otro nodo.
- `docker compose ps` mostrando autonomía tras `docker stop bd_n6_beni`.