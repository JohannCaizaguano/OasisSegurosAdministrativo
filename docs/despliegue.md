# Despliegue en producción (OVHcloud VPS-1 · Ubuntu 24.04)

Guía para poner el sistema en línea con TLS, respaldos, monitoreo y anclaje real en Amoy. El
despliegue de `v1.0.0` en el VPS (H4) y la evaluación de desempeño HT-10 (H6) quedan **por
reprogramar** hasta disponer del servidor, el dominio, Brevo y Backblaze B2.

## 0. Requisitos

- VPS-1 (4 vCPU / 8 GB) con Ubuntu 24.04, IP pública y acceso root por SSH.
- Dominio propio con gestión de DNS (por ejemplo `oasis.example.com`).
- Cuenta en GitHub con permisos sobre el paquete (GHCR), entorno `production` y un PAT
  `read:packages`.
- Cuenta en **Brevo** con remitente verificado (SPF, DKIM y DMARC) para correos del worker y
  alertas de Grafana.
- Cuenta en **Backblaze B2** con bucket S3 privado y clave de aplicación para los respaldos
  cifrados con restic.
- Cuenta de Etherscan (API key V2) para verificar el contrato.
- Fondos de prueba del **faucet de Amoy** para la cuenta desplegadora y la cuenta operadora.

## 1. Aprovisionamiento

```bash
scp infra/scripts/bootstrap-vps.sh root@<IP_VPS>:/root/
ssh root@<IP_VPS> 'bash /root/bootstrap-vps.sh'
```

El script es idempotente (admite `--dry-run`): crea el usuario `oasis`, endurece SSH (sin root y
solo por clave pública), configura `ufw` (puertos 22, 80 y 443), `fail2ban`,
`unattended-upgrades`, Docker Engine con el plugin de Compose y `/opt/oasis`. Antes de cerrar la
sesión root, compruebe el acceso por clave con `oasis`.

## 2. DNS y certificado

1. Cree el registro **A** `oasis.example.com → IP del VPS`.
2. Caddy obtiene el certificado TLS de Let's Encrypt en el primer arranque; solo necesita los
   puertos 80 y 443 abiertos. Tras el primer despliegue, verifique el certificado con `curl -sI` y
   `openssl s_client -connect <dominio>:443 -servername <dominio>`.

## 3. Archivos en el VPS

```bash
ssh oasis@<IP_VPS>
sudo mkdir -p /opt/oasis /etc/oasis && sudo chown oasis:oasis /opt/oasis
# copiar compose.prod.yaml, compose.monitoring.yaml e infra/ (scp o rsync)
install -m 600 /dev/null /opt/oasis/.env.prod
install -m 600 /dev/null /opt/oasis/.env.worker
sudo install -m 600 -o oasis -g oasis /dev/null /etc/oasis/restic.env
```

`/opt/oasis/.env.prod` (configuración común, nunca incluye `OPERATOR_PRIVATE_KEY`):

```ini
NODE_ENV=production
DOMAIN=oasis.example.com
POSTGRES_USER=oasis_migrator
POSTGRES_PASSWORD=<secreto-migrator>
POSTGRES_DB=oasis
OASIS_APP_PASSWORD=<secreto-app>
# Dentro de Docker los hosts son los nombres de servicio:
MIGRATION_DATABASE_URL=postgresql://oasis_migrator:<secreto-migrator>@postgres:5432/oasis?schema=public
DATABASE_URL=postgresql://oasis_app:<secreto-app>@postgres:5432/oasis?schema=public
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=<secreto-redis>
JWT_ACCESS_SECRET=<openssl rand -hex 32>
JWT_REFRESH_SECRET=<openssl rand -hex 32>
CHAIN_ID=80002
RPC_URL=https://polygon-amoy-bor-rpc.publicnode.com
RPC_URL_FALLBACK=<proveedor alternativo opcional>
CONTRACT_ADDRESS=<se completa tras el despliegue del contrato>
MAX_FEE_PER_GAS_GWEI=50
EXPLORER_BASE_URL=https://amoy.polygonscan.com
# Imágenes publicadas por GitHub Actions:
OASIS_API_IMAGE=ghcr.io/<usuario>/oasis-api
OASIS_MIGRATOR_IMAGE=ghcr.io/<usuario>/oasis-api-migrator
OASIS_WEB_IMAGE=ghcr.io/<usuario>/oasis-web
OASIS_TAG=1.0.0
GRAFANA_ADMIN_PASSWORD=<secreto>
```

