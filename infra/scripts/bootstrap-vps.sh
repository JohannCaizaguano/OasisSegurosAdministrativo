#!/usr/bin/env bash
# Aprovisiona un VPS Ubuntu 24.04 (OVHcloud VPS-1) para Oasis Seguros (HT-06).
# Idempotente y con soporte `--dry-run`. Ejecutar como root:
#   bash bootstrap-vps.sh [--dry-run]
set -Eeuo pipefail

USUARIO_DEPLOY="${USUARIO_DEPLOY:-oasis}"
RUTA_APP="${RUTA_APP:-/opt/oasis}"
RUTA_ETC="/etc/oasis"
DRY_RUN=false

for arg in "$@"; do
  case "${arg}" in
    --dry-run) DRY_RUN=true ;;
    -h|--help)
      printf 'Uso: %s [--dry-run]\n' "$0"
      exit 0
      ;;
    *)
      printf '[bootstrap ERROR] Opción no reconocida: %s\n' "${arg}" >&2
      exit 1
      ;;
  esac
done

log() {
  printf '[bootstrap %s] %s\n' "$(date -u +%H:%M:%S)" "$*"
}

ejecutar() {
  if [[ "${DRY_RUN}" == "true" ]]; then
    printf '[dry-run] %s\n' "$*"
  else
    "$@"
  fi
}

escribir_archivo() {
  local destino="$1"
  local modo="$2"
  local contenido="$3"
  if [[ "${DRY_RUN}" == "true" ]]; then
    printf '[dry-run] Escribir %s (modo %s)\n' "${destino}" "${modo}"
    return 0
  fi
  printf '%s\n' "${contenido}" > "${destino}"
  chmod "${modo}" "${destino}"
}

if [[ "${DRY_RUN}" != "true" && "${EUID}" -ne 0 ]]; then
  printf '[bootstrap ERROR] Este script debe ejecutarse como root (o con --dry-run).\n' >&2
  exit 1
fi

log "== 1/7 Usuario ${USUARIO_DEPLOY}, claves SSH y endurecimiento sshd =="
if ! id "${USUARIO_DEPLOY}" >/dev/null 2>&1; then
  ejecutar adduser --disabled-password --gecos "" "${USUARIO_DEPLOY}"
fi
ejecutar usermod -aG sudo "${USUARIO_DEPLOY}"
ejecutar install -d -m 700 "/home/${USUARIO_DEPLOY}/.ssh"
if [[ "${DRY_RUN}" != "true" ]]; then
  chown "${USUARIO_DEPLOY}:${USUARIO_DEPLOY}" "/home/${USUARIO_DEPLOY}/.ssh"
fi

# Desactivar el login por contraseña sin una clave verificada deja al operador
# fuera del servidor y exige entrar por la consola del proveedor.
if [[ "${DRY_RUN}" != "true" && ! -s "/home/${USUARIO_DEPLOY}/.ssh/authorized_keys" ]]; then
  cat <<AVISO >&2

ERROR: /home/${USUARIO_DEPLOY}/.ssh/authorized_keys está vacío.

Copie su clave pública antes de continuar:
  ssh-copy-id -i ~/.ssh/id_ed25519.pub ${USUARIO_DEPLOY}@<IP_DEL_VPS>
o, desde otra sesión ya abierta como root:
  printf '%s\n' '<CLAVE_PUBLICA>' > /home/${USUARIO_DEPLOY}/.ssh/authorized_keys

Verifique que puede entrar con:
  ssh ${USUARIO_DEPLOY}@<IP_DEL_VPS> 'echo ok'

Vuelva a ejecutar este script cuando el acceso por clave funcione.

AVISO
  exit 1
fi

if [[ "${DRY_RUN}" != "true" ]]; then
  chown "${USUARIO_DEPLOY}:${USUARIO_DEPLOY}" "/home/${USUARIO_DEPLOY}/.ssh/authorized_keys"
  chmod 600 "/home/${USUARIO_DEPLOY}/.ssh/authorized_keys"
else
  printf '[dry-run] Ajustar propietario y permisos 600 en /home/%s/.ssh/authorized_keys\n' "${USUARIO_DEPLOY}"
fi

