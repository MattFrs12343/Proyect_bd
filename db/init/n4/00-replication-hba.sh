#!/bin/sh
set -e
# Permite conexiones de replicación/publicación-suscripción desde la red Docker.
echo "host replication all all scram-sha-256" >> "$PGDATA/pg_hba.conf"
echo "host all all all scram-sha-256" >> "$PGDATA/pg_hba.conf"