`/opt/oasis/.env.worker` (archivo separado, `chmod 600`, inyectado solo en `worker`):

```ini
# Clave de la cuenta operadora (REGISTRADOR_ROLE). Solo la inyecta el worker.
OPERATOR_PRIVATE_KEY=<clave de la cuenta operadora>
# Bajo este saldo en POL, el worker registra `saldo-operadora-bajo` y el panel del ADMIN alerta (HU-42).
UMBRAL_SALDO_OPERADORA_POL=0.5
# Correo (HT-12, ADR-023). Solo lo lee el worker; en producción usa Brevo (HT-06).
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<usuario SMTP de Brevo>
SMTP_PASS=<clave SMTP de Brevo>
SMTP_FROM="Oasis Seguros <no-responder@oasis.example.com>"
# URL pública del sistema: enlaces de los correos y del QR del recibo.
APP_PUBLIC_URL=https://oasis.example.com
```

`/etc/oasis/restic.env` (`chmod 600`, usado por `backup-restic.sh` y `restore-restic.sh`):

```ini
RESTIC_REPOSITORY=s3:s3.<region>.backblazeb2.com/<bucket>
RESTIC_PASSWORD=<contrasena-larga-guardada-tambien-fuera-del-vps>
AWS_ACCESS_KEY_ID=<keyID-de-b2>
AWS_SECRET_ACCESS_KEY=<applicationKey-de-b2>
```

Verifique los permisos y la presencia de variables únicamente con `stat` y `grep -c`; nunca ejecute
`cat` sobre los archivos `.env*` ni imprima valores de secretos en consola:

```bash
stat -c '%a %U:%G %n' /opt/oasis/.env.prod /opt/oasis/.env.worker /etc/oasis/restic.env
grep -c '^REDIS_PASSWORD=' /opt/oasis/.env.prod
grep -c '^OPERATOR_PRIVATE_KEY=' /opt/oasis/.env.worker
grep -c '^RESTIC_REPOSITORY=' /etc/oasis/restic.env
```

Arranque inicial y verificación de humo:

```bash
echo <PAT> | docker login ghcr.io -u <usuario> --password-stdin
cd /opt/oasis && docker compose --env-file .env.prod -f compose.prod.yaml up -d
```

`compose.prod.yaml` carga `.env.worker` solo en el servicio `worker` (ADR-006); verifíquelo con
`docker inspect` sobre `api` (0 apariciones de `OPERATOR_PRIVATE_KEY`) y `worker` (1). El contenedor
`migrate` aplica las migraciones y termina; `api` y `worker` esperan a que complete. Compruebe el
health, siembre los datos iniciales (una vez) y verifique un correo real por Brevo (SPF/DKIM
`pass`) junto con el anclaje de un pago de prueba en Amoy (que luego se anula desde el panel del
ADMIN):

```bash
curl -fsS "https://$(grep '^DOMAIN=' /opt/oasis/.env.prod | cut -d= -f2)/api/v1/health"
docker compose --env-file .env.prod -f compose.prod.yaml run --rm migrate \
  node node_modules/prisma/build/index.js db seed
```

### 3.1 Correo (HT-12, ADR-023)

El correo lo envía solo el worker. El API encola en la cola `notificaciones` y nunca lee `SMTP_*`
ni `APP_PUBLIC_URL`; el worker las valida al arrancar (`configuracionCorreoDelEntorno`) y
renderiza `cuenta-creada`, `pago-validado` y `pago-rechazado`.

