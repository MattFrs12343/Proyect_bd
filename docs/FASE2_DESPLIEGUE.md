# Fase 2 — Despliegue de Infraestructura y Datos

## Stack
- **Docker Compose** (`docker-compose.yml`): 6 × PostgreSQL 16, backend Node.js (WebSocket + 2PC), frontend React/Nginx, Adminer, bootstraps `federation` y `replication`.
- **Red**: `bddnet`.
- **Volúmenes**: `n1_data`..`n6_data`.

## Requisitos
- Docker Desktop / Docker Engine + Compose v2.

## Despliegue limpio (recomendado para 100% de requisitos)
Los cambios de `initdb` (HBA, scripts iniciales) solo aplican al crear volúmenes nuevos.
```bash
cd <ruta>/DB_BOLIVIA
docker compose down -v
docker compose up --build -d
```

## Servicios y puertos
| Servicio | Puerto | Uso |
|---|---|---|
| Frontend | http://localhost:5173 | Dashboard, mapa, 2PC, BD en tiempo real |
| Backend | http://localhost:8080 , WS `/ws` | Coordinación, snapshots, 2PC |
| Adminer | http://localhost:8081 | Administración SQL |
| N1–N6 | 54321–54326 | PostgreSQL por nodo |

## Credenciales
- Usuario: `bolivia`
- Password: `bolivia`
- DBs: `n1_lp`, `n2_sc`, `n3_cb`, `n4_tj`, `n5_or`, `n6_be`

## Scripts DDL/DML
- `db/init/n1/01-init.sql` … `n6/01-init.sql`: esquemas locales, fragmentación, replicación inicial de catálogo, carga de datos.
- `db/init/n*/00-replication-hba.sh`: regla HBA para replicación pub/sub.
- `db/federation/01-global-views.sql`: `postgres_fdw`, servidores foráneos, vistas globales.
- `db/replication/01-publication.sql`, `02-subscriptions.sql`: publicación/suscripción de `productos_catalogo`.

## Carga de datos
Ventas distribuidas (fragmentación horizontal): 9000 (LP) + 18000 (SC) + 9000 (CB) + 6000 (TJ/CH) + 5000 (OR/PO) + 3000 (BE/PA) = **50,000**. Además `detalle_venta`, catálogo (500), clientes, almacenes e inventario.

## Verificación rápida
```bash
docker compose ps
curl http://localhost:8080/health
docker compose logs --tail=50 federation replication
```

En N1 (Adminer/psql):
```sql
SELECT count(*) FROM ventas_nacionales;
SELECT * FROM join_cliente_lapaz_ventas_tarija LIMIT 10;
```