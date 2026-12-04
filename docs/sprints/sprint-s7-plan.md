# Sprint S7 — Plan de implementación

- **Historias:** HT-05 Contenerización con Docker (13 h), HT-06 Despliegue en VPS con CI/CD (13 h),
  HT-07 Instrumentación y monitoreo (8 h) y HT-10 Evaluación de la eficiencia de desempeño (14 h).
- **Horas:** 48 h de backlog sobre 56 h de capacidad. El informe reporta solo las horas de backlog
  (D23). El scaffold ya trae el Dockerfile multi-stage, `compose.prod.yaml` con redes separadas,
  `compose.monitoring.yaml`, `bootstrap-vps.sh`, `deploy.yml`, `backup-db.sh` y las herramientas de
  la evaluación (sección 3).
- **Épicas:** EP-07 (HT-05, HT-06) y EP-08 (HT-07, HT-10).
- **Fechas:** 30/11/2026 – 11/12/2026 (tabla 6-1). **Hitos:** H4 `v1.0.0` desplegada por HTTPS en el
  VPS el 05/12; H6 evaluación ISO/IEC 25023 concluida el 08/12 (sección 11).
- **Nombre del sprint:** «Liberación y evaluación». Este plan se reescribió en la replanificación
  del 04/12/2026 (backlog v1.9; sección 1.1).
- **Rama:** `feat/sprint-s7-liberacion-evaluacion`. **Tres commits** (D21) y un solo PR.
- **Ejecuta:** la sesión principal con `subagent-driven-development` y los agentes de área de
  `.opencode/agents/` (sección 0.1). Los pasos en el VPS y en la evaluación los ejecuta el
  desarrollador (D19).
- **Precondición:** VPS, dominio con DNS, Brevo y Backblaze B2 contratados por el autor (S6 §10). Si
  faltan, aplica R1.

Este documento es el Sprint Backlog de S7. Las reglas generales están en `AGENTS.md`, el mapa
técnico en `CLAUDE.md` y las reglas de los módulos del API en `apps/api/src/modules/README.md`.
Cada agente lee los tres antes de empezar. La fuente de verdad está en `docs/referencia/`, que no se
edita: si algo de este plan la contradice, gana la referencia; detente y repórtalo.

**Cómo leer las tareas.** Cada tarea indica su **agente**, sus **archivos**, sus **skills**, el
comportamiento esperado, los casos borde, las pruebas que se escriben primero y su verificación. Los
bloques **Ejemplo (orientativo)** muestran la forma o la parte delicada; se adaptan al código real.

## 0. Reglas de ejecución

1. La sesión principal ejecuta las fases en orden: 0 → 1 → 2 → 3 → 4 → 5. Ningún agente arranca una
   fase por su cuenta. **El calendario manda:** `v1.0.0` desplegada el 05/12, mediciones el 06 y el
   07/12 y análisis el 08/12 (sección 1.1).
2. TDD en toda lógica nueva (`test-driven-development`): primero la prueba en rojo, luego el código.
   Antes de cerrar una fase, la sesión principal usa `verification-before-completion` y guarda la
   salida en el ledger.
3. Cada agente invoca al empezar las skills de su tarea en el orden de `AGENTS.md`: proceso →
   tecnología → `ponytail` decide el tamaño.
4. Tras cambiar `packages/shared/src`: `pnpm --filter @oasis/shared build` y borrar
   `apps/web/node_modules/.vite`. Este sprint no prevé cambios en `shared`.
5. Nunca se edita `docs/referencia/`.
6. **Tres commits (D21)**, hechos por la sesión principal, sin líneas de atribución: T11 (infra y
   herramientas), T22 (eventos de seguridad) y T24 (evidencia e informe). Antes, `git config user.name`
   debe ser `JohannCaizaguano`. **Sin push, PR ni etiquetas**: los hace el usuario.
7. No se adelanta trabajo de otros sprints; lo que exceda el alcance va como deuda al informe.
8. Comentarios solo para el porqué no obvio. Simplificaciones deliberadas con `ponytail:` (techo y
   salida).
9. En la fase paralela cada agente compila y prueba **solo su paquete** (`pnpm --filter …`); nadie
   ejecuta `pnpm -r build` ni `pnpm install` hasta que la sesión principal cierre la fase.
10. Sin dependencias nuevas previstas: k6 corre en contenedor y el análisis usa las de
    `infra/evaluacion/requirements.txt`. Si hiciera falta una, la instala la sesión principal.
11. **Acciones remotas (D19):** ninguna credencial del VPS, de GitHub, del DNS, de Brevo ni de B2 pasa
    por la IA. Cada comando remoto lo ejecuta el desarrollador con `! ssh oasis@<vps> '…'` (o en la
    consola del proveedor) en esta sesión; la sesión principal lo propone, espera la salida, la
    verifica y solo entonces propone el siguiente.
12. **Congelamiento (D1):** desde la etiqueta `v1.0.0` hasta el análisis del 08/12 no se cambia el
    código de `apps/` ni de `packages/`.
13. **Punto de control antes del commit 1 (D22):** la sesión principal se detiene en T10, presenta el
    resultado y espera un «aprobado» explícito.

### 0.1 Agentes y coordinación

| Agente           | Edita                                                              | Fases   | Tareas                       |
| ---------------- | ------------------------------------------------------------------ | ------- | ---------------------------- |
| sesión principal | archivos raíz (`.env*.example`), ledger                            | 0–5     | T0, T10, T11, T22, T24       |
| `documentacion`  | `docs/` (salvo `referencia/`), `CLAUDE.md`, `AGENTS.md`, READMEs   | 1, 4, 5 | T7, T18, T23                 |
| `infra`          | `infra/`, `compose.*.yaml`, `Dockerfile`s, `Caddyfile`, `.github/` | 1       | T1–T6                        |
| `backend-api`    | `apps/api/src/`, `apps/api/prisma/`                                | 5       | T19                          |
| `verificador`    | `apps/api/test/`, `apps/web/e2e/`                                  | 5       | T20                          |
| `revisor`        | nada (solo su nota del ledger)                                     | 2, 5    | T8, T21                      |
| desarrollador    | VPS, DNS, GitHub, Brevo, B2, billetera fría, máquina de carga      | 2–4     | pasos remotos de T9, T12–T17 |

```text
Fase 0  sesión principal ── T0 pendientes del S4 y del S6, rama, variables, precondición, línea base
Fase 1  ┌ infra ── T1 → T2 → T3 → T4 (contenedores, servidor, monitoreo) → T5 → T6 (carga y análisis)
        └ documentacion ── T7 (en paralelo)
Fase 2  revisor ── T8 → dueños corrigen · sesión principal + desarrollador ── T9 preparación del VPS ·
        sesión principal ── T10 DoD local y PUNTO DE CONTROL → T11 COMMIT 1
        ── el desarrollador hace push y etiqueta v1.0.0 ──
Fase 3  (H4, 05/12) T12 despliegue y TLS → T13 respaldos y restauración → T14 monitoreo en el VPS
Fase 4  T15 piloto (05/12) → T16 diez repeticiones (06–07/12) → T17 análisis (08/12, H6) →
        documentacion ── T18 informe de desempeño
Fase 5  (09–11/12) backend-api ── T19 eventos de seguridad → verificador ── T20 → revisor ── T21 →
        sesión principal ── T22 COMMIT 2 · documentacion ── T23 · sesión principal ── T24 informe y COMMIT 3
```

**Por qué este orden.** El VPS se prepara (T9) antes del commit porque no necesita el código; el
despliegue (T12) necesita las imágenes publicadas, que solo existen después del push y la etiqueta
del desarrollador. Los eventos de seguridad (T19) son código de la API y esperan al análisis (D1).