- **Desarrollo:** `pnpm dev:infra` levanta Mailpit (`axllent/mailpit:v1.34.1`) con el SMTP en
  `localhost:1025` y la interfaz en <http://localhost:8025>. Los valores por defecto de
  `.env.example` y `.env.worker.example` apuntan ahí; los correos no salen a Internet y se revisan
  en esa interfaz. Sin Mailpit arriba, la cola reintenta y el envío falla.
- **Producción:** usa Brevo (HT-06) por STARTTLS en el puerto 587 con las credenciales SMTP en
  `/opt/oasis/.env.worker` y `APP_PUBLIC_URL` apuntando al dominio real con HTTPS. El dominio
  remitente debe tener SPF, DKIM y DMARC verificados en Brevo. Como los enlaces de los correos y el
  QR del recibo salen de `APP_PUBLIC_URL`, un valor local en producción enviaría al cliente a
  `localhost`.

### 3.2 Endurecimiento, roles de PostgreSQL y Redis (HT-05)

- **Contenedores endurecidos:** en `compose.prod.yaml`, todos los servicios corren con usuarios no
  root (`oasis`, `70:70`, `999:999`), `read_only: true`, `cap_drop: [ALL]`,
  `security_opt: [no-new-privileges:true]` y `tmpfs` mínimos documentados; solo Caddy agrega
  `cap_add: [NET_BIND_SERVICE]`. Las imágenes base se fijan por digest.
- **Dos usuarios de PostgreSQL:** `infra/postgres/init/01-roles.sh` inicializa `oasis_migrator`
  (con permisos DDL para `migrate`) y `oasis_app` (usado por `api` y `worker`, sin DDL: solo
  `SELECT`, `INSERT` y `UPDATE` en tablas, `USAGE` en secuencias y `DELETE` restringido únicamente a
  `cuota`, concedido de forma idempotente tras cada migración).
- **Redis con contraseña:** `REDIS_PASSWORD` es obligatoria en `compose.prod.yaml` y
  `compose.dev.yaml`; un cliente sin autenticación recibe `NOAUTH`.

## 4. Despliegue del contrato en Amoy

En la laptop del responsable (nunca en el VPS). Todos los comandos se ejecutan desde la raíz del
repositorio:

```bash
# 1. Guardar las claves cifradas con hardhat-keystore (nada en texto plano).
#    La API key V2 de etherscan.io es gratuita y sirve para todas las chains soportadas.
pnpm --filter @oasis/contracts exec hardhat keystore set DEPLOYER_PRIVATE_KEY
pnpm --filter @oasis/contracts exec hardhat keystore set OPERATOR_PRIVATE_KEY
pnpm --filter @oasis/contracts exec hardhat keystore set AMOY_RPC_URL
pnpm --filter @oasis/contracts exec hardhat keystore set ETHERSCAN_API_KEY

# 2. Comprobar a qué cuenta corresponde cada clave y su saldo (no revela las claves):
pnpm --filter @oasis/contracts exec hardhat run scripts/cuentas.ts --network amoy
pnpm --filter @oasis/contracts exec hardhat run scripts/cuentas.ts --network amoyOperador

# 3. Fondear las cuentas desde el faucet de Amoy: ≈ 0,06 POL en la admin (despliegue) y
#    0,01 POL en la operadora. El faucet de Alchemy exige saldo en mainnet; QuickNode y
#    ETHGlobal no lo exigen.

# 4. Desplegar con Ignition
pnpm --filter @oasis/contracts deploy:amoy

# 5. Verificar el contrato en PolygonScan. `--network amoy` es obligatorio: sin él, Hardhat
#    intenta verificar contra la red local 31337. El error HHE80027 de Blockscout es
#    esperado: Amoy no tiene Blockscout configurado; PolygonScan y Sourcify sí verifican.
pnpm --filter @oasis/contracts exec hardhat ignition verify chain-80002 --network amoy

# 6. Otorgar REGISTRADOR_ROLE a la cuenta operadora
CONTRACT_ADDRESS=<direccion> OPERATOR_ADDRESS=<cuenta_operadora> \
  pnpm --filter @oasis/contracts exec hardhat run scripts/grant-registrador.ts --network amoy

# 7. Registrar el hash de prueba (firma como la cuenta operadora, ADR-006)
CONTRACT_ADDRESS=<direccion> \
  pnpm --filter @oasis/contracts exec hardhat run scripts/registrar-prueba.ts --network amoyOperador
```

