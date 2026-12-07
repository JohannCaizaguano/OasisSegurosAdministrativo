# Despliegue en producción (OVHcloud VPS-1 · Ubuntu 24.04)

Guía para poner el sistema en línea con TLS, backups y anclaje real en Amoy.

## 0. Requisitos

- VPS-1 (4 vCPU / 8 GB) con Ubuntu 24.04, IP pública y acceso root por SSH.
- Dominio propio (por ejemplo `oasis.example.com`).
- Cuenta en GitHub con permisos sobre el paquete (GHCR) y un PAT `read:packages`.
- Cuenta de Etherscan (API key V2) para verificar el contrato.
- Fondos de prueba del **faucet de Amoy** para la cuenta desplegadora.

## 1. Aprovisionamiento

```bash
scp infra/scripts/bootstrap-vps.sh root@<IP_VPS>:/root/
ssh root@<IP_VPS> 'bash /root/bootstrap-vps.sh'
```

El script crea el usuario `deploy`, endurece SSH (sin root, sin contraseña), configura
`ufw` (22/80/443), `fail2ban`, `unattended-upgrades`, Docker Engine + compose plugin y
`/opt/oasis`. Antes de cerrar la sesión root, verifique el acceso por clave con `deploy`.

## 2. DNS y certificado

1. Cree el registro **A** `oasis.example.com → IP del VPS`.
2. Caddy solicita el certificado TLS en el primer arranque; solo necesita los puertos 80 y
   443 abiertos.

## 3. Archivos en el VPS

```bash
ssh deploy@<IP_VPS>
sudo mkdir -p /opt/oasis && sudo chown deploy:deploy /opt/oasis
# copiar compose.prod.yaml, compose.monitoring.yaml e infra/ (scp o rsync)
install -m 600 /dev/null /opt/oasis/.env   # y editar
```

`.env` de producción (mínimo):

```ini
NODE_ENV=production
DOMAIN=oasis.example.com
POSTGRES_USER=oasis
POSTGRES_PASSWORD=<secreto-largo>
POSTGRES_DB=oasis
# Dentro de Docker los hosts son los nombres de servicio:
DATABASE_URL=postgresql://oasis:<secreto>@postgres:5432/oasis?schema=public
REDIS_HOST=redis
REDIS_PORT=6379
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

`.env.worker` (archivo separado, `chmod 600`):

```ini
# Clave de la cuenta operadora (REGISTRADOR_ROLE). Solo la inyecta el worker.
OPERATOR_PRIVATE_KEY=<clave de la cuenta operadora>
# Bajo este saldo en POL, el worker registra `saldo-operadora-bajo` y el panel del ADMIN alerta (HU-42).
UMBRAL_SALDO_OPERADORA_POL=0.5
# Correo (HT-12, ADR-023). Solo lo lee el worker; en producción sirve Brevo (HT-06, S7).
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<usuario SMTP de Brevo>
SMTP_PASS=<clave SMTP de Brevo>
SMTP_FROM="Oasis Seguros <no-responder@oasis.example.com>"
# URL pública del sistema: enlaces de los correos y del QR del recibo.
APP_PUBLIC_URL=https://oasis.example.com
```

```bash
install -m 600 /dev/null /opt/oasis/.env.worker   # y editar
echo <PAT> | docker login ghcr.io -u <usuario> --password-stdin
cd /opt/oasis && docker compose -f compose.prod.yaml up -d
```

`compose.prod.yaml` carga `.env.worker` solo en el servicio `worker` (ADR-006);
verifíquelo con `docker inspect` sobre `api` (0 apariciones de `OPERATOR_PRIVATE_KEY`) y
`worker` (1). El contenedor `migrate` aplica las migraciones y termina; `api` y `worker`
esperan a que complete. Compruebe el health y siembre los datos iniciales (una vez):

```bash
curl -fsS "https://$(grep '^DOMAIN=' /opt/oasis/.env | cut -d= -f2)/api/v1/health"
docker compose -f compose.prod.yaml run --rm migrate \
  node node_modules/prisma/build/index.js db seed