**Traspasos.** Cada agente cierra su tarea con una nota en `.superpowers/sdd/sprint-s7-plan/<agente>.md`
(qué hizo, salida resumida de sus comandos, desvíos con su motivo y lo que necesita el siguiente) y
responde a la sesión principal con un resumen corto. Las salidas de los comandos remotos van a
`.superpowers/sdd/sprint-s7-plan/servidor.md`, **sin secretos** (se recortan antes de guardarlas).

**Fronteras.** Si un agente necesita un cambio fuera de su carpeta, no lo hace: lo anota y la sesión
principal relanza al dueño. Si el `verificador` encuentra un bug de producto, deja la prueba en rojo
como evidencia.

**Frenos.** Si una decisión de la sección 2 deja de ser viable, la sesión principal se detiene e
invoca `grilling` con su recomendación. Los agentes no reabren decisiones.

### 0.2 Skills por tarea

| Momento                        | Agente           | Skills                                                                                                  |
| ------------------------------ | ---------------- | ------------------------------------------------------------------------------------------------------- |
| Todo el sprint                 | sesión principal | `subagent-driven-development`, `ponytail`, `verification-before-completion`; `grilling` solo como freno |
| Toda lógica nueva              | todos            | `test-driven-development`                                                                               |
| Fallo o prueba roja inesperada | todos            | `systematic-debugging`                                                                                  |
| T1–T6 contenedores y carga     | `infra`          | `bash-defensive-patterns`                                                                               |
| T7, T18 y T23 documentación    | `documentacion`  | `humanizador-es` al final de cada documento; `dataviz` para las gráficas del informe de desempeño       |
| T19 API                        | `backend-api`    | `nestjs-best-practices`, `nodejs-best-practices`, `nodejs-backend-patterns`                             |
| T20 e2e                        | `verificador`    | `nestjs-best-practices`                                                                                 |
| T8 y T21 revisión              | `revisor`        | `ponytail-review`, `security-review` (diff)                                                             |
| T9, T12–T17 servidor           | sesión principal | `bash-defensive-patterns`, `verification-before-completion`                                             |

**Sin worktrees ni commits por tarea.** Ledger en `.superpowers/sdd/sprint-s7-plan/` (ignorado por
git).

## 1. Alcance

### HT-05 — Contenerización con Docker (RNF-11, RNF-22, RNF-32, RNF-40)

- Dockerfile multi-stage del API con destinos runtime y migrator; imagen web basada en Caddy.
- `compose.dev` levanta PostgreSQL, Redis y el nodo de Hardhat.
- `compose.prod` separa las redes edge e internal, con healthchecks y límites de recursos.
- La clave de firma solo existe en el contenedor worker.
- `compose.prod` se levanta en local con imágenes construidas localmente.
- Contenedores sin root, con sistema de archivos de solo lectura, `cap_drop: ALL` y
  `no-new-privileges`.
- La aplicación usa un usuario de PostgreSQL sin DDL, las migraciones otro, y Redis exige
  contraseña.
- Grype analiza las imágenes en la CI y falla ante vulnerabilidades críticas.

### HT-06 — Despliegue en VPS con CI/CD (RNF-10, RNF-16, RNF-39)

- VPS endurecido: usuario no root, SSH solo con clave, ufw y fail2ban.
- Caddy obtiene y renueva el certificado TLS automáticamente.
- `deploy.yml` publica las imágenes en GHCR y despliega con prueba de humo.
- Respaldo diario con `pg_dump` rotado 7 días y restauración probada.
- La cuenta operadora tiene `REGISTRADOR_ROLE` en el contrato desplegado en Amoy.
- Respaldos cifrados con restic en almacenamiento externo compatible con S3, conservados 30 días,
  con la restauración del respaldo cifrado probada en un entorno limpio.

### HT-07 — Instrumentación y monitoreo (RNF-05, RNF-06, RNF-38)

- El API expone `/metrics` con histogramas de tiempo por ruta, solo en la red interna.
- `compose.monitoring` levanta Prometheus, Grafana, cAdvisor y node-exporter.
- Grafana tiene un tablero provisionado y no expone puertos públicos.
- Eventos de seguridad (logins fallidos, 401, 403 y 429, cambios de contraseña y de rol) con su
  `requestId` y sin datos personales ni secretos.
- Alertas por correo ante picos de logins fallidos o de respuestas 403 y 429.

### HT-10 — Evaluación de la eficiencia de desempeño (EC-01, EC-02, EC-03 y EC-09)

- Escenarios E1 (5 usuarios virtuales) y E2 (20) de k6 con tasa de llegada constante sobre listar
  pólizas (OP1), registrar póliza (OP2), registrar pago (OP3), validar pago (OP4) y verificar recibo
  (OP6); cinco repeticiones por escenario en orden sorteado, cada una con 1 min de calentamiento y
  5 min de medición.
- Se obtienen PTb-1-G a PTb-5-G y PRu-1-G a PRu-3-G según las fichas de medida.
- El tiempo de anclaje (OP5) y el gas medio se calculan a partir de la tabla Recibo.
- Se calculan el puntaje ponderado y el nivel de aceptación, cada medida se compara con su umbral y
  se contrasta la hipótesis en E2.

### 1.1 Cronograma de la evaluación y de los hitos

| Fecha          | Qué ocurre                                                                                     | Hito |
| -------------- | ---------------------------------------------------------------------------------------------- | ---- |
| 30/11 – 04/12  | Fases 0 a 2: contenedores, scripts, monitoreo, herramientas de carga, VPS preparado y commit 1 |      |
| 05/12 (sábado) | Etiqueta `v1.0.0` y despliegue por HTTPS; respaldo y monitoreo; **piloto** (no se cuenta)      | H4   |
| 06/12 – 07/12  | Diez repeticiones (cinco de E1 y cinco de E2) en el orden de `sortear_orden.py`                |      |
| 08/12          | Análisis con `analisis_eficiencia.py`; el informe de desempeño y el cierre de la evaluación    | H6   |
| 09/12 – 11/12  | Eventos de seguridad de HT-07 (código), revisión, informe y commits 2 y 3                      |      |

`v1.0.0` es lo que hay en `main` con el S6 (D1). Entre el piloto y el análisis no se cambia el código
evaluado. Los hitos H0 a H3 no cambian; H5 (monitoreo y seguridad) y H7 (aceptación) son del S8.

### 1.2 Pendientes heredados del S4 y del S6 (acciones del autor)

Pasan al S7 en la replanificación del 04/12/2026 (S6 §10 y §11; S4):

1. **HT-15.1:** crear la billetera fría y ejecutar `transferir-admin` en Amoy; guardar el txHash
   (ADR-021; `docs/despliegue.md` §4).
2. **Aceptación del Product Owner del S6** en la revisión del incremento.
3. **Política de datos v1.0** confirmada por Oasis Seguros (si cambia, se publica como 1.1 y los
   clientes la aceptan de nuevo).
4. **Pruebas manuales del S6** (S6 §11): el Excel real de Oasis en la importación, lector de pantalla
   en la política y en el asistente de importación, e impresión de un recibo a PDF A4.
5. **Contratar** el VPS (OVHcloud VPS-1), el dominio con su registro DNS A, Brevo (con SPF y DKIM) y
   Backblaze B2 (precondición del sprint).

La deuda técnica del S6 se reubica así: HU-31, la política de 8 contra 12 caracteres y `enMora` en
pólizas CANCELADA pasan al S8; el resto, a una versión posterior (S6 §9).

