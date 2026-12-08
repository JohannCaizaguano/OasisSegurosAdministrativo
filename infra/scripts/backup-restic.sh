#!/usr/bin/env bash
# Respaldo diario cifrado de PostgreSQL y del volumen de archivos a Backblaze B2 (S3) con restic
# (HT-06, ADR-026). Flujo en streaming: pg_dump -Fc y tar -> restic backup --stdin (sin archivo
# temporal en disco).
# Uso:
#   ./backup-restic.sh           # respaldo diario + retención (--keep-daily 30 --prune)
#   ./backup-restic.sh --check   # verificación semanal de integridad (5% de datos)
set -Eeuo pipefail

COMPOSE_DIR="${COMPOSE_DIR:-/opt/oasis}"
ENV_FILE="${ENV_FILE:-/opt/oasis/.env.prod}"
RESTIC_ENV_FILE="${RESTIC_ENV_FILE:-/etc/oasis/restic.env}"
RETENCION_DIAS="${RETENCION_DIAS:-30}"
# Antigüedad máxima del último snapshot `oasis-archivos` que `--check` tolera (horas).
HORAS_RECIENTE="${HORAS_RECIENTE:-48}"
SOLO_CHECK=false

for arg in "$@"; do
  case "${arg}" in
    --check) SOLO_CHECK=true ;;
    -h|--help)
      printf 'Uso: %s [--check]\n' "$0"
      exit 0
      ;;
    *)
      printf '[backup-restic ERROR] Opción no reconocida: %s\n' "${arg}" >&2
      exit 1
      ;;
  esac
done

log() {
  printf '[backup-restic %s] %s\n' "$(date -u +%H:%M:%S)" "$*"
}

fallar() {
  printf '[backup-restic ERROR] %s\n' "$*" >&2
  exit 1
}

# Falla si `--check` no encuentra un snapshot del volumen de archivos dentro de HORAS_RECIENTE.
comprobar_snapshot_archivos() {
  local json marca segundos limite
  json="$(restic snapshots --tag oasis-archivos --latest 1 --json)"
  marca="$(printf '%s' "${json}" | sed -n 's/.*"time": *"\([^"]*\)".*/\1/p' | head -n 1)"
  [[ -n "${marca}" ]] || fallar "No hay ningún snapshot con la etiqueta oasis-archivos: el volumen /var/lib/oasis/archivos no se está respaldando"
  segundos="$(date -u -d "${marca}" +%s 2>/dev/null)" \
    || fallar "No se pudo interpretar la fecha del snapshot oasis-archivos más reciente: ${marca}"
  limite=$(( $(date -u +%s) - HORAS_RECIENTE * 3600 ))
  if [[ "${segundos}" -lt "${limite}" ]]; then
    fallar "El snapshot oasis-archivos más reciente es de ${marca}, con más de ${HORAS_RECIENTE} h; revise el timer oasis-backup"
  fi
  log "Snapshot oasis-archivos reciente: ${marca}."
}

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

if [[ "${SOLO_CHECK}" == "true" ]]; then
  log "Verificando integridad del repositorio (restic check --read-data-subset=5%)..."
  restic check --read-data-subset=5%
  comprobar_snapshot_archivos
  log "Verificación de integridad completada correctamente."
  exit 0
fi

cd "${COMPOSE_DIR}"

if ! restic snapshots >/dev/null 2>&1; then
  log "Repositorio restic no inicializado; inicializando..."
  restic init
fi

# Sin el api arriba no hay archivos que respaldar; se aborta antes del pg_dump para no dejar
# un respaldo a medias (la base sí quedaría respaldada y los archivos no).
if ! docker compose --env-file "${ENV_FILE}" -f compose.prod.yaml ps --status running -q api | grep -q .; then
  fallar "El servicio api no está en ejecución en ${COMPOSE_DIR}: no se puede respaldar /var/lib/oasis/archivos"
fi
docker compose --env-file "${ENV_FILE}" -f compose.prod.yaml exec -T api test -r /var/lib/oasis/archivos \
  || fallar "/var/lib/oasis/archivos no existe o no es legible dentro del contenedor api"

FECHA="$(date -u +%Y%m%dT%H%M%SZ)"
NOMBRE_DUMP="oasis-${FECHA}.dump"

log "Enviando respaldo de PostgreSQL en streaming (${NOMBRE_DUMP}) a ${RESTIC_REPOSITORY}..."
docker compose --env-file "${ENV_FILE}" -f compose.prod.yaml exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner' \
  | restic backup --stdin --stdin-filename "${NOMBRE_DUMP}" --tag oasis-db

log "Enviando respaldo del volumen de archivos en streaming (archivos.tar)..."
docker compose --env-file "${ENV_FILE}" -f compose.prod.yaml exec -T api \
  tar -C /var/lib/oasis/archivos -cf - . \
  | restic backup --stdin --stdin-filename archivos.tar --tag oasis-archivos

log "Aplicando política de retención (--keep-daily ${RETENCION_DIAS} --prune)..."
restic forget --tag oasis-db --keep-daily "${RETENCION_DIAS}" --prune
restic forget --tag oasis-archivos --keep-daily "${RETENCION_DIAS}" --prune

log "Respaldo completado correctamente."
