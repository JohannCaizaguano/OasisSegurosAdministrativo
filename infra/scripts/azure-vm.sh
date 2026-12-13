#!/usr/bin/env bash
# Enciende, apaga y consulta la VM de Azure del SRPP sin dejarla encendida por olvido.
#
# Uso (desde la laptop del autor, no desde el VPS):
#   AZ_RG=oasis-pruebas AZ_VM=oasis-vps ./azure-vm.sh up
#   AZ_RG=oasis-pruebas AZ_VM=oasis-vps ./azure-vm.sh down
#   AZ_RG=oasis-pruebas AZ_VM=oasis-vps ./azure-vm.sh status
#   AZ_RG=oasis-pruebas AZ_VM=oasis-vps ./azure-vm.sh auto-off 23:00
#   AZ_RG=oasis-pruebas AZ_VM=oasis-vps ./azure-vm.sh auto-off --off
#
# Variables opcionales:
#   HEALTH_URL   URL de salud a esperar tras `up` (p. ej. https://mi-dominio/api/v1/health)
#   ESPERA_S     segundos máximos de espera (por defecto 180)
#
# Requisitos: Azure CLI (`az`) instalado e `az login` hecho. La IP pública debe ser estática.
set -Eeuo pipefail

RG="${AZ_RG:-RG-SRPP-OASIS}"
VM="${AZ_VM:-OasisServer}"
HEALTH_URL="${HEALTH_URL:-}"
ESPERA_S="${ESPERA_S:-180}"

uso() {
  sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'
  exit "${1:-1}"
}

log() { printf '[azure-vm %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }
fallar() { printf '[azure-vm ERROR] %s\n' "$*" >&2; exit 1; }

exigir_config() {
  [[ -n "${RG}" && -n "${VM}" ]] || fallar "Define AZ_RG y AZ_VM (por ejemplo: AZ_RG=oasis-pruebas AZ_VM=oasis-vps $0 $1)"
  command -v az >/dev/null 2>&1 || fallar "Falta Azure CLI. Instálalo o ejecútalo desde una máquina que lo tenga."
  az account show >/dev/null 2>&1 || fallar "Sin sesión de Azure. Ejecuta: az login"
}

estado_energia() {
  az vm get-instance-view -g "${RG}" -n "${VM}" \
    --query "instanceView.statuses[?starts_with(code, 'PowerState/')].code | [0]" -o tsv 2>/dev/null
}

ip_publica() {
  az vm list-ip-addresses -g "${RG}" -n "${VM}" \
    --query "[0].virtualMachine.network.publicIpAddresses[0].ipAddress" -o tsv 2>/dev/null
}

esperar_estado() {
  local objetivo="$1" limite="$2" transcurrido=0 actual
  while (( transcurrido < limite )); do
    actual="$(estado_energia || true)"
    [[ "${actual}" == "${objetivo}" ]] && return 0
    sleep 5
    transcurrido=$(( transcurrido + 5 ))
  done
  return 1
}

comprobar_ip_estatica() {
  local nombre_ip metodo
  nombre_ip="$(az vm list-ip-addresses -g "${RG}" -n "${VM}" \
    --query "[0].virtualMachine.network.publicIpAddresses[0].name" -o tsv 2>/dev/null || true)"
  [[ -n "${nombre_ip}" ]] || return 0
  metodo="$(az network public-ip show -g "${RG}" -n "${nombre_ip}" \
    --query publicIPAllocationMethod -o tsv 2>/dev/null || true)"
  if [[ "${metodo}" != "Static" ]]; then
    log "AVISO: la IP '${nombre_ip}' es ${metodo:-desconocida}; al encender puede cambiar y romper el dominio/TLS."
  fi
}

case "${1:-}" in
  up)
    exigir_config up
    estado="$(estado_energia || true)"
    if [[ "${estado}" == "PowerState/running" ]]; then
      log "La VM ya está encendida."
    else
      log "Encendiendo ${RG}/${VM}…"
      az vm start -g "${RG}" -n "${VM}" -o none
      esperar_estado "PowerState/running" "${ESPERA_S}" \
        || fallar "La VM no llegó a 'running' en ${ESPERA_S}s."
    fi
    ip="$(ip_publica || true)"
    [[ -n "${ip}" ]] && log "IP pública: ${ip}"
    comprobar_ip_estatica
    if [[ -n "${HEALTH_URL}" ]]; then
      log "Esperando ${HEALTH_URL}…"
      transcurrido=0
      until curl -fsS --max-time 5 "${HEALTH_URL}" >/dev/null 2>&1; do
        (( transcurrido >= ESPERA_S )) && fallar "La app no respondió en ${ESPERA_S}s. Revisa: ssh oasis@${ip} 'docker compose -f /opt/oasis/compose.prod.yaml ps'"
        sleep 5
        transcurrido=$(( transcurrido + 5 ))
      done
      log "App saludable."
    fi
    log "Lista. El stack arranca solo (Docker + restart: unless-stopped)."
    ;;
  down)
    exigir_config down
    estado="$(estado_energia || true)"
    if [[ "${estado}" == "PowerState/deallocated" ]]; then
      log "La VM ya está apagada y liberada."
      exit 0
    fi
    log "Apagando y liberando ${RG}/${VM} (deallocate)…"
    az vm deallocate -g "${RG}" -n "${VM}" -o none
    esperar_estado "PowerState/deallocated" "${ESPERA_S}" \
      || fallar "No se confirmó 'deallocated' en ${ESPERA_S}s."
    log "Apagada. Solo quedan disco e IP facturando."
    ;;
  status)
    exigir_config status
    log "Estado: $(estado_energia || echo desconocido)"
    log "IP pública: $(ip_publica || echo '-')"
    comprobar_ip_estatica
    ;;
  auto-off)
    exigir_config auto-off
    if [[ "${2:-}" == "--off" ]]; then
      az vm auto-shutdown -g "${RG}" -n "${VM}" --off -o none
      log "Apagado automático desactivado."
      exit 0
    fi
    hora="${2:-23:00}"
    az vm auto-shutdown -g "${RG}" -n "${VM}" \
      --time "${hora//:/}" --timezone "SA Pacific Standard Time" -o none
    log "Apagado automático diario a las ${hora} (hora de Ecuador)."
    ;;
  *)
    uso 1
    ;;
esac