### Fuera de alcance (no implementar)

- HU-50 y HU-31 (S8); cabeceras finales, ZAP y límite en Redis (HT-08, S8). En el S7 el despliegue
  no incluye esas cabeceras.
- HU-17, HU-21, HU-30, HU-40, HU-41, HU-43, HU-44, HU-46, HU-47, HU-52 y HU-54 a HU-58: versión
  posterior.
- Cambios al código de `apps/` y `packages/` entre el piloto y el análisis (D1).

## 2. Decisiones tomadas (no reabrir)

| #   | Decisión                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Motivo                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| D1  | **Versión evaluada y congelamiento**: `v1.0.0` es lo que hay en `main` con el S6 y es la versión que mide HT-10. Entre el piloto (05/12) y el análisis (08/12) no cambia el código de `apps/` ni de `packages/`. La etiqueta la crea el autor. Los archivos de contenedores, despliegue y monitoreo de HT-05, HT-06 y HT-07 (`Dockerfile`, `compose.*.yaml`, `infra/`, `.github/`) no son código evaluado y entran antes de la etiqueta. El código nuevo de la API (eventos de seguridad de HT-07, D13) se integra después del análisis y sale con la `v1.1.0` (S8).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | La evaluación mide una sola versión y no se contamina con cambios (replanificación del 04/12).              |
| D2  | **Endurecimiento de contenedores**: en `compose.prod.yaml`, todos los servicios con `read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]` y `tmpfs` donde escriben (`/tmp`; PostgreSQL además `/var/run/postgresql`; Caddy `/config` y `/data` como volúmenes). Usuarios: API y worker `oasis` (ya en el Dockerfile), PostgreSQL `user: "70:70"` (alpine), Redis `user: "999:999"`, Caddy con `cap_add: [NET_BIND_SERVICE]` como única excepción y usuario no root. Toda excepción lleva su motivo escrito junto al servicio.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Criterio literal de HT-05.                                                                                  |
| D3  | **Dos usuarios de PostgreSQL**: `oasis_migrator` (dueño del esquema, DDL) y `oasis_app` (`SELECT, INSERT, UPDATE` en todas las tablas y `USAGE` en secuencias, más `DELETE` solo en `cuota`, la única tabla con borrado legítimo, ADR-020). Script `infra/postgres/init/01-roles.sh` (al crear el volumen) y `ALTER DEFAULT PRIVILEGES FOR ROLE oasis_migrator` para las tablas futuras. Como el esquema no cambia (D1), el `DELETE` sobre `cuota` lo concede `deploy.sh` con `psql` después de `migrate`, de forma idempotente. El servicio `migrate` usa `MIGRATION_DATABASE_URL`; API y worker, `DATABASE_URL` con `oasis_app`. Una prueba en compose comprueba que `oasis_app` no puede `CREATE TABLE` ni `DELETE FROM "pago"` (nombres físicos, ADR-032).                                                                                                                                                                                                                                                                                                    | Defensa en profundidad de RN-09 a nivel de base.                                                            |
| D4  | **Redis con contraseña**: `REDIS_PASSWORD` en `.env.prod` (`--requirepass` y `REDIS_URL=redis://:<pass>@redis:6379`); `compose.dev` también la exige para que el código no dependa de un Redis abierto.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Criterio literal.                                                                                           |
| D5  | **Grype** en `deploy.yml` y en un job de `ci.yml` sobre las imágenes construidas sin publicar: `anchore/scan-action` fijada por SHA con `severity-cutoff: critical` y `fail-build: true`, sobre las tres imágenes (api, migrator, web). Las imágenes base se fijan por digest.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Criterio literal; Renovate (HT-14) actualiza los digest.                                                    |
| D6  | **Prueba local de producción**: `infra/scripts/prod-local.sh` construye las tres imágenes con etiqueta `local`, genera un `.env.prod.local` con secretos aleatorios y un nodo Hardhat aparte, levanta `compose.prod.yaml` con un override `compose.prod.local.yaml` (Caddy con `tls internal` y `localhost`) y corre la prueba de humo (`/api/v1/health`, `/`, login del seed). Termina con `down -v`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Criterio «compose.prod se levanta en local».                                                                |
| D7  | **VPS**: `bootstrap-vps.sh` (existente) se completa y se hace idempotente: usuario `oasis` con sudo, SSH solo con clave y sin root, ufw (22, 80, 443), fail2ban para `sshd`, `unattended-upgrades`, Docker desde el repositorio oficial y el usuario de despliegue en el grupo `docker`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Criterio literal.                                                                                           |
| D8  | **Despliegue**: `deploy.yml` se dispara con una etiqueta `v*` o con `workflow_dispatch`, en el entorno `production` de GitHub con aprobación del autor; construye, escanea (D5), publica en GHCR, entra por SSH (clave de despliegue de solo ese usuario, `known_hosts` fijado), ejecuta `infra/scripts/deploy.sh` (`pull`, `migrate`, `up -d`) y la prueba de humo (`https://<dominio>/api/v1/health` y la SPA); si la prueba falla, `deploy.sh` vuelve a la etiqueta anterior. Secretos solo en GitHub Environments y en `.env.prod`/`.env.worker` del servidor (permisos 600).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | RNF-10, RNF-16; reversión sin intervención manual.                                                          |
| D9  | **Respaldos**: `backup-db.sh` (local, 7 días) se mantiene; nuevo `infra/scripts/backup-restic.sh` (`pg_dump -Fc` con `oasis_migrator` → `restic backup --stdin` a Backblaze B2 por su API S3; `restic forget --keep-daily 30 --prune`; `restic check` semanal). Contraseña de restic y llaves de B2 en `/etc/oasis/restic.env` (600). Timer de systemd diario a las 03:00 (`infra/systemd/oasis-backup.{service,timer}`). Restauración: `restore-restic.sh` sobre un contenedor PostgreSQL efímero limpio, con verificación de conteos por tabla contra el origen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Criterio literal (cifrado, externo, 30 días, restauración probada).                                         |
| D10 | **Amoy en producción**: la cuenta operadora de producción es **nueva** (no la de desarrollo); el autor le otorga `REGISTRADOR_ROLE` con la billetera fría (HT-15, ADR-021) usando `grant-registrador.ts`; su clave solo en `.env.worker` del servidor. `CONTRACT_ADDRESS` es el contrato desplegado en S1. La cuenta se fondea con POL de prueba y el panel de HU-42 debe mostrarla sobre el umbral.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | ADR-006 y HT-15.                                                                                            |
| D11 | **Correo en producción**: Brevo por SMTP (`smtp-relay.brevo.com:587`, STARTTLS) con remitente del dominio verificado (SPF, DKIM y DMARC `p=none` al inicio); variables en `.env.worker`. Una prueba de humo crea una cuenta de cliente de prueba a la cuenta del autor (HU-05) y comprueba que el correo `cuenta-creada` llega por Brevo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Acuerdo del grilling; el código no se ata al proveedor.                                                     |
| D12 | **Monitoreo en el VPS (HT-07)**: `compose.monitoring.yaml` se despliega junto a producción con límites de recursos (Prometheus 256 MB, Grafana 256 MB, cAdvisor 128 MB, node-exporter 64 MB), retención de Prometheus de 15 días y los endurecimientos de HT-05 donde la imagen lo permita (cAdvisor y node-exporter necesitan montajes de solo lectura del host; se documentan como excepción). `/metrics` queda excluido en Caddy y Grafana sin puertos públicos (túnel SSH). Se despliega **antes** de la evaluación: es la fuente de las medidas de CPU, memoria y disco (D18).                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Medición de HT-10 sobre el entorno real.                                                                    |
| D13 | **Eventos de seguridad (HT-07)**: interceptor y filtro de excepciones registran con pino `{ evento: 'seguridad', tipo, requestId, ruta, metodo, usuarioId?, ipRed }`, con `tipo` en `LOGIN_FALLIDO`, `NO_AUTENTICADO` (401), `PROHIBIDO` (403), `LIMITE` (429), `CAMBIO_CONTRASENA` y `CAMBIO_ROL` (`RESTABLECER` llega con HU-31, S8). `ipRed` es la IP truncada (/24 en IPv4, /48 en IPv6); nunca correo, nombre, identificación ni el cuerpo de la petición. La redacción de pino suma `req.body.token`. Contador Prometheus `oasis_eventos_seguridad_total{tipo}` en el API. Es código de la API: se desarrolla en la Fase 5, después del análisis (D1), y sale con la `v1.1.0`.                                                                                                                                                                                                                                                                                                                                                                              | Criterio sin datos personales; las alertas leen métricas, no logs.                                          |
| D14 | **Alertas (HT-07)**: reglas de Grafana provisionadas (`infra/monitoring/grafana/provisioning/alerting/`): `rate(oasis_eventos_seguridad_total{tipo="LOGIN_FALLIDO"}[5m]) * 300 > 20` y la misma forma con `tipo=~"PROHIBIDO\|LIMITE"` y umbral 50, con 5 min de pendiente y `noDataState: OK` (el contador existe desde la `v1.1.0`); punto de contacto por correo con el SMTP de Brevo (`GF_SMTP_*`) al correo del autor y al de la gerencia de Oasis (lo da el desarrollador). Grafana sin puertos públicos: se accede con un túnel SSH (`ssh -L 3001:localhost:3001`). Las reglas se provisionan en la Fase 1 y su prueba con correo real se hace al desplegar la `v1.1.0` (S8, T0 y T14 de ese plan).                                                                                                                                                                                                                                                                                                                                                         | Criterio literal; umbrales iniciales ajustables tras la aceptación.                                         |
| D15 | **Entorno de la medición (tabla 8-1 de la arquitectura)**: el VPS-1 es el entorno «Pruebas» (`compose.prod` + `compose.monitoring`, Amoy) y mide la `v1.0.0` con `compose.evaluacion.yaml` encima (Prometheus cada 1 s y límite global de 1 800 solicitudes por minuto), con el mismo entorno de la tabla 3-4 del trabajo de titulación (VPS OVHcloud; k6 en un equipo externo). Todavía no hay datos reales —Oasis los carga en el S8 (HT-09)—, así que se mide en el mismo stack: antes de cada repetición, `infra/k6/sembrar-evaluacion.ts` deja la base con datos sintéticos (5 000 clientes, 8 000 pólizas, 40 000 pagos y sus recibos, válidos por RN-11), y al terminar el análisis se vacían los volúmenes (`down -v`) y se vuelve a aplicar `migrate deploy` para que Oasis cargue sus datos sobre una base limpia. Los recibos de la evaluación se anclan en Amoy con la cuenta operadora de D10 (en la cadena solo hay un identificador opaco y un hash con sal, ADR-004). k6 corre desde **otra máquina** (no el VPS) con `grafana/k6` en contenedor. | No mezcla datos reales con sintéticos porque aún no existen; respeta la tabla 8-1 sin duplicar el servidor. |
| D16 | **Escenarios (capítulo III, tablas 3-5 y 3-6)**: E1, 5 solicitudes/s repartidas entre OP1, OP2, OP3 y OP6 y una validación (OP4) cada 10 s; E2, 20 solicitudes/s y una validación cada 5 s. Tasa de llegada constante sin rampa; cada repetición con 1 min de calentamiento (no se analiza) y 5 min de medición; cinco repeticiones por escenario en orden sorteado (`sortear_orden.py`). Antes, el **piloto** del 05/12 corre una repetición de cada escenario completa; sirve para ajustar la siembra y las exportaciones y **no se cuenta**. Los pagos que valida OP4 se crean en `setup()`; la verificación usa códigos de la base sembrada.                                                                                                                                                                                                                                                                                                                                                                                                                  | Mismas condiciones que la operacionalización del trabajo de titulación.                                     |
| D17 | **Medidas ISO/IEC 25023:2016 y umbrales** (fichas del Anexo B del trabajo de titulación): PTb-1-G descriptiva; PTb-2-G = p95 de `http_req_waiting` / 1 s ≤ 1 en cada operación síncrona (EC-01 y EC-02); PTb-4-G = media del anclaje / 30 s ≤ 1 y p95 ≤ 60 s (EC-03), a partir de PTb-3-G (`ancladoEn − creadoEn`); PTb-5-G ≥ 0,95 λ (4,85 y 19,19 solicitudes/s); PRu-1-G, PRu-2-G y PRu-3-G ≤ 0,70, y API + worker ≤ 1 GB (EC-09). Muestras aleatorias de 385 con semilla fija; puntaje P con los pesos del AHP (20, 10, 40, 5, 10 y 15 %) y nivel satisfactorio con P ≥ 60 y todas las medidas en su umbral. La capacidad (PCa-2-G) no forma parte de la evaluación. Además, gas medio por registro.                                                                                                                                                                                                                                                                                                                                                           | Fórmulas y umbrales trazables para el Capítulo IV (capítulo III, 23/11).                                    |
| D18 | **Extracción y análisis**: k6 exporta `--out json` por repetición e `inicio.txt`; `infra/evaluacion/exportar_prometheus.py` lee de Prometheus (recolección cada 1 s) CPU y memoria de los cinco contenedores, memoria de API + worker y ocupación del disco; `recibos.sql` exporta los recibos; `infra/evaluacion/analisis_eficiencia.py` (Python 3.12, pandas 3.0.3 y SciPy 1.16.1) calcula medidas, intervalos de confianza del 95 %, puntaje, nivel e hipótesis y escribe los CSV en `docs/evaluacion/desempeno/`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Datos exportados y contrastables; mismo script que el Anexo B.                                              |
| D19 | **Ejecución remota**: la IA prepara y prueba en local todos los scripts y un procedimiento paso a paso en `docs/despliegue.md`. El desarrollador ejecuta cada comando remoto con `! ssh oasis@<vps> '…'` en esta sesión (o en la consola del proveedor, del DNS, de GitHub, de Brevo o de B2), la sesión principal verifica la salida y solo entonces propone el siguiente. Ninguna credencial del servidor pasa por la IA; los secretos los genera y los guarda el desarrollador.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Cada paso remoto queda confirmado y su salida sirve de evidencia (grilling del 24/10).                      |
| D20 | **Pruebas:** TDD de la siembra determinista (semilla fija), del análisis (las ocho medidas sin nulos) y de los eventos de seguridad (sin datos personales); e2e `eventos-seguridad`; `permisos-bd` en `prod-local.sh`; prueba de humo en el VPS y el piloto de HT-10. No hay pruebas Playwright nuevas: el sprint no cambia la interfaz.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Evidencia por criterio (sección 12).                                                                        |
| D21 | **Commits**: el commit 1 (T11) lleva HT-05, HT-06, el monitoreo de HT-07 y las herramientas de HT-10, antes de la etiqueta `v1.0.0` y del despliegue; el commit 2 (T22, `feat(api): …`) lleva los eventos de seguridad y las métricas, después del análisis (D1); el commit 3 (T24, `docs(docs): …`) lleva la evidencia del despliegue, los resultados de la evaluación y el informe. Un solo PR.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | La evidencia llega después del código y el código evaluado no cambia durante la medición.                   |
| D22 | **Punto de control antes del commit 1** (T10): la sesión principal se detiene, presenta el resultado de la Definición de Terminado local (`prod-local.sh`, Grype, `shellcheck`) y espera un «aprobado» explícito.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | El commit 1 define lo que se despliega y se mide.                                                           |
| D23 | **Horas:** el informe reporta solo las horas de backlog por historia (sección 13).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Criterio del proyecto.                                                                                      |

