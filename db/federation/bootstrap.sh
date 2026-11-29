#!/bin/sh
set -e
export PGPASSWORD="${POSTGRES_PASSWORD:-bolivia}"
U="${POSTGRES_USER:-bolivia}"

echo "== Esperando N1 y nodos remotos =="
for host in db_n1 db_n2 db_n3 db_n4 db_n5 db_n6; do
  until pg_isready -h "$host" -U "$U" >/dev/null 2>&1; do sleep 1; done
done

echo "== Aplicando vistas globales/distribuidas en N1 =="
psql -h db_n1 -U "$U" -d n1_lp -v ON_ERROR_STOP=1 -f /federation/01-global-views.sql
echo "== Federación FDW/vistas globales lista =="