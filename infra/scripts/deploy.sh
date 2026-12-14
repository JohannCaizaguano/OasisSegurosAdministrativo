#!/usr/bin/env bash
# Despliegue en el VPS con migración, privilegio mínimo de `cuota`, monitoreo,
# prueba de humo y reversión automática a la etiqueta anterior ante cualquier fallo (HT-06).
# Uso: ./deploy.sh <tag>
set -Eeuo pipefail

TAG="${1:?Uso: deploy.sh <tag de las imágenes>}"
COMPOSE_DIR="${COMPOSE_DIR:-/opt/oasis}"
ENV_FILE="${ENV_FILE:-/opt/oasis/.env.prod}"

if [[ ! "${TAG}" =~ ^[A-Za-z0-9._-]+$ ]]; then
  printf '[deploy ERROR] Etiqueta inválida: %s (solo se permiten A-Z, a-z, 0-9, ., _, -)\n' "${TAG}" >&2
  exit 1
fi

log() {
  printf '[deploy %s] %s\n' "$(date -u +%H:%M:%S)" "$*"
}

fijar_tag() {
  local etiqueta="$1"
  if grep -q '^OASIS_TAG=' "${ENV_FILE}"; then
    sed -i "s/^OASIS_TAG=.*/OASIS_TAG=${etiqueta}/" "${ENV_FILE}"
  else
    printf 'OASIS_TAG=%s\n' "${etiqueta}" >> "${ENV_FILE}"
  fi
}

cd "${COMPOSE_DIR}"
[[ -f "${ENV_FILE}" ]] || { printf '[deploy ERROR] Falta %s\n' "${ENV_FILE}" >&2; exit 1; }

COMPOSE_PROD=(docker compose --env-file "${ENV_FILE}" -f compose.prod.yaml)
if [[ -f compose.azure.yaml ]]; then
  COMPOSE_PROD+=(-f compose.azure.yaml)
fi
COMPOSE_FULL=("${COMPOSE_PROD[@]}" -f compose.monitoring.yaml)

TAG_ANTERIOR="$(grep '^OASIS_TAG=' "${ENV_FILE}" | head -n 1 | cut -d= -f2- || true)"
TAG_MODIFICADO=false
REVIRTIENDO=false

revertir_al_fallar() {
  local codigo=$?
  if [[ "${codigo}" -eq 0 || "${REVIRTIENDO}" == "true" ]]; then
    return "${codigo}"
  fi
  REVIRTIENDO=true
  printf '[deploy ERROR] El despliegue falló para OASIS_TAG=%s (código %d).\n' "${TAG}" "${codigo}" >&2
  if [[ "${TAG_MODIFICADO}" == "true" && -n "${TAG_ANTERIOR}" && "${TAG_ANTERIOR}" != "${TAG}" ]]; then
    log "Revirtiendo automáticamente a OASIS_TAG=${TAG_ANTERIOR}..."
    fijar_tag "${TAG_ANTERIOR}"
    "${COMPOSE_FULL[@]}" up -d || true
    log "Reversión aplicada a ${TAG_ANTERIOR}. Revise los logs con: docker compose --env-file ${ENV_FILE} -f compose.prod.yaml logs --tail=100"
  else
    printf '[deploy ERROR] No hay etiqueta anterior distinta para revertir.\n' >&2
  fi
  exit "${codigo}"
}
trap revertir_al_fallar ERR

log "Fijando OASIS_TAG=${TAG} en ${ENV_FILE} (anterior: ${TAG_ANTERIOR:-ninguna})"
fijar_tag "${TAG}"
TAG_MODIFICADO=true

log "Descargando imágenes"
"${COMPOSE_FULL[@]}" pull

log "Aplicando migraciones de base de datos"
"${COMPOSE_PROD[@]}" run --rm migrate

log "Concediendo privilegio idempotente DELETE sobre cuota a oasis_app (ADR-020)"
"${COMPOSE_PROD[@]}" exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -c "GRANT DELETE ON TABLE cuota TO oasis_app;"'

log "Levantando stack de producción y monitoreo"
"${COMPOSE_FULL[@]}" up -d

DOMINIO="$(grep '^DOMAIN=' "${ENV_FILE}" | head -n 1 | cut -d= -f2-)"
[[ -n "${DOMINIO}" ]] || { printf '[deploy ERROR] DOMAIN no está definido en %s\n' "${ENV_FILE}" >&2; exit 1; }

log "Corriendo prueba de humo en https://${DOMINIO}/api/v1/health"
for intento in $(seq 1 12); do
  if curl -fsS "https://${DOMINIO}/api/v1/health" | grep -q '"status":"ok"'; then
    log "OK en el intento ${intento}"
    trap - ERR
    exit 0
  fi
  sleep 5
done

printf '[deploy ERROR] El smoke test no respondió OK tras 12 intentos.\n' >&2
false