> **WSL:** si `pnpm` es el binario de Windows, las variables exportadas en la shell de WSL no
> llegan al proceso. Antes de los pasos 6 y 7 ejecute
> `export WSLENV="$WSLENV:CONTRACT_ADDRESS:OPERATOR_ADDRESS"`; las variables en línea se propagan
> igual. Los demás pasos no lo necesitan: leen las claves del keystore.

Tabla del despliegue vigente en Amoy (S7, 14/12/2026 — contrato y cuentas vigentes tras rotación de claves):

| Elemento                                            | Valor                                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------------------- |
| Dirección del contrato                              | `0xf13939482d1c3B26567E1fB673D100Ea9Ce2cD82`                                      |
| Cuenta desplegadora (rol admin renunciado, ADR-021) | `0x2554CC351BD6655A0A457c67160058D28700DBd3`                                      |
| Cuenta admin billetera fría (`DEFAULT_ADMIN_ROLE`)  | `0x2fb1ca6E85FaCdDf5C3fDd7d08656e8b0DD06F31`                                      |
| Cuenta operadora (`REGISTRADOR_ROLE`)               | `0xC2E786E2DcF1C516539E4b3183E4e5b2E0Fd6F21`                                      |
| Explorador                                          | `https://amoy.polygonscan.com/address/0xf13939482d1c3B26567E1fB673D100Ea9Ce2cD82` |

Despliegue inicial histórico de S1 (Amoy, 05/10/2026 — sustituido por el despliegue vigente):