```

### 3.1 Correo (HT-12, ADR-023)

El correo lo envía solo el worker. El API encola en la cola `notificaciones` y nunca lee `SMTP_*`
ni `APP_PUBLIC_URL`; el worker las valida al arrancar (`configuracionCorreoDelEntorno`) y
renderiza `cuenta-creada`, `pago-validado` y `pago-rechazado`.

- **Desarrollo:** `pnpm dev:infra` levanta Mailpit (`axllent/mailpit:v1.34.1`) con el SMTP en
  `localhost:1025` y la interfaz en <http://localhost:8025>. Los valores por defecto de
  `.env.example` y `.env.worker.example` ya apuntan ahí; los correos no salen a Internet y se
  revisan en esa interfaz. Sin Mailpit arriba, la cola reintenta y el envío falla.
- **Producción:** cambia el transporte a Brevo (HT-06, S7), con el host, el puerto 587 y las
  credenciales SMTP en `/opt/oasis/.env.worker`, y `APP_PUBLIC_URL` con el dominio real con HTTPS;
  el remitente debe ser un dominio verificado en Brevo para que SPF y DKIM lo acepten. Los enlaces
  de los correos y el QR del recibo salen de `APP_PUBLIC_URL`, así que un valor local en producción
  manda al cliente a `localhost`.

## 4. Despliegue del contrato en Amoy

En la laptop del responsable (nunca en el VPS). Todos los comandos se ejecutan desde la raíz
del repositorio:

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
> `export WSLENV="$WSLENV:CONTRACT_ADDRESS:OPERATOR_ADDRESS"`; las variables en línea se
> propagan igual. Los demás pasos no lo necesitan: leen las claves del keystore.

Tabla del despliegue (Amoy, 05/10/2026):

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

El gas real de `registrar` en Amoy (84 242) queda por debajo del límite de RNF-07
(100 000), igual que la media local del reporte (78 417). El despliegue costó ≈ 0,0181 POL,
`grantRole` ≈ 0,0025 POL y el registro de prueba 0,002688372831655118 POL (≈ 0,003), como
presupuestó el sprint.

`CONTRACT_ADDRESS` de Amoy y `OPERATOR_PRIVATE_KEY` pasan al VPS en HT-06 (S7): el primero
al `.env` y la segunda a `.env.worker` (ambos `chmod 600`), y luego
`docker compose -f compose.prod.yaml up -d`.

### 4.1 Administrador en una billetera fría (HT-15, ADR-021)

`DEFAULT_ADMIN_ROLE` pasa del desplegador a una billetera fría: una cuenta nueva sin otro uso
(MetaMask o una billetera de hardware) cuya frase semilla vive solo en papel. Los scripts se
ejecutan desde la raíz con `pnpm --filter @oasis/contracts <script>` (que corre `node` dentro del
paquete, donde está `hardhat.config.ts`), en la laptop del responsable, y firman con las claves
del keystore; las direcciones van como argumentos, nunca en un `.env`.

```bash
# 1. Transferir: otorga el rol a la fría, comprueba que lo tiene y renuncia el del desplegador.
#    En Amoy pide escribir "renunciar": la renuncia es irreversible.
pnpm --filter @oasis/contracts transferir-admin --red amoy \
  --contrato 0x8B35226ee6A233dFe76F91940A7Ae2a4cA69F60b --fria <direccion_fria>