## 3. Estado de partida (a confirmar en T0)

- **Contenedores:** `apps/api/Dockerfile` con destinos `migrator` y `runtime` y `USER oasis`; imagen
  web con Caddy; `compose.dev.yaml` con PostgreSQL, Redis y Hardhat (y Mailpit desde S6);
  `compose.prod.yaml` con redes `edge` e `internal`, límites, healthchecks y la clave solo en el
  worker (`.env.worker`). Faltan D2, D3, D4 y Grype. `postgres:17-alpine` y `redis:7-alpine` corren
  como root.
- **Servidor:** `infra/scripts/bootstrap-vps.sh` (ssh, ufw, fail2ban), `deploy.sh`, `backup-db.sh`
  (7 días) y `restore-db.sh`; `deploy.yml` con GHCR, SSH y prueba de humo. Faltan restic, B2, 30
  días, la restauración probada y la reversión automática.
- **Monitoreo:** `/metrics` excluido en Caddy, interceptor de histogramas por ruta,
  `compose.monitoring.yaml` con los cuatro servicios, tablero provisionado y redacción de pino.
  Faltan las reglas de alerta (D14) y los eventos de seguridad (D13); el monitoreo no está
  desplegado en el VPS.
- **Evaluación:** `infra/k6/evaluacion.js` (E1 y E2) y `infra/evaluacion/` con
  `compose.evaluacion.yaml`, `sortear_orden.py`, `exportar_prometheus.py`, `recibos.sql` y
  `analisis_eficiencia.py`. Falta `infra/k6/sembrar-evaluacion.ts` (D15).
