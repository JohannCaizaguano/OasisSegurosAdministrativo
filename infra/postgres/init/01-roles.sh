#!/usr/bin/env bash
# Inicialización de roles de PostgreSQL (HT-05): crea el usuario de aplicación
# `oasis_app` sin privilegios DDL ni DELETE general. Se ejecuta una sola vez al
# inicializar un volumen nuevo de PostgreSQL (`/docker-entrypoint-initdb.d`).
set -Eeuo pipefail

: "${POSTGRES_USER:?Falta POSTGRES_USER}"
: "${POSTGRES_DB:?Falta POSTGRES_DB}"
: "${OASIS_APP_PASSWORD:?Falta OASIS_APP_PASSWORD}"

psql -v ON_ERROR_STOP=1 \
  --username "${POSTGRES_USER}" \
  --dbname "${POSTGRES_DB}" \
  -v app_password="${OASIS_APP_PASSWORD}" \
  -v migrator_user="${POSTGRES_USER}" <<'SQL'
SELECT format('CREATE ROLE oasis_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'oasis_app')\gexec

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO oasis_app;

-- Privilegios para tablas y secuencias ya existentes (si las hubiera).
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO oasis_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO oasis_app;

-- Privilegios por defecto para las tablas y secuencias que cree el migrador.
SELECT format(
  'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE ON TABLES TO oasis_app',
  :'migrator_user'
)\gexec
SELECT format(
  'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO oasis_app',
  :'migrator_user'
)\gexec
SQL

printf '[init-roles] Rol oasis_app configurado en %s (sin DDL ni DELETE)\n' "${POSTGRES_DB}"
