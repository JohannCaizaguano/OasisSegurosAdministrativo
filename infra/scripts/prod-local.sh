#!/usr/bin/env bash
# Ensayo local del stack endurecido de producción (HT-05).
# Construye las 3 imágenes locales, levanta `compose.prod.yaml` + `compose.prod.local.yaml`,
# verifica endurecimiento, permisos de BD/Redis, aislamiento de secretos y humo HTTP, y limpia.
set -Eeuo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PROYECTO="oasis-prod-local-$$"
ENV_LOCAL="${RAIZ}/.env.prod.local"
ENV_WORKER="${RAIZ}/.env.worker.prod.local"

log() {
  printf '[prod-local %s] %s\n' "$(date -u +%H:%M:%S)" "$*"
}

fallar() {
  printf '[prod-local ERROR] %s\n' "$*" >&2
  exit 1
}

limpieza() {
  local codigo=$?
  log "Limpiando contenedores, volúmenes y archivos temporales..."
  if [[ -f "${ENV_LOCAL}" ]]; then
    docker compose -p "${PROYECTO}" --env-file "${ENV_LOCAL}" \
      -f "${RAIZ}/compose.prod.yaml" -f "${RAIZ}/compose.prod.local.yaml" \
      down -v --remove-orphans >/dev/null 2>&1 || true
  fi
  rm -f "${ENV_LOCAL}" "${ENV_WORKER}"
  if [[ "${codigo}" -eq 0 ]]; then
    log "Verificación completa en verde."
  else
    printf '[prod-local] Terminó con error (código %d).\n' "${codigo}" >&2
  fi
}
trap limpieza EXIT

for herramienta in docker curl openssl tar; do
  command -v "${herramienta}" >/dev/null 2>&1 || fallar "Falta la herramienta requerida: ${herramienta}"
done

cd "${RAIZ}"

log "1/8 Construyendo imágenes locales (api, migrator, web)..."
docker build -f apps/api/Dockerfile --target runtime -t oasis-api:local .
docker build -f apps/api/Dockerfile --target migrator -t oasis-api-migrator:local .
docker build -f apps/web/Dockerfile --target runtime -t oasis-web:local .

log "2/8 Generando secretos temporales en .env.prod.local y .env.worker.prod.local..."
PG_PASS="$(openssl rand -hex 24)"
APP_PASS="$(openssl rand -hex 24)"
REDIS_PASS="$(openssl rand -hex 24)"
JWT_ACCESS="$(openssl rand -hex 32)"
JWT_REFRESH="$(openssl rand -hex 32)"

install -m 600 /dev/null "${ENV_LOCAL}"
cat > "${ENV_LOCAL}" <<EOF
NODE_ENV=production
PORT=3000
LOG_LEVEL=info
LOG_PRETTY=false
DOMAIN=localhost
POSTGRES_USER=oasis_migrator
POSTGRES_PASSWORD=${PG_PASS}
POSTGRES_DB=oasis
OASIS_APP_PASSWORD=${APP_PASS}
DATABASE_URL=postgresql://oasis_app:${APP_PASS}@postgres:5432/oasis?schema=public
MIGRATION_DATABASE_URL=postgresql://oasis_migrator:${PG_PASS}@postgres:5432/oasis?schema=public
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=${REDIS_PASS}
JWT_ACCESS_SECRET=${JWT_ACCESS}
JWT_REFRESH_SECRET=${JWT_REFRESH}
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=7d
CHAIN_ID=31337
RPC_URL=http://hardhat-node:8545
MAX_FEE_PER_GAS_GWEI=50
EXPLORER_BASE_URL=https://amoy.polygonscan.com
OASIS_API_IMAGE=oasis-api
OASIS_MIGRATOR_IMAGE=oasis-api-migrator
OASIS_WEB_IMAGE=oasis-web
OASIS_TAG=local
EOF

install -m 600 /dev/null "${ENV_WORKER}"
cat > "${ENV_WORKER}" <<EOF
# Clave pública de prueba de la cuenta #1 de Hardhat (solo ensayo local).
OPERATOR_PRIVATE_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
UMBRAL_SALDO_OPERADORA_POL=0.5
SMTP_HOST=smtp.oasis.local
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_FROM="Oasis Seguros <no-responder@oasis.local>"
APP_PUBLIC_URL=https://oasis.local
EOF

COMPOSE=(docker compose -p "${PROYECTO}" --env-file "${ENV_LOCAL}" -f compose.prod.yaml -f compose.prod.local.yaml)

log "3/8 Levantando el stack endurecido..."
"${COMPOSE[@]}" up -d

log "Esperando a que postgres, redis, api y web respondan..."
for intento in $(seq 1 24); do
  if curl -kfsS https://localhost/api/v1/health | grep -q '"status":"ok"'; then
    log "Health OK en el intento ${intento}."
    break
  fi
  if [[ "${intento}" -eq 24 ]]; then
    "${COMPOSE[@]}" logs --tail=60
    fallar "El API no respondió sano en https://localhost/api/v1/health"
  fi
  sleep 5
done

