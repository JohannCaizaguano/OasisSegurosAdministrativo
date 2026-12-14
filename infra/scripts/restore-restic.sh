#!/usr/bin/env bash
# Prueba de restauración de un respaldo restic en un contenedor PostgreSQL efímero (HT-06, ADR-026).
# Nunca toca la base de producción ni la de desarrollo.
# Uso: ./restore-restic.sh [snapshot_id]
set -Eeuo pipefail

SNAPSHOT="${1:-latest}"
COMPOSE_DIR="${COMPOSE_DIR:-/opt/oasis}"
ENV_FILE="${ENV_FILE:-/opt/oasis/.env.prod}"
RESTIC_ENV_FILE="${RESTIC_ENV_FILE:-/etc/oasis/restic.env}"
CONTENEDOR="oasis-restore-test-$$"
TABLAS=(usuario cliente aseguradora ramo poliza cuota pago recibo bitacora_auditoria)

log() {
  printf '[restore-restic %s] %s\n' "$(date -u +%H:%M:%S)" "$*"
}

fallar() {
  printf '[restore-restic ERROR] %s\n' "$*" >&2
  exit 1
}

limpieza() {
  docker rm -f "${CONTENEDOR}" >/dev/null 2>&1 || true
}
trap limpieza EXIT

for herramienta in docker restic stat; do
  command -v "${herramienta}" >/dev/null 2>&1 || fallar "Falta la herramienta requerida: ${herramienta}"
done

[[ -f "${RESTIC_ENV_FILE}" ]] || fallar "No existe el archivo de credenciales: ${RESTIC_ENV_FILE}"
PERMISOS="$(stat -c '%a' "${RESTIC_ENV_FILE}")"
[[ "${PERMISOS}" == "600" ]] || fallar "${RESTIC_ENV_FILE} debe tener permisos 600 (actual: ${PERMISOS})"

set -a
# shellcheck disable=SC1090
source "${RESTIC_ENV_FILE}"
set +a

: "${RESTIC_REPOSITORY:?Falta RESTIC_REPOSITORY en ${RESTIC_ENV_FILE}}"
: "${RESTIC_PASSWORD:?Falta RESTIC_PASSWORD en ${RESTIC_ENV_FILE}}"
: "${AWS_ACCESS_KEY_ID:?Falta AWS_ACCESS_KEY_ID en ${RESTIC_ENV_FILE}}"
: "${AWS_SECRET_ACCESS_KEY:?Falta AWS_SECRET_ACCESS_KEY en ${RESTIC_ENV_FILE}}"

ARCHIVO_DUMP="$(restic ls "${SNAPSHOT}" --tag oasis-db | grep -E '\.dump$' | head -n 1 || true)"
[[ -n "${ARCHIVO_DUMP}" ]] || fallar "No se encontró ningún archivo .dump en el snapshot '${SNAPSHOT}'"
log "Snapshot seleccionado: ${SNAPSHOT} (${ARCHIVO_DUMP})"

log "Levantando contenedor PostgreSQL efímero (${CONTENEDOR})..."
docker run -d --rm \
  --name "${CONTENEDOR}" \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=efimero \
  -e POSTGRES_DB=oasis_restore \
  postgres:17-alpine@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73 >/dev/null

for intento in $(seq 1 20); do
  if docker exec "${CONTENEDOR}" pg_isready -U postgres -d oasis_restore >/dev/null 2>&1; then
    break
  fi
  [[ "${intento}" -eq 20 ]] && fallar "El contenedor PostgreSQL efímero no arrancó a tiempo"
  sleep 1
done

log "Restaurando ${ARCHIVO_DUMP} en la base efímera..."
restic dump --tag oasis-db "${SNAPSHOT}" "${ARCHIVO_DUMP}" \
  | docker exec -i "${CONTENEDOR}" pg_restore -U postgres -d oasis_restore --no-owner --no-privileges --exit-on-error

log "Comparando conteos por tabla:"
printf '  %-22s %12s %12s\n' "Tabla" "Restaurado" "Actual"
printf '  %-22s %12s %12s\n' "----------------------" "------------" "------------"

HAY_PROD=false
if [[ -f "${COMPOSE_DIR}/compose.prod.yaml" && -f "${ENV_FILE}" ]] && \
   (cd "${COMPOSE_DIR}" && docker compose --env-file "${ENV_FILE}" -f compose.prod.yaml ps -q postgres | grep -q .); then
  HAY_PROD=true
fi

for tabla in "${TABLAS[@]}"; do
  conteo_restaurado="$(docker exec "${CONTENEDOR}" psql -U postgres -d oasis_restore -tAc "SELECT count(*) FROM \"${tabla}\";" 2>/dev/null || printf 'N/D')"
  if [[ "${HAY_PROD}" == "true" ]]; then
    conteo_actual="$(cd "${COMPOSE_DIR}" && docker compose --env-file "${ENV_FILE}" -f compose.prod.yaml exec -T postgres \
      sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -tAc 'SELECT count(*) FROM \"${tabla}\";'" 2>/dev/null || printf 'N/D')"
  else
    conteo_actual="-"
  fi
  printf '  %-22s %12s %12s\n' "${tabla}" "${conteo_restaurado}" "${conteo_actual}"
done

log "Restauración verificada correctamente en contenedor efímero."