- **Precondición** del autor: VPS, dominio con DNS, Brevo y B2.

## 4. Fase 0 — Preparación (sesión principal)

### T0. Pendientes del S4 y del S6, rama, variables, precondición y línea base

1. **Pendientes:** lee `docs/sprints/sprint-s6.md` (§9 a §11) y la sección 1.2; anota en el ledger
   cuáles de las acciones del autor siguen abiertas. Si trae historias completas, detente e invoca
   `grilling`.
2. **Rama** `feat/sprint-s7-liberacion-evaluacion` desde `main` con el S6 fusionado. Si `main` tiene
   cambios sin commit del desarrollador, detente y pregunta.
3. **Variables:** `.env.example` (`REDIS_PASSWORD`, `MIGRATION_DATABASE_URL`) y `.env.worker.example`
   (SMTP de Brevo como comentario); `GF_SMTP_*` y `GF_ALERT_EMAILS` en el ejemplo de entorno del
   monitoreo. El correo de la gerencia de Oasis para las alertas lo da el desarrollador y no se
   versiona.
4. **Precondición:** pregunta al desarrollador si el VPS, el dominio con DNS, Brevo y B2 están listos
   y si la máquina de carga (fuera del VPS) está disponible para el 05/12. Si no, aplica R1 y anótalo
   en el ledger.
5. **Línea base:** `pnpm install --frozen-lockfile`, `pnpm -r build`, `pnpm -r typecheck`,
   `pnpm test`; totales en el ledger. Si algo está rojo, detente.

## 5. Fase 1 — Contenedores, servidor, monitoreo y herramientas de carga

Dos carriles en un mismo mensaje: `infra` (T1–T6) y `documentacion` (T7). Todo se prueba en local.
Esta fase no cambia código de `apps/` ni de `packages/` (D1).

### T1. Contenedores endurecidos (`infra`, HT-05)

- **Archivos:** `compose.prod.yaml`, `compose.dev.yaml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`
  (o el de Caddy), `infra/postgres/init/01-roles.sh` (nuevo).
- **Cambios:** D2, D3 y D4; servicio `migrate` con `MIGRATION_DATABASE_URL`;
  imágenes base por digest.
- **Verificación:** `docker.exe compose -f compose.prod.yaml config` sin errores; `docker inspect` de
  cada contenedor muestra usuario no root, `ReadonlyRootfs: true`, `CapDrop: [ALL]` y
  `no-new-privileges`; `redis-cli` sin contraseña → `NOAUTH`.

**Ejemplo (orientativo):**

```yaml
x-endurecido: &endurecido
  read_only: true
  cap_drop: [ALL]
  security_opt: [no-new-privileges:true]
  tmpfs: [/tmp]

services:
  redis:
    <<: *endurecido
    image: redis:7-alpine@sha256:<digest>
    user: '999:999'
    command: ['redis-server', '--appendonly', 'yes', '--requirepass', '${REDIS_PASSWORD:?}']
    volumes: [redis-data:/data]
    networks: [internal]
```

```bash
# infra/postgres/init/01-roles.sh (fragmento)
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<SQL
CREATE ROLE oasis_app LOGIN PASSWORD '${OASIS_APP_PASSWORD}';
GRANT USAGE ON SCHEMA public TO oasis_app;
ALTER DEFAULT PRIVILEGES FOR ROLE oasis_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE ON TABLES TO oasis_app;
ALTER DEFAULT PRIVILEGES FOR ROLE oasis_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO oasis_app;
SQL
```

El `DELETE` sobre `cuota` lo concede `deploy.sh` después de `migrate`, porque la tabla ya existe y el esquema no cambia (D3).

### T2. Prueba local de producción y Grype (`infra`, HT-05)

- **Archivos:** `infra/scripts/prod-local.sh`, `compose.prod.local.yaml` (D6), `.github/workflows/ci.yml`
  (job `imagenes`: construye las tres imágenes sin publicar y corre Grype) y `deploy.yml` (Grype antes
  de publicar, D5).
- **Prueba de permisos de base (D3):** `prod-local.sh` ejecuta, con `oasis_app`, `CREATE TABLE x()` y
  `DELETE FROM "pago"` y exige que ambos fallen.
- **Verificación:** `bash infra/scripts/prod-local.sh` termina en verde; Grype sin críticas (o con la
  base actualizada hasta lograrlo).

### T3. Scripts del servidor (`infra`, HT-06)

- **Archivos:** `infra/scripts/bootstrap-vps.sh` (D7), `deploy.sh` (D8, con reversión y el `GRANT
DELETE` de D3, y también despliega el monitoreo), `backup-restic.sh` y `restore-restic.sh` (D9),
  `infra/systemd/oasis-backup.{service,timer}`, `.github/workflows/deploy.yml` (entorno `production`,
  `workflow_dispatch`, etiquetas `v*`, Grype y prueba de humo).
- Todos los scripts con `set -Eeuo pipefail`, `trap` de limpieza, `shellcheck` sin avisos,
  idempotentes y con `--dry-run` donde tenga sentido; ninguno imprime secretos.
- **Prueba local:** `bootstrap-vps.sh --dry-run` en un contenedor Debian; `deploy.sh` y la reversión
  contra el compose de `prod-local.sh` (una imagen rota a propósito vuelve a la anterior);
  `backup-restic.sh` y `restore-restic.sh` contra un repositorio restic local (`RESTIC_REPOSITORY`
  en un directorio temporal).

### T4. Monitoreo del servidor (`infra`, HT-07)

