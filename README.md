# BoliviaDistribución — BD Distribuida (Docker)

Prototipo académico para **Proyecto de Bases de Datos Distribuidas**: 6 nodos
PostgreSQL, fragmentación, replicación por publicación/suscripción, transparencia
con vistas globales FDW, 2PC real y dashboard web en tiempo real.

> Documentación de cumplimiento del PDF: [`docs/CUMPLIMIENTO_PDF.md`](docs/CUMPLIMIENTO_PDF.md)

## Qué incluye

| Servicio | Puerto | Descripción |
|---|---|---|
| `frontend` | http://localhost:5173 | Dashboard (mapa, Panel, 2PC, pestaña Bases de datos). LIVE vía `/ws`. |
| `backend` | http://localhost:8080 | Health + WebSocket `/ws`. Snapshot, `db_preview`, coordinación 2PC. |
| `adminer` | http://localhost:8081 | Visualizador SQL. |
| `db_n1`..`db_n6` | 54321–54326 | PostgreSQL por nodo. |
| `federation` | — | Bootstrap one-shot: FDW + vistas globales en N1. |
| `replication` | — | Bootstrap one-shot: publicación N1 + suscripciones N2–N6. |

## Levantar todo (100% requisitos)

Para activar init scripts, FDW global, pub/sub y configuración de replicación, usa
despliegue limpio:

```bash
docker compose down -v
docker compose up --build -d
```

Los nodos inicializan esquemas y cargan datos (~50.000 ventas). Los servicios
`federation` y `replication` configuran vistas globales y suscripciones tras el
arranque saludable.

Verificación:
```bash
docker compose ps
docker compose logs --tail=20 federation replication
curl http://localhost:8080/health
```

## Visualizar las bases de datos

### Adminer (web)
1. Abre http://localhost:8081
2. Sistema: **PostgreSQL**
3. Usuario: `bolivia` — Contraseña: `bolivia`
4. Servidor/Base según el nodo:

| Nodo | Servidor (en Docker) | Servidor (desde host) | Base |
|---|---|---|---|
| N1 La Paz (coordinador) | `db_n1` | `localhost:54321` | `n1_lp` |
| N2 Santa Cruz | `db_n2` | `localhost:54322` | `n2_sc` |
| N3 Cochabamba | `db_n3` | `localhost:54323` | `n3_cb` |
| N4 Tarija/Chuquisaca | `db_n4` | `localhost:54324` | `n4_tj` |
| N5 Oruro/Potosí | `db_n5` | `localhost:54325` | `n5_or` |
| N6 Beni/Pando | `db_n6` | `localhost:54326` | `n6_be` |

### SQL rápido (psql)

```bash
docker exec -it bd_n1_lapaz psql -U bolivia -d n1_lp -c "SELECT * FROM dashboard_resumen;"
docker exec -it bd_n2_santacruz psql -U bolivia -d n2_sc -c "SELECT count(*) FROM ventas;"
docker exec -it bd_n1_lapaz psql -U bolivia -d n1_lp -c "SELECT * FROM clientes_financiero LIMIT 5;"
```

## Mapeo a los requisitos del PDF

- **Fragmentación horizontal**: `ventas`/`detalle_venta` por `departamento_id` (LP→N1, SC→N2, CB→N3, TJ/CH→N4, OR/PO→N5, BE/PA→N6). **50.000 ventas** distribuidas. `inventario` local por almacén/nodo.
- **Fragmentación vertical de clientes**: `clientes_datos_generales` fragmentado por `departamento_id` en N1–N6; `clientes_financiero` solo en **N1 La Paz**.
- **Replicación total de catálogo**: `productos_catalogo` en los 6 nodos. Actualización asíncrona por **publicación/suscripción lógica PostgreSQL** (`catalogo_pub` en N1, `catalogo_sub` en N2–N6).
- **Transparencia**: FDW en N1 + vistas globales. Ejemplo: `SELECT * FROM ventas_nacionales;`. JOIN distribuido: `join_cliente_lapaz_ventas_tarija`.
- **2PC/ACID**: backend coordina traspasos con `PREPARE TRANSACTION`, `COMMIT PREPARED`, `ROLLBACK PREPARED`; UI muestra fases.
- **Autonomía local / fallo**: `docker stop bd_n6_beni`; N6 cae, demás operan. 2PC hacia nodo caído aborta/rollback.

Detalles y pruebas: [`docs/FASE1_ARQUITECTURA.md`](docs/FASE1_ARQUITECTURA.md), [`docs/MATRIZ_CRUD.md`](docs/MATRIZ_CRUD.md), [`docs/FASE2_DESPLIEGUE.md`](docs/FASE2_DESPLIEGUE.md), [`docs/FASE3_PRUEBAS.md`](docs/FASE3_PRUEBAS.md).

## Pruebas clave (PDF Fase 3)

```sql
-- N1 (54321 / n1_lp): transparencia
SELECT * FROM ventas_nacionales LIMIT 10;
SELECT nodo, count(*) FROM ventas_nacionales GROUP BY nodo;

-- JOIN distribuido (cliente/financiero en La Paz con ventas en Tarija)
SELECT * FROM join_cliente_lapaz_ventas_tarija LIMIT 10;
```

Fallo de red/autonomía:
```bash
docker stop bd_n6_beni   # N6 cae, otros siguen
docker start bd_n6_beni
```

Consistencia de catálogo (pub/sub asíncrona desde N1): actualizar en N1 y verificar en otro nodo.
```sql
-- N1
UPDATE productos_catalogo SET precio_unitario = precio_unitario + 1 WHERE id_producto = 1;
-- N2/N4/N6 (esperar segundos)
SELECT id_producto, precio_unitario FROM productos_catalogo WHERE id_producto = 1;
```

Guía completa: [`docs/FASE3_PRUEBAS.md`](docs/FASE3_PRUEBAS.md).

## Desarrollo frontend (sin Docker)

```bash
cd frontend
npm install
npm run dev
```

Sin `VITE_WS_URL` arranca en **DEMO**. Para conectar al backend dockerizado:

```bash
VITE_WS_URL=ws://localhost:8080/ws npm run dev
```

## Estructura relevante

- `db/init/n1..n6/` — DDL/DML, fragmentación, datos de prueba.
- `db/federation/` — FDW y vistas globales (`ventas_nacionales`, JOIN distribuido).
- `db/replication/` — publicación/suscripción lógica del catálogo.
- `backend/` — WebSocket, snapshots, `db_preview`, 2PC.
- `frontend/` — React/TS/R3F, Panel, 2PC, Bases de datos en tiempo real.
- `docs/` — Fase 1-3, matriz CRUD, cumplimiento PDF.