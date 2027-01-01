#!/usr/bin/env bash
# Ejecuta OWASP ZAP baseline (contenedor efímero) contra una URL objetivo (HT-08, D8/T9).
# Uso: bash infra/scripts/zap-baseline.sh [URL_OBJETIVO]
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TARGET="${1:-http://host.docker.internal:8080}"
REGLAS_TSV="${RAIZ}/infra/zap/reglas.tsv"
IMAGEN_ZAP="ghcr.io/zaproxy/zaproxy:stable"

if [[ ! "${TARGET}" =~ ^https?://[^[:space:]]+$ ]]; then
  printf '[zap ERROR] URL objetivo inválida: %s\n' "${TARGET}" >&2
  exit 2
fi

if ! command -v docker >/dev/null 2>&1; then
  printf '[zap ERROR] Falta la herramienta requerida: docker\n' >&2
  exit 127
fi

if [[ ! -f "${REGLAS_TSV}" ]]; then
  printf '[zap ERROR] No se encontró el archivo de reglas: %s\n' "${REGLAS_TSV}" >&2
  exit 1
fi

REPORT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/oasis-zap-XXXXXX")"
# El contenedor zap (UID 1000) necesita escribir los informes en el directorio montado.
chmod 0777 "${REPORT_DIR}"

printf '[zap] Ejecutando %s contra %s...\n' "${IMAGEN_ZAP}" "${TARGET}"
EXIT_CODE=0
docker run --rm \
  --add-host=host.docker.internal:host-gateway \
  -v "${REPORT_DIR}:/zap/wrk:rw" \
  -v "${REGLAS_TSV}:/zap/wrk/reglas.tsv:ro" \
  "${IMAGEN_ZAP}" \
  zap-baseline.py -t "${TARGET}" -c reglas.tsv -r report.html -w report.md \
  || EXIT_CODE=$?

printf '[zap] Informe HTML: %s/report.html\n' "${REPORT_DIR}"
printf '[zap] Informe Markdown: %s/report.md\n' "${REPORT_DIR}"
printf '[zap] Código de salida: %d\n' "${EXIT_CODE}"
exit "${EXIT_CODE}"