- **Archivos:** `compose.monitoring.yaml` (D12: límites, retención de 15 días, `GF_SMTP_*` y
  `GF_ALERT_EMAILS` desde un archivo de entorno del servidor, sin puertos publicados),
  `infra/monitoring/grafana/provisioning/alerting/` (reglas y punto de contacto de D14),
  `infra/scripts/deploy.sh` (despliega también el monitoreo).
- **Verificación:** en `prod-local`, `docker compose port` de Grafana vacío; `curl` a `/metrics` por
  Caddy → 404; Prometheus con los cuatro objetivos arriba; `promtool check rules` sin errores.

### T5. Siembra y escenarios de carga (`infra`, HT-10)

- **Ya en el repositorio:** `infra/k6/evaluacion.js` (E1 y E2, D16) y
  `infra/evaluacion/compose.evaluacion.yaml` (Prometheus cada 1 s y límite global de 1 800
  solicitudes por minuto).
- **Falta:** `infra/k6/sembrar-evaluacion.ts` (D15), que carga los mismos datos sintéticos antes de
  cada repetición, y la comprobación de que la cola de anclaje está vacía antes de medir.
- **Prueba local:** `evaluacion.js` contra `prod-local` con `ESCENARIO=E1`; la siembra termina en
  menos de 10 min y es determinista (semilla fija).

### T6. Extracción y análisis (`infra`, HT-10)

- **Ya en el repositorio:** `exportar_prometheus.py`, `recibos.sql`, `sortear_orden.py` y
  `analisis_eficiencia.py` en `infra/evaluacion/` (D18).
- **Verificación:** contra la corrida de humo, los CSV tienen las ocho medidas sin valores nulos y
  `hipotesis.csv` marca «cumple» o «no cumple» por condición.

### T7. Contraste de ADR y guía del VPS (`documentacion`, HT-06)

- ADR-026 (respaldos) y ADR-009 (Caddy) se contrastan con D8, D9 y D12 y se ajustan solo si el plan
  las precisó.
- `docs/despliegue.md`: borrador del procedimiento paso a paso del VPS (D7 a D12, en el orden de T9
  y T12 a T14) que el desarrollador ejecutará.

**Cierre de la Fase 1 (sesión principal):** `pnpm -r build`, `lint`, `format:check`, `typecheck`,
`deps:check`, `pnpm test`; `bash infra/scripts/prod-local.sh`; corrida de humo de k6.

## 6. Fase 2 — Revisión, servidor y commit 1

### T8. Revisión (`revisor` y dueños)

- Contra la sección 2, los criterios, `AGENTS.md`, `ponytail-review` y `security-review`. Atención:
  contenedores endurecidos sin excepciones injustificadas; permisos de `oasis_app`; secretos fuera del
  repositorio y de los logs; reversión de `deploy.sh`; `shellcheck`; que la siembra y los escenarios
  k6 nunca apunten a un entorno que no sea el de la evaluación; que los scripts de
  `infra/evaluacion/` no tengan acciones destructivas; que no cambie código de `apps/` ni de
  `packages/` (D1).
- Una ronda de confirmación como máximo; después se repiten los cierres de la Fase 1.

### T9. Preparación del VPS (sesión principal + desarrollador, HT-06)

Sigue D19: la sesión principal propone cada comando, el desarrollador lo ejecuta y la salida se
verifica antes del siguiente.

1. **Acceso:** el desarrollador crea su clave SSH (si no la tiene) y entra al VPS con el usuario que
   da el proveedor.
2. **Endurecimiento:** copia y ejecuta `bootstrap-vps.sh` (D7). Comprobaciones: `ssh root@<vps>`
   rechazado, acceso con contraseña rechazado, `sudo ufw status` (22, 80, 443),
   `sudo fail2ban-client status sshd`, `systemctl is-enabled unattended-upgrades`, `docker version`.
3. **DNS:** registro A del dominio al VPS; `dig +short <dominio>` devuelve su IP.
4. **Secretos del servidor:** el desarrollador crea `/opt/oasis/.env.prod`, `/opt/oasis/.env.worker` y
   `/etc/oasis/restic.env` con permisos 600 a partir de los `.example`; la sesión principal solo
   verifica con `stat -c '%a %U' …` y `grep -c '=' …` (nunca con `cat`).
5. **Cuenta operadora de producción (D10):** el desarrollador genera la cuenta nueva, la fondea con POL
   de Amoy y, con la billetera fría, ejecuta `grant-registrador.ts`; guarda el txHash.
6. **Brevo (D11):** dominio remitente verificado con SPF, DKIM y DMARC; `dig TXT` lo confirma.
7. **GitHub:** entorno `production` con aprobación del desarrollador y sus secretos (`SSH_HOST`,
   `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS`).
8. **Timers:** instala las unidades de `infra/systemd/` (se activan en T13).

### T10. Definición de Terminado local y punto de control (sesión principal)

```bash
pnpm install --frozen-lockfile
pnpm -r build && pnpm -r lint && pnpm format:check && pnpm -r typecheck
pnpm deps:check && pnpm deps:check:negativo
pnpm test
docker.exe compose -f compose.dev.yaml up -d
pnpm dev:chain
pnpm --filter @oasis/api exec prisma migrate deploy
pnpm --filter @oasis/api seed
pnpm test:e2e
bash infra/scripts/prod-local.sh
shellcheck infra/scripts/*.sh
```

**Punto de control (D22):** presenta el resultado de la Definición de Terminado y de `prod-local.sh`
(con los `docker inspect` y Grype). Espera «aprobado» o ajustes.

### T11. Commit 1 y etiqueta (sesión principal)

Revisa con `git status` que no entren `.env*` reales, `.superpowers/`, `.agents/`, `.claude/` ni
`*.docx`. Solo con el «aprobado» de T10:

```bash
git add -A
git commit -F - <<'EOF'
feat(infra): completar contenedores, despliegue, monitoreo y herramientas de evaluación del S7

- HT-05: contenedores sin root, de solo lectura y sin capacidades; usuarios de base separados;
  Redis con contraseña; Grype en la CI.
- HT-06: VPS endurecido, despliegue con reversión y respaldos cifrados con restic.
- HT-07: monitoreo en el servidor con reglas de alerta provisionadas.
- HT-10: siembra y escenarios de carga y análisis de la evaluación.

Refs: HT-05, HT-06, HT-07, HT-10
EOF
```

Pide al desarrollador el push de la rama, su fusión a `main` y la etiqueta `v1.0.0` (o el
`workflow_dispatch`). La etiqueta apunta a un `main` cuyo código de `apps/` y `packages/` es el del
cierre del S6 (D1).

## 7. Fase 3 — Despliegue de `v1.0.0` (H4, 05/12)

### T12. Despliegue y TLS (sesión principal + desarrollador, HT-06)

1. El desarrollador aprueba el despliegue en el entorno `production`; la sesión principal sigue la
   ejecución (`gh run watch`) y anota el enlace.
2. **TLS:** `curl -sI https://<dominio>` con HTTP/2 y certificado de Let's Encrypt
   (`openssl s_client -connect <dominio>:443 -servername <dominio> | openssl x509 -noout -issuer -dates`).
3. **Prueba de humo:** `/api/v1/health`, la SPA y el login.
4. **Seed mínimo de producción:** solo el ADMIN inicial con contraseña temporal (S6 D2) y los
   catálogos; ningún dato de prueba.
5. **Correo real (D11):** crear una cuenta de cliente de prueba a la cuenta del desarrollador; llega
   por Brevo, no a spam, con SPF y DKIM `pass` en las cabeceras.