| Elemento                                             | Valor                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dirección del contrato                               | `0x8B35226ee6A233dFe76F91940A7Ae2a4cA69F60b`                                                                                                                                                                                                                                              |
| Transacción y bloque del despliegue                  | `0x9d8f6508df047d6f357d79a7684032f43c04ff7dad7075e94190b368d990d7c6` · bloque 49 418 753                                                                                                                                                                                                  |
| Gas del despliegue                                   | 566 793 (≈ 0,01814 POL)                                                                                                                                                                                                                                                                   |
| Cuenta admin (`DEFAULT_ADMIN_ROLE`)                  | `0xf0992d47ac1fe44067b5ccf367024d8f6957e897`                                                                                                                                                                                                                                              |
| Cuenta operadora (`REGISTRADOR_ROLE`)                | `0x07132217d5c7b412673bc997ba11bf0adf1044ac`                                                                                                                                                                                                                                              |
| Transacción de `grantRole`                           | `0xa24269adef57eedcc2b2c0304536daae7afb605a48b7481a5256dfcd60edeb0b` · bloque 49 419 132 · gas 61 557                                                                                                                                                                                     |
| Hash de prueba (id, hash, transacción, bloque y gas) | id `0x5d9af3a7c29ff8fe131f8b148d3dbbc9ba4622b8d645b4baf1768b9dd25dc713` · hash `0xb7edceb7d880d50fec76179abb819eb6ab73ddbf1dd3b305b3d6d0a2204c6553` · tx `0xeec28204772749f55fedcea46ae7e41851192a0ccf964cc713e3dc6dd800e0fb` · bloque 49 419 171 · gas 84 242 (0,002688372831655118 POL) |
| Código verificado                                    | `https://amoy.polygonscan.com/address/0x8B35226ee6A233dFe76F91940A7Ae2a4cA69F60b#code` · también en [Sourcify](https://sourcify.dev/server/repo-ui/80002/0x8B35226ee6A233dFe76F91940A7Ae2a4cA69F60b)                                                                                      |

El gas real de `registrar` en Amoy (84 242) queda por debajo del límite de RNF-07 (100 000), igual
que la media local del reporte (78 417). El despliegue costó ≈ 0,0181 POL, `grantRole` ≈ 0,0025 POL
y el registro de prueba 0,002688372831655118 POL (≈ 0,003), como presupuestó el sprint.

Para producción (HT-06), se otorga `REGISTRADOR_ROLE` a la cuenta operadora del VPS desde la
billetera fría con `grant-registrador.ts` (conservando el `txHash`), se escribe `CONTRACT_ADDRESS`
en `/opt/oasis/.env.prod` y `OPERATOR_PRIVATE_KEY` en `/opt/oasis/.env.worker` (ambos `chmod 600`),
y se levanta `compose.prod.yaml`.

### 4.1 Administrador en una billetera fría (HT-15, ADR-021)

`DEFAULT_ADMIN_ROLE` pasa del desplegador a una billetera fría: una cuenta nueva sin otro uso
(MetaMask o una billetera de hardware) cuya frase semilla vive solo en papel. Los scripts se
ejecutan desde la raíz con `pnpm --filter @oasis/contracts <script>` (que corre `node` dentro del
paquete, donde está `hardhat.config.ts`), en la laptop del responsable, y firman con las claves del
keystore; las direcciones van como argumentos, nunca en un `.env`.

```bash
# 1. Transferir: otorga el rol a la fría, comprueba que lo tiene y renuncia el del desplegador.
#    En Amoy pide escribir "renunciar": la renuncia es irreversible.
pnpm --filter @oasis/contracts transferir-admin --red amoy \
  --contrato 0xf13939482d1c3B26567E1fB673D100Ea9Ce2cD82 --fria <direccion_fria>

# 2. Desde entonces pausa, reanuda y rota la fría: su clave se carga solo en esta laptop.
pnpm --filter @oasis/contracts exec hardhat keystore set ADMIN_FRIA_PRIVATE_KEY
```

Anote los dos `txHash` que imprime el paso 1 en el informe del sprint. Para ensayar en el nodo
local, use `--red localhost` con las cuentas de Hardhat.

### 4.2 Rotación de la cuenta operadora ante una filtración

1. Genere una cuenta operadora nueva y fondéela (≈ 0,01 POL).
2. Rote y pause el registro con la billetera fría (otorga el rol a la nueva antes de revocar la
   anterior, para no dejar el anclaje sin registrador):

   ```bash
   pnpm --filter @oasis/contracts rotar-operadora --red amoyAdmin \
     --contrato <direccion> --anterior <operadora_filtrada> --nueva <operadora_nueva> --pausar
   ```

3. Actualice `OPERATOR_PRIVATE_KEY` en `/opt/oasis/.env.worker` y reinicie el worker.
4. Reanude el registro con `unpause()` desde la billetera fría (PolygonScan, pestaña «Write
   Contract») y confirme en el panel del ADMIN que el saldo de la cuenta nueva se lee.

Sin `--pausar`, la rotación es preventiva y el registro no se detiene. El procedimiento completo
está probado en el nodo local (`packages/contracts/test/administracion.test.ts`).

## 5. Backups

El sistema combina dos niveles de respaldo (HT-06, ADR-026):

1. **Local de 7 días:** `backup-db.sh` genera un `pg_dump` comprimido en `/opt/oasis/backups/` y
   rota los archivos con más de 7 días.
2. **Externo cifrado de 30 días (Backblaze B2):** `backup-restic.sh` envía cifrados con restic al
   bucket S3 de Backblaze B2, en streaming, la base (`pg_dump -Fc`, `--tag oasis-db`,
   `oasis-<fecha>.dump`) y el volumen `archivos-data` (`tar -C /var/lib/oasis/archivos`, `--tag
oasis-archivos`, `archivos.tar`: documentos de póliza y comprobantes de pago). Antes del
   `pg_dump` comprueba que `api` esté en ejecución y que el volumen sea legible; después aplica a
   cada etiqueta la retención diaria (`restic forget --tag ... --keep-daily "${RETENCION_DIAS}"
--prune`, 30 días por defecto). El `api` escribe en el volumen; el respaldo solo lo lee. Las
   credenciales viven en `/etc/oasis/restic.env` (`chmod 600`); guarde una copia de
   `RESTIC_PASSWORD` fuera del servidor.

Ejecución manual y pruebas de restauración:

```bash
/opt/oasis/infra/scripts/backup-db.sh                                    # respaldo local (7 días)
/opt/oasis/infra/scripts/restore-db.sh /opt/oasis/backups/oasis-<fecha>.sql.gz

/opt/oasis/infra/scripts/backup-restic.sh                                # respaldo cifrado en B2 (30 días)
/opt/oasis/infra/scripts/restore-restic.sh                               # restauración en contenedor limpio
/opt/oasis/infra/scripts/backup-restic.sh --check                        # integridad y snapshot de archivos < 48 h
```

El volumen `archivos-data` no tiene script de restauración propio: con `api` detenido, volque el
snapshot en el destino y compruebe antes el listado.

```bash
docker compose --env-file .env.prod -f compose.prod.yaml stop api
set -a; . /etc/oasis/restic.env; set +a
restic dump --tag oasis-archivos latest archivos.tar | tar -tvf -          # comprobar el contenido
restic dump --tag oasis-archivos latest archivos.tar | tar -xf - -C <destino>
```

El `--check` verifica la integridad del repositorio (`restic check --read-data-subset=5%`) y exige
un snapshot `oasis-archivos` de las últimas 48 h (`HORAS_RECIENTE`): si no existe o es más antiguo,
falla y el timer `oasis-backup` queda en evidencia.

Programación diaria a las 03:00 con `systemd` (unidades en `infra/systemd/`):

```bash
sudo cp /opt/oasis/infra/systemd/oasis-backup.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now oasis-backup.timer
systemctl status oasis-backup.timer
```

Antes de la evaluación, ejecute un respaldo manual, verifique en B2 los snapshots de ambas
etiquetas (`restic snapshots --tag oasis-db` y `--tag oasis-archivos`) y pruebe tanto la restauración
del `pg_dump` local como la del respaldo cifrado con `restore-restic.sh` en un contenedor PostgreSQL
limpio, comparando los conteos por tabla con la base de origen. Restaure también el volumen de
archivos y confirme que los documentos y comprobantes vuelven a descargarse desde la SPA.

## 6. Actualizaciones

Con una etiqueta `vX.Y.Z` (o ejecución manual `workflow_dispatch`), `.github/workflows/deploy.yml`
(entorno `production`) analiza las imágenes con Grype (`severity-cutoff: critical`), las publica en
GHCR y ejecuta `/opt/oasis/infra/scripts/deploy.sh <tag>` por SSH.

`deploy.sh` fija `OASIS_TAG` en `/opt/oasis/.env.prod`, descarga las imágenes, corre `migrate`,
reaplica de forma idempotente `GRANT DELETE ON TABLE cuota TO oasis_app`, levanta los servicios y
el monitoreo, y ejecuta la prueba de humo (`/api/v1/health`). Si el humo falla, **revierte
automáticamente** a la etiqueta anterior.

### 6.1 Pagos validados antes de S5 (D13)

El invariante de HU-36 es, por póliza, Σ `Cuota.valorPagado` = Σ pagos VALIDADOS. Los pagos que se
validaron en S4 no tienen `AplicacionPago`; el script
[`apps/api/prisma/backfill-aplicaciones.ts`](../apps/api/prisma/backfill-aplicaciones.ts) los aplica
con la misma función del API (`aplicarPagoACuotas`). Se ejecuta una vez por cada base que ya tenga
pagos VALIDADOS de S4, después de aplicar las migraciones de S5:

```bash
pnpm --filter @oasis/api exec tsx prisma/backfill-aplicaciones.ts
```

- Lee `DATABASE_URL` como el API: `apps/api/.env` y luego el `.env` raíz.
- Toma solo pagos VALIDADOS sin aplicaciones, en orden de `validadoEn` (y `createdAt`), para que el
  saldo de cada cuota se reconstruya en el orden en que se validaron.
- «Hoy» es la fecha de Guayaquil: una cuota vencida cubierta en parte sigue VENCIDA.
- Es idempotente: la segunda corrida aplica 0.
- Si un pago supera lo pendiente de su plan, lo omite y lo lista al final para revisarlo a mano; no
  fuerza el saldo.
- En una base creada después de S5 no hay nada que aplicar.

### 6.2 Verificación local de producción (HT-05)

Antes de etiquetar una versión, pruebe la configuración de producción en local:

```bash
bash infra/scripts/prod-local.sh
```

El script construye las tres imágenes (`api`, `migrator` y `web`), levanta `compose.prod.yaml` con
`compose.prod.local.yaml`, comprueba que `oasis_app` falla ante `CREATE TABLE` y
`DELETE FROM "pago"`, verifica que `api` no recibe `OPERATOR_PRIVATE_KEY`, confirma `NOAUTH` en
Redis sin contraseña, corre la prueba de humo HTTP (`/api/v1/health`, `/` y login), comprueba en el
paso 8/8 que `archivos-data` está montado como volumen y que el pipeline `tar` del respaldo lo lee, y
limpia el entorno con `down -v`.

## 7. Día de la evaluación

La evaluación de la HT-10 sigue el capítulo III del trabajo de titulación: escenarios E1 y E2,
cinco repeticiones de cada uno en orden sorteado y medidas de ISO/IEC 25023:2016. El detalle y los
scripts están en `infra/evaluacion/README.md`.

La nueva `v1.0.0` se etiqueta al cerrar el código del S7 y permanece **congelada** durante toda la
medición (sin cambios de código ni de hardware). El piloto no contabilizado, las diez repeticiones
y el análisis (H6) quedan **por reprogramar** hasta disponer del VPS.

### 7.1 Preparación

```bash
# Stack de monitoreo con los ajustes de la evaluación: Prometheus cada 1 s y límite global del
# API de 1 800 solicitudes por minuto. NO cree la red a mano: compose.prod.yaml declara
# `oasis_internal`.
docker compose --env-file .env.prod -f compose.prod.yaml -f compose.monitoring.yaml \
  -f infra/evaluacion/compose.evaluacion.yaml up -d
```

La medición corre en este mismo stack antes de cargar datos reales en el S8. Antes de cada
repetición, ejecute `infra/k6/sembrar-evaluacion.ts` para sembrar de forma determinista (semilla
fija) 5 000 clientes, 8 000 pólizas y 40 000 pagos con sus recibos sintéticos y confirmar que la cola
de anclaje esté vacía. Si existieran datos reales, se usaría un stack aparte con `-p oasis-eval` y
el exportador con `--proyecto oasis-eval`.

### 7.2 Repeticiones

Ejecute primero un piloto no contabilizado (una repetición de E1 y una de E2) con un respaldo
previo verificado. Después, desde una máquina externa al VPS con k6 (`grafana/k6:1.0.0`), corra las
diez repeticiones en el orden generado por `python infra/evaluacion/sortear_orden.py`:

```bash
export BASE_URL="https://$(grep '^DOMAIN=' /opt/oasis/.env.prod | cut -d= -f2)"
export EMAIL='operador@oasis.com'
export PASSWORD='<la de los datos de la evaluación>'

mkdir -p datos/E2/rep1
k6 run -e ESCENARIO=E2 -e BASE_URL -e EMAIL -e PASSWORD -e SALIDA=datos/E2/rep1 \
  --out json=datos/E2/rep1/k6.json infra/k6/evaluacion.js
```

`evaluacion.js` emite recibos reales en Amoy (OP4). Antes de exportar las métricas, espere a que la
cola de anclaje quede vacía.

### 7.3 Exportar métricas

```bash
# En el VPS: Prometheus no publica puertos, así que el exportador corre en la red interna.
# INICIO es el contenido de datos/E2/rep1/inicio.txt, copiado desde la máquina de carga.
docker run --rm --network oasis_internal -v "$PWD":/w -w /w python:3.12-slim \
  python infra/evaluacion/exportar_prometheus.py --prometheus http://prometheus:9090 \
  --inicio "$INICIO" --carpeta datos/E2/rep1
# Recibos de la repetición para OP5: infra/evaluacion/recibos.sql (instrucciones en el archivo).
```

Al terminar las diez repeticiones, `analisis_eficiencia.py` calcula las medidas, el puntaje y el
contraste de la hipótesis hacia `docs/evaluacion/desempeno/` (`infra/evaluacion/README.md`, paso 5).
Grafana sigue disponible por túnel SSH (`ssh -L 3001:<IP_GRAFANA>:3000 oasis@<IP_VPS>`, ver §8.1)
para observar la corrida.

### 7.4 Cerrar

Al concluir el análisis, vacíe los volúmenes de datos sintéticos, levante de nuevo el stack de
producción sin `compose.evaluacion.yaml`, aplique las migraciones y repita la prueba de humo para
dejar la base limpia antes del S8:

```bash
docker compose --env-file .env.prod -f compose.prod.yaml -f compose.monitoring.yaml down -v
docker compose --env-file .env.prod -f compose.prod.yaml -f compose.monitoring.yaml up -d
docker compose --env-file .env.prod -f compose.prod.yaml run --rm migrate
```

Los escenarios `login.js`, `listar-pagos.js`, `verificacion-recibo.js` y `validar-pago.js` quedan
como pruebas de humo de cada operación; no forman parte de la evaluación.

## 8. Operación

- Logs: `docker compose --env-file .env.prod -f compose.prod.yaml logs -f api worker`.
- Cola de anclaje:
  `docker compose --env-file .env.prod -f compose.prod.yaml exec redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli keys "bull:anclaje-recibos:*"'`.
- Recibos fallidos: `POST /api/v1/recibos/:id/reintentar` (ADMIN) y, si es definitivo,
  `POST /api/v1/recibos/:id/anular` (ADMIN), que además anula on-chain cuando corresponde.
- Rotación de la cuenta operadora: procedimiento de §4.2 (`rotar-operadora.ts`).
- Saldo de la operadora: el worker lo lee al arrancar y cada 5 minutos, lo publica en Redis
  (`operadora:saldo`, TTL de 15 min) y en la métrica `oasis_operadora_saldo_pol`; bajo
  `UMBRAL_SALDO_OPERADORA_POL` registra `saldo-operadora-bajo` (nivel `warn`).
- Vencimiento de cuotas: el worker corre todos los días a las 00:05 de Guayaquil y registra
  `{ tarea: 'vencimiento-cuotas', actualizadas, duracionMs }`; si estuvo apagado, la siguiente
  ejecución se pone al día.

### 8.1 Monitoreo y alertas (HT-07)

`compose.monitoring.yaml` levanta Prometheus (límite de 256 MB y retención de 15 días), Grafana
(256 MB), cAdvisor (128 MB) y node-exporter (64 MB) sobre la red interna `oasis_internal`.

- **Sin puertos públicos:** Caddy responde `404` a `/metrics` (ADR-009) y Grafana no publica
  puertos en el host (`docker compose port grafana 3000` vacío; solo expone `3000` en
  `oasis_internal`). Obtenga la IP interna del contenedor en el VPS y abra el túnel SSH:

  ```bash
  # En el VPS: obtener la IP de Grafana en la red oasis_internal
  docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' \
    "$(docker compose --env-file .env.prod -f compose.prod.yaml -f compose.monitoring.yaml ps -q grafana)"

  # Desde su equipo local (luego abrir http://localhost:3001):
  ssh -L 3001:<IP_GRAFANA>:3000 oasis@<IP_VPS>
  ```

- **Alertas por correo (Brevo):** las reglas provisionadas en
  `infra/monitoring/grafana/provisioning/alerting/` supervisan `oasis_eventos_seguridad_total`
  (`LOGIN_FALLIDO > 20` y `PROHIBIDO|LIMITE > 50` en ventanas de 5 minutos) y envían las alertas por
  correo a través de Brevo.
