# Guion de sustentación — BoliviaDistribución (SGBDD)

Duración sugerida: 10–15 min. Objetivo: evidenciar cada criterio de la rúbrica.

## Antes de empezar (2 min antes)
```bash
cd <ruta>/DB_BOLIVIA
docker compose up -d
docker compose ps
curl http://localhost:8080/health
docker compose logs --tail=10 federation replication
```
Abrir:
- Dashboard: http://localhost:5173 (**Ctrl+F5**)
- Adminer: http://localhost:8081 (PostgreSQL, `bolivia`/`bolivia`, servidor `db_n1`, base `n1_lp`)

> Si es una entrega limpia/reproducible: `docker compose down -v && docker compose up --build -d`.

---

## 1) Diseño y fragmentación (≈3 min) — 25%
**Qué decir:** “Migramos de una BD centralizada a 6 nodos regionales. Fragmentamos por cercanía al dato y separamos datos sensibles”.

**Mostrar (Adminer en N1, o mencionar DDL):**
- `db/init/n1..n6/01-init.sql`: esquemas y reglas.
- `ventas`/`detalle_venta` fragmentadas horizontalmente por `departamento_id` (LP→N1, SC→N2, CB→N3, TJ/CH→N4, OR/PO→N5, BE/PA→N6).
- `inventario`/`almacenes` locales por nodo.
- **Fragmentación vertical**: `clientes_datos_generales` distribuido por nodo/depto; `clientes_financiero` **solo en N1** (auditoría/crédito).

**SQL rápido (Adminer):**
```sql
-- Conteo global (luego en transparencia)
SELECT count(*) FROM ventas_nacionales;
-- Financiero solo existe en N1
SELECT count(*) FROM clientes_financiero;
```
En N2 (cambiar servidor a `db_n2`, base `n2_sc`): mostrar que `clientes_financiero` no existe y que `ventas` solo tiene `SC`.

**Evidencia:** 50.000 ventas distribuidas (9000+18000+9000+6000+5000+3000). Ver `docs/MATRIZ_CRUD.md`.

---

## 2) Replicación de catálogo + consistencia (≈2 min) — apoya diseño/concurrencia
**Qué decir:** “`productos_catalogo` está replicado en los 6 nodos para lectura local. Las actualizaciones salen desde N1 por publicación/suscripción lógica asíncrona”.

**SQL en N1:**
```sql
UPDATE productos_catalogo
SET precio_unitario = precio_unitario + 1
WHERE id_producto = 1;
SELECT id_producto, precio_unitario FROM productos_catalogo WHERE id_producto = 1;
```
**Esperar 3–5 s, en N2 (o N4/N6):**
```sql
SELECT id_producto, precio_unitario FROM productos_catalogo WHERE id_producto = 1;
```
**Estado pub/sub:**
```sql
-- N1
SELECT * FROM pg_stat_replication;
-- N2
SELECT * FROM pg_stat_subscription;
```

---

## 3) Transparencia y consultas distribuidas (≈2 min) — 25%
**Qué decir:** “El analista en La Paz consulta una vista nacional sin conocer dónde están los fragmentos. La transparencia se implementa con `postgres_fdw` y vistas globales”.

**SQL en N1:**
```sql
SELECT * FROM ventas_nacionales ORDER BY fecha_hora DESC LIMIT 10;
SELECT nodo, count(*) AS ventas FROM ventas_nacionales GROUP BY nodo ORDER BY nodo;
```
**JOIN distribuido (ejemplo PDF — datos financieros en La Paz con ventas en Tarija):**
```sql
SELECT * FROM join_cliente_lapaz_ventas_tarija LIMIT 10;
```
**Qué decir:** “La consulta integra datos centralizados en N1 con ventas remotas del Nodo 4 sin que el usuario gestione la ubicación”.

---

## 4) Autonomía local ante fallo de red (≈2 min) — 25%
**Qué decir:** “Si un nodo regional pierde conectividad, los demás siguen operando”.

```bash
docker stop bd_n6_beni
```
**Mostrar dashboard:** N6 aparece desconectado; N1–N5 siguen activos. Pestaña **Bases de datos**: N6 no disponible, otros con datos.

**Restaurar:**
```bash
docker start bd_n6_beni
```
Esperar a que vuelva a verde/online.

---

## 5) 2PC / concurrencia y traspaso interdepartamental (≈3 min) — 25%
**Qué decir:** “El traspaso de inventario entre departamentos usa 2PC: el coordinador no confirma COMMIT si algún participante falla”.

**En dashboard (Panel → Laboratorio 2PC):**
1. Origen **N2 Santa Cruz**, destino **N3 Cochabamba** (o N6 cuando esté arriba), cantidad válida.
2. Ejecutar. Mostrar fases: **REQUEST → PREPARE → VALIDATE → READY → COMMIT → DONE**.
3. Explicar: `PREPARE TRANSACTION` bloquea/prepara; solo si todos están READY se hace `COMMIT PREPARED`; ante fallo, `ROLLBACK PREPARED`.

**Rollback por falla:**
```bash
docker stop bd_n6_beni
```
Intentar traspaso **N2 → N6**. Debe resultar **ABORT/ROLLBACK** (no éxito falso). Restaurar N6:
```bash
docker start bd_n6_beni
```

**Qué decir (caso PDF):** “Si Beni pierde conexión durante el traspaso, el coordinador aborta la transacción global y se revierte el preparado en Santa Cruz, preservando ACID”.

---

## 6) Cierre (≈1 min) — 20% demostración + 5% documentación
**Mostrar:**
- Mapa + estados en tiempo real + pestaña **Bases de datos** (fragmentos, financiero solo N1).
- `README.md` y `docs/`: Fase 1 arquitectura/ER/CRUD, Fase 2 despliegue, Fase 3 pruebas, cumplimiento PDF.

**Comando de respaldo:**
```bash
docker exec -it bd_n1_lapaz psql -U bolivia -d n1_lp -c "SELECT * FROM dashboard_resumen;"
```

---

## Respuestas típicas
- **¿Por qué FDW y no solo simulación?** Proporciona transparencia real: `ventas_nacionales` consulta nodos remotos desde N1.
- **¿La replicación es asíncrona?** Sí: logical replication pub/sub; la actualización se propaga tras commit en N1 (consistencia eventual para réplicas).
- **¿Qué pasa si cae un nodo a mitad del 2PC?** El coordinador no recibe READY/confirmación válida, aborta y ejecuta rollback de transacciones preparadas cuando aplica.
- **¿Dónde está el dato financiero?** `clientes_financiero` solo en N1 por fragmentación vertical (seguridad/auditoría).