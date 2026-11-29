# Cumplimiento del PDF — BoliviaDistribución SGBDD

| Requisito | Estado | Evidencia |
|---|---|---|
| 6 nodos con roles/topología | Cumple | `docker-compose.yml`, `backend/src/index.js`, `frontend/src/data/nodes.ts` |
| Fragmentación horizontal `VENTAS`/`DETALLE_VENTA` por `departamento_id` | Cumple | `db/init/n1..n6/01-init.sql`, 50.000 ventas distribuidas |
| Fragmentación horizontal `INVENTARIO` por almacén/departamento | Cumple | `almacenes`/`inventario` locales por nodo |
| Fragmentación vertical `CLIENTES` (público local, financiero solo N1) | Cumple | `clientes_datos_generales` por nodo/depto; `clientes_financiero` solo en N1 |
| Replicación total `PRODUCTOS_CATALOGO` | Cumple | Tabla presente en los 6 nodos |
| Actualización catálogo por publicación/suscripción asíncrona desde N1 | Cumple | `wal_level=logical`, `db/replication/*`, `catalogo_pub`/`catalogo_sub` |
| Transparencia con vistas distribuidas (`SELECT * FROM Ventas_Nacionales`) | Cumple | `db/federation/01-global-views.sql`, vista `ventas_nacionales` en N1 |
| JOIN distribuido (cliente La Paz con ventas Tarija) | Cumple | `join_cliente_lapaz_ventas_tarija` (FDW N1→N4) |
| Traspaso interdepartamental con 2PC/ACID | Cumple | `backend/src/index.js` (`PREPARE/COMMIT/ROLLBACK PREPARED`), UI 2PC |
| Rollback si N6 cae durante traspaso | Cumple (lógica) / demostrar | Backend aborta ante fallo; prueba en `docs/FASE3_PRUEBAS.md` |
| Autonomía local ante caída de red | Cumple | Nodos independientes, simulación `docker stop/start` |
| Carga >= 50.000 ventas | Cumple | 9000+18000+9000+6000+5000+3000 |
| Fase 1: arquitectura, ER, fragmentos, CRUD, justificación | Cumple | `docs/FASE1_ARQUITECTURA.md`, `docs/MATRIZ_CRUD.md` |
| Fase 2: despliegue contenedores, scripts DDL/DML, réplicas, carga | Cumple | Compose + `db/init` + `db/federation` + `db/replication` |
| Fase 3: vistas/JOIN distribuidos, pruebas de fallo, consistencia catálogo | Cumple | `docs/FASE3_PRUEBAS.md`, bootstraps, backend/UI |
| Documentación técnica | Cumple | `README.md`, `docs/*` |

## Despliegue limpio obligatorio para activar 100%
```bash
docker compose down -v
docker compose up --build -d
```