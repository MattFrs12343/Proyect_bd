#!/bin/sh
set -e
export PGPASSWORD="${POSTGRES_PASSWORD:-bolivia}"
U="${POSTGRES_USER:-bolivia}"

echo "== Publicación en N1 =="
until pg_isready -h db_n1 -U "$U" -d n1_lp >/dev/null 2>&1; do sleep 1; done
psql -h db_n1 -U "$U" -d n1_lp -v ON_ERROR_STOP=1 -f /replication/01-publication.sql

for spec in "db_n2 n2_sc n2" "db_n3 n3_cb n3" "db_n4 n4_tj n4" "db_n5 n5_or n5" "db_n6 n6_be n6"; do
  host=$(echo "$spec" | awk '{print $1}')
  db=$(echo "$spec" | awk '{print $2}')
  tag=$(echo "$spec" | awk '{print $3}')
  sub="catalogo_sub_${tag}"
  slot="catalogo_slot_${tag}"
  echo "== Suscripción catálogo en $host/$db ($sub) =="
  until pg_isready -h "$host" -U "$U" -d "$db" >/dev/null 2>&1; do sleep 1; done
  exists=$(psql -h "$host" -U "$U" -d "$db" -tAc "SELECT 1 FROM pg_subscription WHERE subname='${sub}'" || true)
  if [ "$exists" != "1" ]; then
    # Asegura que no queden slots huérfanos con ese nombre en el publicador.
    psql -h db_n1 -U "$U" -d n1_lp -v ON_ERROR_STOP=0 -c "SELECT pg_drop_replication_slot('${slot}') WHERE EXISTS (SELECT 1 FROM pg_replication_slots WHERE slot_name='${slot}' AND active=false);" >/dev/null 2>&1 || true
    psql -h "$host" -U "$U" -d "$db" -v ON_ERROR_STOP=1 -c "CREATE SUBSCRIPTION ${sub} CONNECTION 'host=db_n1 port=5432 dbname=n1_lp user=bolivia password=bolivia application_name=${sub}' PUBLICATION catalogo_pub WITH (copy_data = false, create_slot = true, slot_name = '${slot}', enabled = true, connect = true);"
  else
    echo "  ya existe"
  fi
done

echo "== Replicación pub/sub configurada =="