# Ubuntu 24.04 incluye `Include /etc/ssh/sshd_config.d/*.conf` al inicio de sshd_config
# y sshd toma la primera directiva: un drop-in propio garantiza precedencia.
escribir_archivo "/etc/ssh/sshd_config.d/99-oasis.conf" 644 \
'PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes'
ejecutar sshd -t
ejecutar systemctl reload ssh

log "== 2/7 Firewall (ufw), fail2ban y actualizaciones automáticas =="
ejecutar apt-get update
ejecutar apt-get install -y ufw fail2ban unattended-upgrades ca-certificates curl gnupg restic

escribir_archivo "/etc/apt/apt.conf.d/20auto-upgrades" 644 \
'APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";'

escribir_archivo "/etc/fail2ban/jail.d/oasis-sshd.local" 644 \
'[sshd]
enabled = true
port = ssh
maxretry = 5
findtime = 10m
bantime = 1h'

ejecutar ufw default deny incoming
ejecutar ufw default allow outgoing
ejecutar ufw allow 22/tcp
ejecutar ufw allow 80/tcp
ejecutar ufw allow 443/tcp
ejecutar ufw --force enable
ejecutar systemctl enable --now fail2ban
ejecutar systemctl restart fail2ban
ejecutar dpkg-reconfigure -f noninteractive unattended-upgrades

log "== 3/7 Docker Engine + compose plugin =="
if ! command -v docker >/dev/null 2>&1; then
  ejecutar install -m 0755 -d /etc/apt/keyrings
  ejecutar curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  ejecutar chmod a+r /etc/apt/keyrings/docker.asc
  if [[ "${DRY_RUN}" == "true" ]]; then
    printf '[dry-run] Agregar repositorio oficial de Docker en /etc/apt/sources.list.d/docker.list\n'
  else
    codename="$(. /etc/os-release && printf '%s' "${VERSION_CODENAME}")"
    printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' \
      "$(dpkg --print-architecture)" "${codename}" > /etc/apt/sources.list.d/docker.list
  fi
  ejecutar apt-get update
  ejecutar apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
else
  log "Docker ya está instalado; se omite la reinstalación."
fi
ejecutar usermod -aG docker "${USUARIO_DEPLOY}"

log "== 4/7 Directorios de la aplicación y secretos =="
ejecutar install -d -m 750 "${RUTA_APP}"
ejecutar install -d -m 750 "${RUTA_ETC}"
if [[ "${DRY_RUN}" != "true" ]]; then
  chown "${USUARIO_DEPLOY}:${USUARIO_DEPLOY}" "${RUTA_APP}" "${RUTA_ETC}"
fi

# Crear archivos de secretos vacíos con permisos 600 solo si aún no existen (idempotente).
for archivo in "${RUTA_APP}/.env.prod" "${RUTA_APP}/.env.worker" "${RUTA_ETC}/restic.env"; do
  if [[ ! -e "${archivo}" ]]; then
    ejecutar install -m 600 /dev/null "${archivo}"
    if [[ "${DRY_RUN}" != "true" ]]; then
      chown "${USUARIO_DEPLOY}:${USUARIO_DEPLOY}" "${archivo}"
    fi
  else
    ejecutar chmod 600 "${archivo}"
  fi
done
log "  ${RUTA_APP}/.env.prod   -> configuración común (SIN OPERATOR_PRIVATE_KEY)"
log "  ${RUTA_APP}/.env.worker -> solo secretos del worker (OPERATOR_PRIVATE_KEY, SMTP_*)"
log "  ${RUTA_ETC}/restic.env  -> credenciales B2 S3 y RESTIC_PASSWORD (permisos 600)"

log "== 5/7 Login en GHCR (como ${USUARIO_DEPLOY}) =="
log "Ejecute:  echo <PAT> | docker login ghcr.io -u <usuario> --password-stdin"

log "== 6/7 DNS =="
log "Cree el registro A del dominio hacia la IP pública de este VPS. Caddy emitirá el certificado."

log "== 7/7 Backups diarios y chequeo semanal con restic (systemd timers) =="
log "Copie infra/systemd/oasis-backup*.{service,timer} a /etc/systemd/system/ y ejecute:"
log "  sudo systemctl daemon-reload && sudo systemctl enable --now oasis-backup.timer oasis-backup-check.timer"

log "Bootstrap completado."