log "4/8 Comprobando endurecimiento con docker inspect (no-root, ReadonlyRootfs, CapDrop)..."
for servicio in postgres redis api worker web; do
  cid="$("${COMPOSE[@]}" ps -q "${servicio}")"
  [[ -n "${cid}" ]] || fallar "No se encontró el contenedor del servicio ${servicio}"

  usuario="$(docker inspect -f '{{.Config.User}}' "${cid}")"
  if [[ -z "${usuario}" || "${usuario}" == "0" || "${usuario}" == "0:0" || "${usuario}" == "root" ]]; then
    fallar "El servicio ${servicio} corre como root (User='${usuario}')"
  fi

  solo_lectura="$(docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' "${cid}")"
  [[ "${solo_lectura}" == "true" ]] || fallar "El servicio ${servicio} no tiene ReadonlyRootfs=true (${solo_lectura})"

  cap_drop="$(docker inspect -f '{{json .HostConfig.CapDrop}}' "${cid}")"
  [[ "${cap_drop}" == *'"ALL"'* ]] || fallar "El servicio ${servicio} no tiene CapDrop=[ALL] (${cap_drop})"

  log "  ${servicio}: User=${usuario}, ReadonlyRootfs=true, CapDrop=ALL"
done

log "5/8 Comprobando privilegios mínimos de oasis_app en PostgreSQL..."
if "${COMPOSE[@]}" exec -T -e "PGPASSWORD=${APP_PASS}" postgres \
  psql -U oasis_app -d oasis -v ON_ERROR_STOP=1 -c 'CREATE TABLE x (id int);' >/dev/null 2>&1; then
  fallar "oasis_app pudo ejecutar CREATE TABLE x() y no debería tener DDL"
fi
log "  oasis_app rechazó CREATE TABLE (OK)"

if "${COMPOSE[@]}" exec -T -e "PGPASSWORD=${APP_PASS}" postgres \
  psql -U oasis_app -d oasis -v ON_ERROR_STOP=1 -c 'DELETE FROM "pago" WHERE false;' >/dev/null 2>&1; then
  fallar "oasis_app pudo ejecutar DELETE FROM \"pago\" y no debería tener DELETE"
fi
log "  oasis_app rechazó DELETE FROM \"pago\" (OK)"

log "6/8 Comprobando autenticación de Redis y aislamiento de OPERATOR_PRIVATE_KEY..."
redis_sin_auth="$("${COMPOSE[@]}" exec -T -e REDISCLI_AUTH= redis redis-cli ping 2>&1 || true)"
if [[ "${redis_sin_auth}" != *"NOAUTH"* ]]; then
  fallar "redis-cli sin contraseña no devolvió NOAUTH (salida: ${redis_sin_auth})"
fi
log "  redis-cli sin contraseña devolvió NOAUTH (OK)"

api_cid="$("${COMPOSE[@]}" ps -q api)"
if docker inspect -f '{{json .Config.Env}}' "${api_cid}" | grep -q 'OPERATOR_PRIVATE_KEY'; then
  fallar "El contenedor api contiene OPERATOR_PRIVATE_KEY en su entorno"
fi
log "  api no contiene OPERATOR_PRIVATE_KEY (OK)"

log "7/8 Corriendo prueba de humo HTTP contra Caddy (/api/v1/health, /, /metrics y /api/v1/auth/login)..."
curl -kfsS https://localhost/api/v1/health | grep -q '"status":"ok"' \
  || fallar "Falló /api/v1/health"
curl -kfsS https://localhost/ | grep -qi '<!doctype html' \
  || fallar "Falló GET / (no devolvió HTML de la SPA)"

codigo_metrics="$(curl -ksS -o /dev/null -w '%{http_code}' https://localhost/metrics)"
[[ "${codigo_metrics}" == "404" ]] \
  || fallar "https://localhost/metrics debe devolver 404 por Caddy (devolvió ${codigo_metrics})"
log "  /metrics bloqueado por Caddy con 404 (OK)"

login_tmp="$(mktemp)"
codigo_login="$(curl -ksS -o "${login_tmp}" -w '%{http_code}' \
  -X POST https://localhost/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -H 'Origin: https://localhost' \
  -d '{"email":"humo@oasis.local","password":"NoValida.123"}')"
if [[ "${codigo_login}" != "401" && "${codigo_login}" != "200" ]]; then
  cuerpo_login="$(cat "${login_tmp}")"
  rm -f "${login_tmp}"
  fallar "POST /api/v1/auth/login devolvió código inesperado ${codigo_login}: ${cuerpo_login}"
fi
grep -qE '"(statusCode|accessToken)"' "${login_tmp}" \
  || { cuerpo_login="$(cat "${login_tmp}")"; rm -f "${login_tmp}"; fallar "Respuesta inesperada en login: ${cuerpo_login}"; }
rm -f "${login_tmp}"
log "  POST /api/v1/auth/login respondió JSON estructurado (${codigo_login}, OK)"
log "  Humo HTTP OK"

log "8/8 Comprobando el respaldo del volumen archivos (sin restic)..."
montaje="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/oasis/archivos"}}{{.Type}}{{end}}{{end}}' "${api_cid}")"
[[ "${montaje}" == "volume" ]] \
  || fallar "/var/lib/oasis/archivos no está montado como volumen en api (tipo: '${montaje:-ninguno}')"

"${COMPOSE[@]}" exec -T api sh -c 'printf "prueba respaldo archivos\n" > /var/lib/oasis/archivos/prueba-respaldo.txt'
listado="$("${COMPOSE[@]}" exec -T api tar -C /var/lib/oasis/archivos -cf - . | tar -tf -)"
grep -q 'prueba-respaldo.txt' <<<"${listado}" \
  || fallar "El pipeline tar del volumen no devolvió prueba-respaldo.txt (listado: ${listado})"
log "  archivos-data montado como volumen y legible por el pipeline tar (OK)"