6. **Anclaje real:** validar un pago de prueba (luego se anula con HU-27) y ver el recibo ANCLADO en
   Amoy y el saldo de la operadora sobre el umbral.

**H4:** `v1.0.0` desplegada por HTTPS con la prueba de humo en verde.

### T13. Respaldos y restauración (sesión principal + desarrollador, HT-06)

- Activa los timers de D9; ejecuta un respaldo manual; `restic snapshots` muestra el snapshot en B2.
- Restaura el **respaldo cifrado** en un entorno limpio (otra máquina o un contenedor nuevo sin
  volúmenes) con `restore-restic.sh` y compara los conteos por tabla; prueba también `restore-db.sh`
  con el respaldo local de 7 días.

### T14. Monitoreo en el VPS (sesión principal + desarrollador, HT-07)

- Levanta `compose.monitoring` junto a producción (D12); `curl https://<dominio>/metrics` → 404;
  `docker compose port` de Grafana vacío.
- Túnel SSH (`ssh -L 3001:localhost:3001`): Prometheus con los cuatro objetivos arriba, tablero con
  datos y reglas de alerta cargadas (sin datos del contador hasta la `v1.1.0`).

## 8. Fase 4 — Evaluación de la eficiencia de desempeño (HT-10)

Sigue D15 a D18 paso a paso; cada comando lo propone la sesión principal y lo ejecuta el
desarrollador. El código no cambia entre el piloto y el análisis (D1).

### T15. Piloto (sesión principal + desarrollador, 05/12)

1. Respaldo del día verificado (`restic snapshots`).
2. Levanta `compose.evaluacion.yaml` sobre `compose.prod` y `compose.monitoring`; comprueba que
   Prometheus recolecta cada 1 s.
3. Siembra (`sembrar-evaluacion.ts`) y conteos; cola de anclaje vacía.
4. Desde la máquina externa, una repetición de E1 y una de E2 con `evaluacion.js`;
   `exportar_prometheus.py` y `recibos.sql`; `analisis_eficiencia.py` sobre ese piloto para validar
   que los CSV salen completos.
5. Ajusta la siembra o las exportaciones si hace falta. **El piloto no se cuenta.**

### T16. Diez repeticiones (sesión principal + desarrollador, 06 y 07/12)

1. Orden: `python infra/evaluacion/sortear_orden.py` (una sola vez, semilla fija).
2. Por repetición y en ese orden: siembra y conteos → cola de anclaje vacía → `evaluacion.js` desde la
   máquina externa → esperar a que los recibos pendientes se anclen → `exportar_prometheus.py` y
   `recibos.sql`.
3. Cinco repeticiones de E1 y cinco de E2. Una repetición fallida se repite y el informe lo declara.

### T17. Análisis (sesión principal + desarrollador, 08/12, H6)

1. `analisis_eficiencia.py` con resultados en `docs/evaluacion/desempeno/`.
2. Vacía los volúmenes de la evaluación (`down -v`), vuelve a levantar `compose.prod` y
   `compose.monitoring` sin `compose.evaluacion.yaml`, aplica `migrate deploy` y repite la prueba de
   humo: la base queda limpia para los datos reales del S8.
3. A partir de aquí se levanta el congelamiento (D1).

**H6:** evaluación ISO/IEC 25023 concluida con las ocho medidas, el puntaje y la hipótesis.

### T18. Informe de desempeño (`documentacion`, HT-10)

- `docs/evaluacion/desempeno/informe-desempeno.md`: entorno (VPS-1, versión `v1.0.0`, datos
  sintéticos y su volumen), método (escenarios, piloto, repeticiones, fórmulas de D17), resultados por
  métrica y escenario contra su umbral (cumple o no), latencia de anclaje y gas medio, gráficas,
  amenazas a la validez (una sola máquina de carga, red pública, Amoy compartida) y conclusiones. Es
  el insumo del Capítulo IV.

## 9. Fase 5 — Eventos de seguridad y cierre (09–11/12)

### T19. Eventos de seguridad y métricas (`backend-api`, HT-07; TDD)

- **Archivos:** `common/seguridad/eventos-seguridad.ts` (registro y contador),
  `common/filters/all-exceptions.filter.ts` (401, 403, 429), los casos de uso de login y de cambios
  de contraseña y de rol, `MetricsModule`, la configuración de redacción de pino.
- **Comportamiento:** D13.
- **Pruebas primero:** un login fallido registra `LOGIN_FALLIDO` con `requestId` y sin el correo; un
  403 registra `PROHIBIDO`; la IP sale truncada (`190.152.10.0/24`); el contador sube; un cuerpo con
  `token` sale como `[Redacted]`.
- **Cierre de carril:** `lint`, `typecheck`, `test`, `deps:check`; coberturas de `@Roles` y
  `@Auditar`.

### T20. e2e de los eventos (`verificador`)

- `eventos-seguridad.e2e-spec.ts`: login fallido, 401, 403 y 429 producen su evento y su contador sin
  datos personales; `rutas-declaradas` sin cambios.

### T21. Revisión final (`revisor` y dueños)

- Con `security-review` sobre el diff de T19 y T20: datos personales fuera de los eventos, redacción
  de pino, contador sin cardinalidad abierta. Una ronda de confirmación como máximo.

### T22. Commit 2 (sesión principal)

```bash
git add -A
git commit -m "feat(api): registrar eventos de seguridad sin datos personales y exponer su contador"
```

La etiqueta de esta versión la crea el autor con el S8 (`v1.1.0`); en el S7 el código no se despliega.

### T23. Documentación (`documentacion`)

- **`docs/despliegue.md`:** puesta en marcha del VPS paso a paso (D7 a D12, en el orden de T9 y T12 a
  T14), variables por archivo, usuarios de PostgreSQL, respaldos y restauración, reversión de un
  despliegue, monitoreo y túnel a Grafana, rotación de secretos (enlaza el plan de incidentes de
  HT-16), y la evaluación (§7) con las fechas del sprint.
- **`CLAUDE.md`:** endurecimiento de compose, dos usuarios de base, Redis con contraseña, eventos de
  seguridad y las herramientas de la evaluación.
- **`docs/proteccion-datos/encargados.md`:** datos reales de los encargados (proveedor del VPS,
  Brevo, Backblaze y RPC).
- **ADR:** ajustes que T7 o la ejecución hayan dejado pendientes.
- **`docs/sprints/README.md`:** estado del S7.

### T24. Informe y commit 3 (sesión principal)

`docs/sprints/sprint-s7.md` con la estructura de `sprint-s6.md`: criterios con evidencia (sección
12), DoD, decisiones y discrepancias (versión evaluada y congelamiento, ejecución remota, tres
commits, eventos de seguridad con la `v1.1.0`), **horas de backlog** (sección 13), pendientes
heredados cerrados o abiertos (sección 1.2), deuda con su destino, acciones del autor, «Cómo
verificar», el despliegue (URL, certificado, ejecución de `deploy.yml`, prueba de humo, correo,
anclaje, txHash del `grantRole`, snapshots y restauración, con las salidas recortadas y sin secretos)
y el resumen de la evaluación. Solo documentación:

```bash
git add docs/
git commit -m "docs(docs): registrar la evidencia del despliegue y la evaluación de desempeño del S7"
```

Sin push. Mensaje final: resumen de la verificación, acciones del autor pendientes, título y cuerpo
del PR.

## 10. Acciones del autor

- Los pasos remotos de T9 y T12 a T17; guardar el txHash del `grantRole` de producción.
- Los pendientes de la sección 1.2 (HT-15.1, aceptación del Product Owner del S6, política de datos,
  pruebas manuales del S6 y contratación del VPS, el dominio, Brevo y B2).