# 2. Desde entonces pausa, reanuda y rota la fría: su clave se carga solo en esta laptop.
pnpm --filter @oasis/contracts exec hardhat keystore set ADMIN_FRIA_PRIVATE_KEY
```

Anote los dos `txHash` que imprime el paso 1 en el informe del sprint. Para ensayar en el nodo
local, use `--red localhost` con las cuentas de Hardhat.

### 4.2 Rotación de la cuenta operadora ante una filtración

1. Genere una cuenta operadora nueva y fondéela (≈ 0,01 POL).
2. Rote y pause el registro con la billetera fría (otorga el rol a la nueva antes de revocar
   la anterior, para no dejar el anclaje sin registrador):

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

```bash
/opt/oasis/infra/scripts/backup-db.sh                                    # prueba manual
/opt/oasis/infra/scripts/restore-db.sh /opt/oasis/backups/oasis-<fecha>.sql.gz
```

Cron diario sugerido (usuario `deploy`), con rotación de 7 días:

```cron
15 3 * * * /opt/oasis/infra/scripts/backup-db.sh >> /var/log/oasis-backup.log 2>&1
```

Configure además una copia fuera del servidor (descomente la línea de `rclone` en el
script). Restaure al menos una vez antes de la evaluación.

## 6. Actualizaciones

Con el tag `vX.Y.Z`, GitHub Actions publica las imágenes, despliega por SSH y ejecuta el
smoke test. A mano: `infra/scripts/deploy.sh <tag>`.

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

## 7. Día de la evaluación

La evaluación de la HT-10 (sprint 7) sigue el capítulo III del trabajo de titulación: escenarios E1 y E2, cinco
repeticiones de cada uno en orden sorteado y medidas de ISO/IEC 25023:2016. El procedimiento
completo y los scripts están en `infra/evaluacion/README.md`.

### 7.1 Preparación

```bash
# Stack de monitoreo con los ajustes de la evaluación: Prometheus cada 1 s y límite global del
# API de 1 800 solicitudes por minuto. NO cree la red a mano: compose.prod.yaml declara
# `oasis_internal`.
docker compose -f compose.prod.yaml -f compose.monitoring.yaml \
  -f infra/evaluacion/compose.evaluacion.yaml up -d
```

El plan del S7 (D15) mide en este mismo stack, antes de que Oasis cargue datos reales (después de la evaluación, en el S8). La nueva `v1.0.0` se etiqueta al terminar el código del S7 y se congela durante la medición. El piloto, las diez repeticiones y el análisis quedan por reprogramar hasta disponer del VPS. Si hubiera
datos reales, la medición se haría en un stack aparte: los mismos archivos con `-p oasis-eval` y el
exportador con `--proyecto oasis-eval`.

### 7.2 Repeticiones

Desde una máquina externa al VPS, una vez por repetición y en el orden de
`python infra/evaluacion/sortear_orden.py`:

```bash
export BASE_URL="https://$(grep '^DOMAIN=' /opt/oasis/.env | cut -d= -f2)"
export EMAIL='operador@oasis.com'
export PASSWORD='<la de los datos de la evaluación>'

mkdir -p datos/E2/rep1
k6 run -e ESCENARIO=E2 -e BASE_URL -e EMAIL -e PASSWORD -e SALIDA=datos/E2/rep1 \
  --out json=datos/E2/rep1/k6.json infra/k6/evaluacion.js
```

`evaluacion.js` emite recibos reales en Amoy (OP4). Antes de exportar, espere a que la cola de
anclaje quede vacía.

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
contraste de la hipótesis (`infra/evaluacion/README.md`, paso 5). Grafana sigue disponible por
túnel (`ssh -L 3001:localhost:3001`) para observar la corrida.

### 7.4 Cerrar

```bash
# Vuelven el límite y la recolección de producción.
docker compose -f compose.prod.yaml -f compose.monitoring.yaml up -d
docker compose -f compose.prod.yaml -f compose.monitoring.yaml down prometheus grafana cadvisor node-exporter
```

Los escenarios `login.js`, `listar-pagos.js`, `verificacion-recibo.js` y `validar-pago.js` quedan
como pruebas de humo de cada operación; no forman parte de la evaluación.

## 8. Operación

- Logs: `docker compose -f compose.prod.yaml logs -f api worker`.
- Cola de anclaje: `docker compose ... exec redis redis-cli keys 'bull:anclaje-recibos:*'`.
- Recibos fallidos: `POST /api/v1/recibos/:id/reintentar` (ADMIN) y, si es definitivo,
  `POST /api/v1/recibos/:id/anular` (ADMIN), que además anula on-chain cuando corresponde.
- Rotación de la cuenta operadora: procedimiento de §4.2 (`rotar-operadora.ts`).
- Saldo de la operadora: el worker lo lee al arrancar y cada 5 minutos, lo publica en Redis
  (`operadora:saldo`, TTL de 15 min) y en la métrica `oasis_operadora_saldo_pol`; bajo
  `UMBRAL_SALDO_OPERADORA_POL` registra `saldo-operadora-bajo` (nivel `warn`).
- Vencimiento de cuotas: el worker corre todos los días a las 00:05 de Guayaquil y registra
  `{ tarea: 'vencimiento-cuotas', actualizadas, duracionMs }`; si estuvo apagado, la siguiente
  ejecución se pone al día.