- Push de la rama, su fusión y la etiqueta `v1.0.0` (05/12); push de los commits 2 y 3.
- Conducir la medición desde la máquina de carga (05 a 08/12) y trasladar el informe de desempeño al
  Capítulo IV de la tesis.
- Avisar a Oasis la URL del servidor y coordinar la carga de sus datos reales y la sesión de
  aceptación del S8 (18/12).
- Aprobar el punto de control, el PR y la aceptación del Product Owner.

## 11. Hitos

| Hito | Fecha | Condición                                                            |
| ---- | ----- | -------------------------------------------------------------------- |
| H4   | 05/12 | `v1.0.0` desplegada por HTTPS en el VPS, con la prueba de humo       |
| H6   | 08/12 | Evaluación ISO/IEC 25023 concluida: ocho medidas, puntaje, hipótesis |

H0 a H3 no cambian. H5 (monitoreo y seguridad) y H7 (aceptación) son el 18/12, y H8 (entrega y
documento al director), el 23/12 (S8).

## 12. Trazabilidad criterio → evidencia

| Criterio                                         | Evidencia esperada                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| HT-05.1 Dockerfile y web Caddy                   | `apps/api/Dockerfile`; imagen web; `prod-local.sh`                                    |
| HT-05.2 compose.dev                              | `compose.dev.yaml`                                                                    |
| HT-05.3 redes, healthchecks, límites             | `compose.prod.yaml`; `docker compose config`                                          |
| HT-05.4 clave solo en el worker                  | `compose.prod.yaml` (`env_file` del worker); `docker exec api env` sin la clave       |
| HT-05.5 prod en local                            | `prod-local.sh` en verde                                                              |
| HT-05.6 sin root, solo lectura, sin capacidades  | `docker inspect` en el ledger                                                         |
| HT-05.7 usuarios de base y Redis con contraseña  | `01-roles.sh`; prueba de permisos; `redis-cli` sin contraseña rechazado               |
| HT-05.8 Grype                                    | jobs de `ci.yml` y `deploy.yml`                                                       |
| HT-06.1 VPS endurecido                           | salidas de T9 en el informe                                                           |
| HT-06.2 TLS automático                           | `curl -I` y `openssl` de T12; `Caddyfile`                                             |
| HT-06.3 GHCR y prueba de humo                    | ejecución de `deploy.yml` (enlace en el informe)                                      |
| HT-06.4 pg_dump 7 días y restauración            | `backup-db.sh`; `restore-db.sh`; evidencia de T13                                     |
| HT-06.5 REGISTRADOR_ROLE en Amoy                 | txHash del `grantRole` (T9)                                                           |
| HT-06.6 restic, S3, 30 días, restauración limpia | `backup-restic.sh`; `restore-restic.sh`; evidencia de T13                             |
| HT-07.1 /metrics interno                         | `Caddyfile`; `curl https://<dominio>/metrics` → 404 (T14)                             |
| HT-07.2 compose.monitoring                       | `compose.monitoring.yaml`; servicios en el VPS (T14)                                  |
| HT-07.3 tablero sin puertos                      | provisión; `docker compose port` vacío (T14)                                          |
| HT-07.4 eventos de seguridad                     | specs de T19; `eventos-seguridad.e2e-spec.ts` (T20); desplegados con la `v1.1.0` (S8) |
| HT-07.5 alertas por correo                       | reglas provisionadas (T4); correo de prueba con la `v1.1.0` (S8)                      |
| HT-10.1 E1 y E2 sobre OP1–OP6                    | `infra/k6/evaluacion.js`; `k6.json` e `inicio.txt` por repetición                     |
| HT-10.2 ocho medidas ISO                         | `medidas_y_puntaje.csv`; `informe-desempeno.md`                                       |
| HT-10.3 anclaje y gas                            | `recibos.csv`; `analisis_eficiencia.py`; `informe-desempeno.md`                       |
| HT-10.4 exportados y contrastados                | `docs/evaluacion/desempeno/` (commit 3)                                               |

## 13. Horas de backlog

| Historia  |  Horas |
| --------- | -----: |
| HT-05     |     13 |
| HT-06     |     13 |
| HT-07     |      8 |
| HT-10     |     14 |
| **Total** | **48** |

## 14. Riesgos

| #   | Riesgo                                           | Respuesta                                                                                                                                                                                                         |
| --- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | VPS, dominio, Brevo o B2 no disponibles          | Las Fases 1 y 2 hasta T8 no dependen del servidor; si faltan el 05/12, el H4 y la evaluación se desplazan y se recortan las holguras del S8 (46 h en total). Freno con `grilling` si el 07/12 sigue sin servidor. |
| R2  | `read_only` rompe algún proceso (Prisma, Caddy)  | `tmpfs` puntual documentado por servicio; ninguna excepción sin motivo escrito.                                                                                                                                   |
| R3  | Correos de Brevo en spam                         | SPF, DKIM y DMARC antes del primer envío; prueba con mail-tester.                                                                                                                                                 |
| R4  | Un secreto aparece en una salida remota          | Las verificaciones usan `stat` y conteos, nunca `cat`; si aparece, se rota (plan de incidentes de HT-16) y se recorta del ledger.                                                                                 |
| R5  | Una medida no alcanza su umbral en E2            | Es un resultado válido: el nivel de aceptación (marginal o insatisfactorio) y la hipótesis lo reflejan; no se cambia el hardware ni el código a mitad de la medición.                                             |
| R6  | La medición se alarga más allá del 08/12         | Las repeticiones que falten se repiten el 08 y el 09/12 y el informe lo declara; los eventos de seguridad (T19) ceden hasta el 11/12 y no se despliegan en el S7.                                                 |
| R7  | HT-15.1 y las acciones del autor siguen abiertas | No bloquean la evaluación; se anotan en el informe y siguen como acciones del autor en el S8.                                                                                                                     |

## 15. Prompt de arranque

```text
Eres la sesión principal del Sprint S7 del SRPP. Ejecuta docs/sprints/sprint-s7-plan.md de
principio a fin con subagent-driven-development, siguiendo sus reglas (sección 0) y sus decisiones
(sección 2), que no se reabren. El calendario manda: v1.0.0 desplegada el 05/12, mediciones el 06
y el 07/12 y análisis el 08/12; el código evaluado no cambia entre el piloto y el análisis.

1. Lee AGENTS.md, CLAUDE.md, apps/api/src/modules/README.md y el plan completo. Invoca
   subagent-driven-development y ponytail. Abre el ledger en .superpowers/sdd/sprint-s7-plan/.
2. Fase 0 (T0): pendientes del S4 y del S6, rama, variables, precondición y línea base.
3. Fase 1: en un mismo mensaje, @infra con T1–T6 y @documentacion con T7. Cierra la fase.
4. Fase 2: @revisor con T8; T9 conmigo en el VPS (tú propones cada comando, yo lo ejecuto con
   ! ssh y tú verificas); T10 DoD y DETENTE en el punto de control; con mi «aprobado», T11 (commit 1).
   Pídeme el push y la etiqueta v1.0.0.
5. Fase 3: T12 a T14 conmigo en el servidor.
6. Fase 4: T15 a T17 conmigo y la máquina de carga; @documentacion con T18.
7. Fase 5: @backend-api con T19, @verificador con T20, @revisor con T21; T22 (commit 2);
   @documentacion con T23; T24 con el commit 3 solo de documentación.

Ninguna credencial del servidor pasa por ti: nunca pidas ni imprimas secretos. Commits sin
atribuciones y sin push.
```
