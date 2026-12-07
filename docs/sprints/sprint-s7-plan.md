# Sprint S7 — Plan operativo de implementación

- **Historias (12):** HT-05 (8 h), HT-06 (8 h), HT-07 (5 h), HT-10 (14 h), HT-17 (1 h), HT-18 (1 h),
  HT-19 (2 h), HU-60 (4 h), HU-65 (3 h), HU-66 (3 h), HU-67 (3 h) y HU-71 (4 h).
- **Horas:** 56 h de backlog sobre 56 h de capacidad (alcance total del proyecto: 68 historias / 405 h;
  S8: 8 historias / 56 h). El informe reporta solo horas de backlog (D25).
- **Épicas:** EP-01 (HU-60), EP-03 (HU-65, HU-66, HU-67), EP-04 (HU-71), EP-07 (HT-05, HT-06, HT-17,
  HT-18, HT-19) y EP-08 (HT-07, HT-10).
- **Fechas:** 30/11/2026 – 11/12/2026 (tabla 6-1). **Fecha de referencia del plan:** 06/12/2026.
  **Hitos:** H4 y H6 quedan **por reprogramar** hasta que el VPS esté disponible; nunca se registran
  como cumplidos antes de su evidencia real.
- **Nombre del sprint:** «Liberación y evaluación».
- **Rama:** `feat/sprint-s7-liberacion-evaluacion`. **Tres commits** (D23) y un solo PR.
- **Ejecuta:** la sesión principal con `subagent-driven-development` y los agentes de área de
  `.opencode/agents/` (sección 0.1). Los pasos remotos en el VPS y en la evaluación los ejecuta el
  desarrollador (D21).
- **Precondición remota:** VPS (OVHcloud VPS-1), dominio con DNS A, Brevo (SPF/DKIM) y Backblaze B2
  siguen pendientes. El trabajo local de las 8 historias de código y el trabajo local de HT-05, HT-06,
  HT-07 y HT-10 se ejecutan sin bloquearse; el despliegue remoto (HT-06) y la evaluación (HT-10) quedan
  condicionados a la infraestructura. **El S7 no se declara cerrado mientras HT-06 o HT-10 sigan
  pendientes.**

Este documento es el Sprint Backlog operativo del S7. Las reglas generales están en `AGENTS.md`, el
mapa técnico en `CLAUDE.md` y las reglas de los módulos del API en `apps/api/src/modules/README.md`.
Cada agente lee los tres antes de empezar. La fuente de verdad está en `docs/referencia/`, que **no se
edita**: si algo de este plan la contradice, gana la referencia; detente y repórtalo.

---

## 0. Reglas de ejecución

1. **Orden de fases:** la sesión principal ejecuta las fases en orden estricto:
   `Fase 0 → Fase 1 → Fase 2 → Fase 3 → Fase 4 → Fase 5 → Fase 6 → Fase 7`. Ningún agente arranca una
   fase por su cuenta.
2. **TDD obligatorio (`test-driven-development`):** en toda lógica nueva, primero la prueba en rojo,
   luego el código mínimo que la pasa. Antes de cerrar cada fase, la sesión principal aplica
   `verification-before-completion` y guarda la salida en `.superpowers/sdd/sprint-s7-plan/`.
3. **Orden de skills:** proceso → tecnología → `ponytail` decide el tamaño.
4. **Contratos compartidos (`@oasis/shared`):** tras cambiar `packages/shared/src`, ejecutar
   `pnpm --filter @oasis/shared build` y limpiar `apps/web/node_modules/.vite` antes de compilar API o
   SPA.
5. **Prohibido editar fuente de verdad:** nunca se edita `docs/referencia/PRODUCT_BACKLOG.md`, la tesis,
   los documentos Word, los manuales ni las pruebas de aceptación.
6. **Preservación del árbol de trabajo:** existen cambios locales sin commit; prohibido ejecutar
   `git reset`, `git clean` ni `git checkout` destructivo.
7. **Tres commits (D23):** hechos solo por la sesión principal, sin líneas de atribución, con
   `git config user.name` = `JohannCaizaguano`:
   - **Commit 1 (T15):** código oficial del S7 (contratos, migración, API/worker con eventos de
     seguridad HT-07, SPA Claroscuro v2, pruebas unitarias, e2e y Playwright).
   - **Commit 2 (T22):** infraestructura, contenedores endurecidos, scripts VPS/restic, monitoreo con
     alertas y herramientas locales de evaluación (HT-05, HT-06 local, HT-07 infra, HT-10 local).
   - **Commit 3 (T29):** documentación, evidencia de despliegue remoto, resultados de evaluación
     ISO/IEC 25023 e informe `docs/sprints/sprint-s7.md`.
   - **Sin push, sin PR y sin etiquetas automáticas:** los ejecuta el autor.
8. **Regla de alcance:** no adelantar historias del S8 (`HU-50`, `HU-31`, `HU-52`, `HU-62`, `HU-68`,
   `HT-08`, `HT-09`, `HT-11`).
9. **Paralelismo seguro:** en fases paralelas cada agente compila y prueba **solo su paquete**
   (`pnpm --filter …`); nadie ejecuta `pnpm -r build` ni `pnpm install` hasta que la sesión principal
   cierre la fase.
10. **Congelamiento (D1):** la nueva etiqueta `v1.0.0` se crea al terminar el Commit 2 (todo el código y
    las herramientas del S7 en verde). Desde el inicio del piloto hasta terminar el análisis de HT-10 no
    cambia el código de `apps/` ni de `packages/`.
11. **Acciones remotas (D21):** ninguna credencial del VPS, GitHub, DNS, Brevo ni B2 pasa por la IA. El
    desarrollador ejecuta cada comando remoto (`! ssh oasis@<vps> '…'` o consola del proveedor), la
    sesión principal verifica la salida y solo entonces propone el siguiente paso.
12. **Punto de control previo a `v1.0.0` (D24):** en T21 la sesión principal se detiene, presenta el DoD
    completo (unitarias, e2e API, Playwright, `prod-local.sh`, Grype, `shellcheck`, `EXPLAIN` de HT-17 y
    20 corridas de HT-19) y espera un «aprobado» explícito antes del Commit 2.

### 0.1 Agentes y coordinación

| Agente            | Edita                                                              | Fases | Tareas                               |
| ----------------- | ------------------------------------------------------------------ | ----- | ------------------------------------ |
| sesión principal  | archivos raíz (`.env*.example`), ledger                            | 0–7   | T0, T14, T15, T21, T22, T23–T27, T29 |
| `contrato-shared` | `packages/shared/src/` (salvo `abi/`), `apps/web/src/contratos/`   | 1     | T1, T2                               |
| `backend-api`     | `apps/api/src/`, `apps/api/prisma/`                                | 2     | T3, T4, T5, T6, T7, T8               |
| `frontend-spa`    | `apps/web/src/` (salvo `contratos/`)                               | 3     | T9, T10, T11                         |
| `verificador`     | `apps/api/test/`, `apps/web/e2e/`                                  | 4     | T12                                  |
| `infra`           | `infra/`, `compose.*.yaml`, `Dockerfile`s, `Caddyfile`, `.github/` | 5     | T16, T17, T18, T19                   |
| `documentacion`   | `docs/` (salvo `referencia/`), `CLAUDE.md`, `AGENTS.md`, READMEs   | 5, 7  | T20, T28                             |
| `revisor`         | nada (solo su nota del ledger)                                     | 4, 5  | T13, T20b                            |
| desarrollador     | VPS, DNS, GitHub, Brevo, B2, billetera fría, máquina de carga      | 6, 7  | pasos remotos de T23–T27             |

```text
Fase 0  sesión principal ── T0 pendientes heredados, rama, variables, línea base (sin tocar cambios locales)
Fase 1  contrato-shared  ── T1 (pólizas/importación/lote) → T2 (cuentas cliente/bitácora)
Fase 2  backend-api      ── T3 (migración HT-17 + HU-65 + HU-66) → T4 (HU-65 + HU-34) → T5 (HU-66 + HU-67)
                            → T6 (HU-60) → T7 (HU-71) → T8 (HT-07 eventos de seguridad)
Fase 3  frontend-spa     ── T9 (HT-19 estabilización + HT-18 lazy/chunks) → T10 (HU-65 + HU-67 + HU-71)
                            → T11 (HU-60 cuentas cliente + bitácora Sistema)
Fase 4  verificador      ── T12 (e2e API + Playwright) · revisor ── T13 · sesión principal ── T14 DoD + T15 COMMIT 1
Fase 5  ┌ infra          ── T16 (HT-05 compose/roles) → T17 (prod-local + Grype) → T18 (HT-06 scripts + HT-07 alertas)
        │                   → T19 (HT-10 siembra + k6 actualizado a HU-65 + análisis)
        └ documentacion  ── T20 (contraste ADR + guía del VPS)
        revisor ── T20b · sesión principal ── T21 DoD local + PUNTO DE CONTROL → T22 COMMIT 2
        ── el desarrollador hace push, fusión y etiqueta v1.0.0 (congelamiento) ──
Fase 6  (condicionada a VPS disponible · H4 por reprogramar)
        sesión principal + desarrollador ── T23 preparación VPS → T24 despliegue, TLS y humo → T25 respaldos y monitoreo
Fase 7  (condicionada a Fase 6 · H6 por reprogramar)
        sesión principal + desarrollador ── T26 piloto + diez repeticiones → T27 análisis y limpieza de volúmenes
        documentacion ── T28 (informe de desempeño + docs) · sesión principal ── T29 sprint-s7.md y COMMIT 3
```

**Traspasos y fronteras.** Cada agente cierra su tarea anotando en
`.superpowers/sdd/sprint-s7-plan/<agente>.md` qué cambió, salidas resumidas de verificación y desvíos.
Las salidas remotas van a `.superpowers/sdd/sprint-s7-plan/servidor.md` **sin secretos**. Si un agente
necesita un cambio fuera de su carpeta, no edita ese archivo: lo reporta y la sesión principal relanza
al dueño. Si una decisión de la sección 2 deja de ser viable, la sesión principal se detiene e invoca
`grilling`.

### 0.2 Skills por tarea

| Momento                      | Agente            | Skills                                                                                                  |
| ---------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------- |
| Todo el sprint               | sesión principal  | `subagent-driven-development`, `ponytail`, `verification-before-completion`; `grilling` solo como freno |
| Toda lógica nueva            | todos             | `test-driven-development`                                                                               |
| Fallo o intermitencia        | todos             | `systematic-debugging`                                                                                  |
| T1–T2 esquemas               | `contrato-shared` | `zod`, `vitest`                                                                                         |
| T3 migración                 | `backend-api`     | `prisma-cli`, `prisma-client-api`                                                                       |
| T4–T8 API y worker           | `backend-api`     | `nestjs-best-practices`, `nodejs-best-practices`, `nodejs-backend-patterns`, `prisma-client-api`        |
| T9–T11 SPA                   | `frontend-spa`    | `react-best-practices`, `react-hook-form`, `zod`, `vite`, `vitest`, `impeccable`, `accessibility`       |
| T12 e2e y Playwright         | `verificador`     | `nestjs-best-practices`, `playwright-best-practices`                                                    |
| T13 y T20b revisión          | `revisor`         | `ponytail-review`, `security-review` (diff), `accessibility`                                            |
| T16–T19 contenedores y carga | `infra`           | `bash-defensive-patterns`                                                                               |
| T20 y T28 documentación      | `documentacion`   | `humanizador-es` al final de cada documento                                                             |
| T23–T27 ejecución remota     | sesión principal  | `bash-defensive-patterns`, `verification-before-completion`                                             |

**Sin worktrees ni commits por tarea.** Ledger en `.superpowers/sdd/sprint-s7-plan/` (ignorado por git).

---

## 1. Alcance oficial del S7 (12 historias · 56 h)

1. **HT-05 — Contenerización con Docker (8 h):** Dockerfiles multi-stage (`runtime`, `migrator`, web
   Caddy), `compose.dev`, `compose.prod` con redes `edge`/`internal`, límites, healthchecks, clave solo
   en `worker`, `prod-local`, contenedores sin root / `read_only` / `cap_drop: ALL` /
   `no-new-privileges`, usuarios PostgreSQL separados (`oasis_migrator` y `oasis_app`), Redis con
   contraseña y Grype en CI/deploy fallando ante críticas.
2. **HT-06 — Despliegue en VPS con CI/CD (8 h):** VPS endurecido (no root, SSH solo clave, ufw,
   fail2ban), TLS automático con Caddy, `deploy.yml` a GHCR con prueba de humo y reversión, `pg_dump`
   diario rotado 7 días con restauración probada, `REGISTRADOR_ROLE` en Amoy y respaldos cifrados con
   restic en Backblaze B2 (S3) retenidos 30 días con restauración probada en entorno limpio.
3. **HT-07 — Instrumentación y monitoreo (5 h):** `/metrics` solo en red interna con histogramas por
   ruta, `compose.monitoring` (Prometheus, Grafana, cAdvisor, node-exporter), tablero provisionado sin
   puertos públicos, eventos de seguridad en el API con `requestId` y sin datos personales ni secretos
   (redacción de pino) y alertas de Grafana por correo ante picos de logins fallidos o 403/429.
4. **HT-10 — Evaluación de la eficiencia de desempeño (14 h):** escenarios E1 (5 UV) y E2 (20 UV) de k6
   sobre OP1–OP4 y OP6 (5 repeticiones por escenario en orden sorteado, 1 min calentamiento + 5 min
   medición), ocho medidas ISO/IEC 25023:2016 (`PTb-1-G` a `PTb-5-G`, `PRu-1-G` a `PRu-3-G`), anclaje
   OP5 y gas medio desde `recibo`, puntaje ponderado, nivel de aceptación y contraste de hipótesis en E2.
5. **HT-17 — Índice compuesto para el listado de pagos (1 h):** migración que crea
   `idx_pago_poliza_estado` sobre `(poliza_id, estado)`, verificada con `EXPLAIN` y aplicada antes de
   etiquetar `v1.0.0`.
6. **HT-18 — División del paquete de la aplicación web por rutas (1 h):** carga diferida con
   `React.lazy` y estado de carga accesible + división de chunks en Vite; build sin aviso de tamaño de
   paquete; Vitest y Playwright en verde.
7. **HT-19 — Estabilización de las pruebas intermitentes (2 h):** identificar y corregir la causa raíz
   de `FormularioPago.test.tsx`, `FormularioPoliza.test.tsx` y `PolizasPage.test.tsx`; 20 corridas
   seguidas en verde sin agregar reintentos que oculten fallos.
8. **HU-60 — Gestionar las cuentas de los clientes (4 h):** lista paginada de cuentas `CLIENTE` con
   cliente, correo, estado y búsqueda; restablecer contraseña (temporal única, cierra sesiones, encola
   correo); desactivar/reactivar solo la cuenta sin desactivar al cliente (desactivar cierra sesiones);
   todo en bitácora. No incluye «último ingreso» (corresponde a HU-62 en S8).
9. **HU-65 — Numerar las pólizas automáticamente (3 h):** formato secuencial `POL-AAAA-NNNNN` sin
   huecos por carreras (ADR-035); no editable en SPA ni API; HU-34 deja de recibir `numero` en
   importación y lo asigna automáticamente; pólizas históricas conservan su número. (El cruce de HU-50
   por aseguradora + cliente + ramo entra en S8).
10. **HU-66 — Vencer las pólizas automáticamente (3 h):** tarea diaria del worker en `America/Guayaquil`
    que marca `VENCIDA` toda póliza `VIGENTE` con `fechaFin < hoy` de forma idempotente; RN-01 bloquea
    registrar y validar pagos con `fechaFin < hoy` aunque el cron no haya corrido; bitácora registra
    `CAMBIAR_ESTADO` del sistema por cada póliza vencida.
11. **HU-67 — Ver las pólizas por vencer (3 h):** filtros de vencimiento a 30 días, 60 días o rango de
    fechas en `GET /polizas` y `/polizas`; contador en el panel del personal con enlace a la lista de 30
    días; cada fila muestra los días restantes para el vencimiento.
12. **HU-71 — Validar pagos en lote (4 h):** selección múltiple de pagos `REGISTRADO` (uno a uno o todos
    los de la página), diálogo de confirmación con cantidad y total, cada pago validado en su propia
    transacción reutilizando HU-18 (RN-01, RN-02, recibo, anclaje, correo) sin detener los demás si uno
    falla, y resultado detallado `{ validados, fallidos }`.

### 1.1 Pendientes heredados (acciones del autor)

Pasan al S7 desde S4 y S6 (`docs/sprints/sprint-s6.md` §10 y §11):

1. **HT-15.1:** crear billetera fría y ejecutar `transferir-admin` en Amoy; guardar txHash.
2. **Aceptación del Product Owner del S6.**
3. **Política de datos v1.0** confirmada por Oasis Seguros.
4. **Pruebas manuales del S6:** Excel real de Oasis en importación, lector de pantalla en política y
   asistente de importación, e impresión de recibo a PDF A4.
5. **Infraestructura remota:** contratar VPS OVHcloud VPS-1, dominio con DNS A, Brevo (SPF/DKIM) y
   Backblaze B2.

### 1.2 Fuera de alcance (no implementar en S7)

- Historias del S8: `HU-50`, `HU-31`, `HU-52`, `HU-62`, `HU-68`, `HT-08`, `HT-09`, `HT-11`.
- Cambios a `apps/` o `packages/` entre el piloto y el cierre del análisis de HT-10 (D1).

---

## 2. Decisiones técnicas (no reabrir)

| #   | Decisión                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Motivo                                                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| D1  | **Versión evaluada y congelamiento:** la nueva `v1.0.0` se etiqueta al terminar el Commit 2 (todas las historias de código del S7 + eventos HT-07 + infra local). Entre el piloto y el fin del análisis de HT-10 no cambia `apps/` ni `packages/`. El S8 sale como `v1.1.0`.                                                                                                                                                                                                                                                                                                                                                                                    | Una sola versión medida y trazable; no existe etiqueta ni evidencia previa.       |
| D2  | **Contador anual `POL-AAAA-NNNNN` (HU-65, ADR-035):** tabla `secuencia_poliza (anio INT PK, ultimo_numero INT)` actualizada atómicamente con `INSERT … ON CONFLICT (anio) DO UPDATE SET ultimo_numero = secuencia_poliza.ultimo_numero + 1 RETURNING ultimo_numero` dentro de la `$transaction` de creación, usando el año de `America/Guayaquil`. Compatible con `oasis_app` (solo `SELECT, INSERT, UPDATE`, sin DDL ni `DELETE`).                                                                                                                                                                                                                             | Garantiza correlativos sin huecos por carreras y respeta mínimo privilegio BD.    |
| D3  | **Impacto de HU-65 en importación y k6:** `crearPolizaSchema` y `filaPolizaImportacionSchema` eliminan el campo `numero`; `PATCH /polizas/:id` rechaza cualquier intento de editar `numero`; `infra/k6/evaluacion.js` (OP2) deja de enviar `numero` en `POST /polizas`.                                                                                                                                                                                                                                                                                                                                                                                         | Criterio literal de HU-65 y ADR-035; evita que OP2 falle en HT-10.                |
| D4  | **Bitácora de sistema (HU-66):** `BitacoraAuditoria.usuarioId` pasa a nullable (`String?`) en la migración del S7. Cada póliza vencida por el worker escribe una fila `CAMBIAR_ESTADO` sobre `Poliza` con `usuarioId = null` y `detalle: { estadoAnterior: 'VIGENTE', estadoNuevo: 'VENCIDA', origen: 'SISTEMA' }`. El API y `/admin?pestana=bitacora` muestran «Sistema» cuando `usuario` es `null`.                                                                                                                                                                                                                                                           | Cumple criterio literal sin contaminar `Usuario` con cuentas ficticias.           |
| D5  | **Guarda defensiva RN-01 (HU-66):** `exigirPolizaVigente` en `pagos.use-cases.ts` consulta `estado` y `fechaFin` de la póliza y responde `422 POLIZA_NO_VIGENTE` si `estado !== 'VIGENTE'` o `fechaFin < fechaEnGuayaquil(new Date())`, tanto al registrar como al validar pagos.                                                                                                                                                                                                                                                                                                                                                                               | Criterio literal: bloquea pagos fuera de vigencia aunque el cron no haya corrido. |
| D6  | **Pólizas por vencer (HU-67):** `listarPolizasQuerySchema` agrega `venceEnDias` (`30 \| 60`) y `venceDesde`/`venceHasta` (fecha ISO); al usarlos filtra `estado = VIGENTE` y el rango de `fechaFin` respecto a hoy en Guayaquil. Cada ítem devuelve `diasParaVencer` (entero). `GET /indicadores` suma `polizasPorVencer30Dias`.                                                                                                                                                                                                                                                                                                                                | Cumple los tres criterios de HU-67 reutilizando el índice `idx_poliza_fecha_fin`. |
| D7  | **Cuentas de clientes (HU-60):** rutas dedicadas solo `ADMIN` en `UsuariosController`: `GET /usuarios/clientes` (paginado con `q`, `activo`), `POST /usuarios/clientes/:id/restablecer-contrasena` (`@Auditar('RESTABLECER', 'Usuario')`), `POST /usuarios/clientes/:id/desactivar` y `reactivar` (`@Auditar('DESACTIVAR'/'REACTIVAR', 'Usuario')`). `GET /usuarios` sigue exclusivo del personal. Al restablecer devuelve `{ contrasenaTemporal, correoEnviado }` una sola vez, cierra sesiones y encola plantilla `contrasena-restablecida`. En la SPA: sub-pestaña «Cuentas de clientes» en `/admin?pestana=usuarios` y acciones rápidas en `/clientes/:id`. | Separa personal y clientes sin romper contratos previos y enriquece la gestión.   |
| D8  | **Validación en lote (HU-71):** `POST /pagos/validar-lote` (`@Roles('ADMIN', 'OPERADOR')`) recibe `{ pagoIds: uuid[], confirmado: true }` (1–50 IDs deduplicados). Itera en orden llamando a `ValidarPagoUseCase` en su propia transacción por pago (sin abortar el lote si uno falla), registra auditoría `VALIDAR`/`Pago` por cada pago validado y responde `{ validados: [{ pagoId, reciboId, codigo }], fallidos: [{ pagoId, motivo, mensaje }] }`.                                                                                                                                                                                                         | Reutiliza HU-18 completo (RN-01, RN-02, recibo, anclaje, correo) y RN-17/RNF-13.  |
| D9  | **Índice compuesto (HT-17):** `@@index([polizaId, estado], map: "idx_pago_poliza_estado")` en `Pago`, creado en la migración del S7 antes de `v1.0.0` y verificado con `EXPLAIN`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Criterio literal de HT-17.                                                        |
| D10 | **División de paquete web (HT-18):** `AdminPage.tsx` carga sus sub-vistas con `React.lazy` + `<Suspense>` accesible (`role="status"`), y `apps/web/vite.config.ts` define `build.rollupOptions.output.manualChunks` (React/Router, TanStack Query, Radix, Lucide, Zod) sin elevar `chunkSizeWarningLimit`.                                                                                                                                                                                                                                                                                                                                                      | Elimina el aviso real de Vite manteniendo Vitest y Playwright en verde.           |
| D11 | **Estabilización de pruebas (HT-19):** corregir las causas raíz sin reintentos: eliminar el timeout corto `2000 ms` de `FormularioPoliza.test.tsx`, limpiar `QueryClient` (`gcTime: 0` + `clear()` en `afterEach`), sincronizar el efecto de monto sugerido en `FormularioPago` / test y controlar el debounce/consultas en `PolizasPage.test.tsx`. Validar con 20 corridas seguidas.                                                                                                                                                                                                                                                                           | Criterio literal de HT-19; prohíbe `retry` que oculte fallos.                     |
| D12 | **Eventos de seguridad en `v1.0.0` (HT-07):** se implementan en el Commit 1 (antes de `v1.0.0`): `{ evento: 'seguridad', tipo, requestId, ruta, metodo, usuarioId?, ipRed }` con `ipRed` truncada (`/24` IPv4, `/48` IPv6), redacción de pino suma `req.body.token`, y contador Prometheus `oasis_eventos_seguridad_total{tipo}` (`LOGIN_FALLIDO`, `NO_AUTENTICADO`, `PROHIBIDO`, `LIMITE`, `CAMBIO_CONTRASENA`, `CAMBIO_ROL`).                                                                                                                                                                                                                                 | Cierra HT-07 completa en S7 y permite probar alertas apenas exista el VPS.        |
| D13 | **Endurecimiento de contenedores (HT-05):** todos los servicios de `compose.prod.yaml` con `read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`, usuarios no root (`oasis`, `70:70`, `999:999`), `tmpfs` mínimos documentados, y `cap_add: [NET_BIND_SERVICE]` solo en Caddy. Imágenes base fijadas por digest.                                                                                                                                                                                                                                                                                                                       | Criterio literal de HT-05.                                                        |
| D14 | **Dos usuarios de PostgreSQL y Redis con contraseña (HT-05):** `oasis_migrator` (DDL) y `oasis_app` (`SELECT, INSERT, UPDATE` en tablas, `USAGE` en secuencias, `DELETE` solo en `cuota` concedido idempotentemente tras `migrate`). `infra/postgres/init/01-roles.sh`. Redis exige `REDIS_PASSWORD` en `compose.prod` y `compose.dev`.                                                                                                                                                                                                                                                                                                                         | Defensa en profundidad de RN-09 y criterio literal de HT-05.                      |
| D15 | **Grype y `prod-local.sh` (HT-05):** `anchore/scan-action` fijada por SHA (`severity-cutoff: critical`, `fail-build: true`) sobre `api`, `migrator` y `web` en `ci.yml` y `deploy.yml`. `infra/scripts/prod-local.sh` + `compose.prod.local.yaml` levanta producción en local, verifica permisos de `oasis_app` (`CREATE TABLE` y `DELETE FROM "pago"` fallan), `NOAUTH` de Redis y humo HTTP.                                                                                                                                                                                                                                                                  | Criterios literales de HT-05.                                                     |
| D16 | **VPS, despliegue con reversión y respaldos (HT-06):** `bootstrap-vps.sh` idempotente (usuario `oasis`, SSH solo clave, ufw 22/80/443, fail2ban, `unattended-upgrades`, Docker). `deploy.yml` (`production`, etiquetas `v*`/`workflow_dispatch`) + `deploy.sh` con reversión automática ante humo fallido. `backup-db.sh` (7 días) + `backup-restic.sh` / `restore-restic.sh` (Backblaze B2 S3, 30 días, systemd 03:00, restauración probada en contenedor limpio).                                                                                                                                                                                             | Criterios literales de HT-06 (RNF-10, RNF-16, RNF-39).                            |
| D17 | **Amoy y Brevo en producción (HT-06):** nueva cuenta operadora con `REGISTRADOR_ROLE` otorgado con billetera fría (`grant-registrador.ts`), clave solo en `.env.worker`. Brevo por SMTP (`smtp-relay.brevo.com:587`, STARTTLS) con SPF/DKIM/DMARC verificados.                                                                                                                                                                                                                                                                                                                                                                                                  | ADR-006, HT-15 y ADR-023.                                                         |
| D18 | **Monitoreo y alertas (HT-07):** `compose.monitoring.yaml` con límites (Prometheus 256 MB, Grafana 256 MB, cAdvisor 128 MB, node-exporter 64 MB), retención 15 días, `/metrics` bloqueado en Caddy (404), Grafana sin puertos públicos (acceso por túnel SSH) y reglas de alerta provisionadas (`LOGIN_FALLIDO > 20` y `PROHIBIDO\|LIMITE > 50` en 5 min) con correo por Brevo.                                                                                                                                                                                                                                                                                 | Criterio literal de HT-07 y fuente de métricas de HT-10.                          |
| D19 | **Entorno de evaluación (HT-10):** VPS-1 con `compose.prod` + `compose.monitoring` + `infra/evaluacion/compose.evaluacion.yaml` (Prometheus 1 s, 1 800 req/min). Antes de cada repetición `infra/k6/sembrar-evaluacion.ts` siembra 5 000 clientes, 8 000 pólizas y 40 000 pagos sintéticos (semilla fija) y valida cola de anclaje vacía. k6 corre desde máquina externa (`grafana/k6:1.0.0`). Al cerrar el análisis se vacían volúmenes (`down -v`) y se deja la base limpia para el S8.                                                                                                                                                                       | Respeta tabla 8-1 y evita mezclar datos sintéticos con reales.                    |
| D20 | **Escenarios, medidas y análisis (HT-10):** E1 (5 req/s + OP4 c/10 s) y E2 (20 req/s + OP4 c/5 s), 1 min calentamiento + 5 min medición, 5 repeticiones cada uno en orden sorteado (`sortear_orden.py`), tras un piloto no contabilizado. Medidas `PTb-1-G` a `PTb-5-G`, `PRu-1-G` a `PRu-3-G`, OP5 y gas medio con `exportar_prometheus.py`, `recibos.sql` y `analisis_eficiencia.py` hacia `docs/evaluacion/desempeno/`.                                                                                                                                                                                                                                      | Trazabilidad exacta al Capítulo III y IV de la tesis.                             |
| D21 | **Ejecución remota segura:** la IA prepara y prueba scripts en local; el desarrollador corre comandos remotos en esta sesión (`! ssh …`), la sesión principal verifica salidas recortadas sin secretos (nunca `cat` de `.env*`).                                                                                                                                                                                                                                                                                                                                                                                                                                | Evidencia verificable sin exposición de credenciales.                             |
| D22 | **Pruebas por historia:** TDD unitario en shared/API/worker/SPA, e2e Supertest para HU-60/65/66/67/71 y eventos HT-07, Playwright para HU-60/65/67/71 y `diseno.spec.ts`, `EXPLAIN` para HT-17, 20 corridas para HT-19, `prod-local.sh` + Grype para HT-05 y piloto + 10 repeticiones para HT-10.                                                                                                                                                                                                                                                                                                                                                               | Cobertura 100 % de criterios de aceptación (sección 11).                          |
| D23 | **Tres commits:** Commit 1 (código oficial S7), Commit 2 (infra y herramientas locales antes de `v1.0.0`), Commit 3 (evidencia remota, evaluación e informe). Un solo PR.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Separa código de producto, infraestructura y evidencia post-evaluación.           |
| D24 | **Punto de control (T21):** pausa obligatoria antes del Commit 2 con DoD completo y espera de «aprobado» explícito.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Garantiza la calidad de `v1.0.0` antes de congelar y medir.                       |
| D25 | **Horas:** el informe reporta solo las 56 h de backlog oficial (sección 12).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Criterio de trazabilidad del proyecto.                                            |

---

## 3. Estado de partida (a confirmar en T0)

- **Rama actual:** `feat/sprint-s7-liberacion-evaluacion` (con cambios locales sin commit que deben
  preservarse). No existe etiqueta `v1.0.0`, no hay resultados de evaluación y el VPS/dominio/Brevo/B2
  siguen pendientes.
- **Base de datos (`apps/api/prisma/schema.prisma`):** `Pago` tiene 7 índices simples y ningún índice
  compuesto `(poliza_id, estado)`. `Poliza.numero` es único manual sin tabla de secuencia.
  `BitacoraAuditoria.usuarioId` es `NOT NULL`.
- **API y worker:** `UsuariosRepository` filtra `ROLES_PERSONAL` en `listar()` y `buscarPorId()`;
  `VencimientoCuotasTask` solo vence cuotas; `exigirPolizaVigente` solo comprueba `estado === 'VIGENTE'`
  y no `fechaFin`; `GET /polizas` no filtra por vencimiento; `PagosController` solo valida un pago a la
  vez; faltan eventos de seguridad y contador Prometheus.
- **SPA:** `router.tsx` usa `lazy()` en casi todas las rutas, pero `AdminPage.tsx` importa sus 5
  sub-vistas estáticamente y `vite.config.ts` carece de `manualChunks`. Las 3 pruebas intermitentes
  tienen causas identificadas: timeout corto de 2 000 ms y `QueryClient` sin limpiar en
  `FormularioPoliza.test.tsx`, carrera entre el efecto de monto sugerido y `llenar()` en
  `FormularioPago.test.tsx`, y 6 consultas paralelas + debounce real sin limpiar `QueryClient` en
  `PolizasPage.test.tsx`.
- **Infra:** existen Dockerfiles, `compose.dev.yaml`, `compose.prod.yaml`, `compose.monitoring.yaml`,
  `bootstrap-vps.sh`, `deploy.sh`, `backup-db.sh`, `restore-db.sh`, `ci.yml`, `deploy.yml`,
  `infra/k6/evaluacion.js` e `infra/evaluacion/`. Faltan D13–D19 (`read_only`/no-root, `01-roles.sh`,
  Redis con contraseña, Grype, `prod-local.sh`, restic/B2, reversión en `deploy.sh`, alertas Grafana,
  `sembrar-evaluacion.ts` y ajustar OP2 en `evaluacion.js` por HU-65).

---

## 4. Fase 0 — Preparación (sesión principal)

### T0. Verificación de entorno, pendientes, variables y línea base

- **Agente:** sesión principal.
- **Depende de:** inicio del sprint.
- **Archivos:** `.env.example`, `.env.worker.example`, `.superpowers/sdd/sprint-s7-plan/ledger.md`.
- **Comportamiento:**
  1. Confirmar rama `feat/sprint-s7-liberacion-evaluacion` y anotar los archivos modificados sin commit
     (preservarlos intactos; sin `reset`/`clean`/`checkout`).
  2. Registrar en el ledger los pendientes heredados de la sección 1.1 y el estado de la precondición
     remota (VPS, dominio, Brevo, B2). Si faltan, activar R1 y continuar con las fases locales 1–5.
  3. Completar `.env.example` (`REDIS_PASSWORD`, `MIGRATION_DATABASE_URL`, `OASIS_APP_PASSWORD`) y
     `.env.worker.example` (ejemplo comentado de SMTP Brevo).
  4. Correr línea base: `pnpm install --frozen-lockfile`, `pnpm -r build`, `pnpm -r typecheck`,
     `pnpm test`. Anotar totales en el ledger.
- **Casos borde:** si un test de la línea base falla por las 3 pruebas intermitentes de HT-19,
  registrarlo como evidencia inicial de HT-19 sin bloquear Fase 1; cualquier otro fallo detiene T0.
- **Verificación:** `git status -s` limpio de cambios accidentales y línea base registrada en el ledger.

---

## 5. Fase 1 — Contratos compartidos (`@oasis/shared`)

### T1. Esquemas de pólizas, importación y validación en lote (`contrato-shared`; HU-65, HU-67, HU-71)

- **Agente:** `contrato-shared`.
- **Depende de:** T0.
- **Archivos:**
  - `packages/shared/src/schemas/poliza.schema.ts`
  - `packages/shared/src/schemas/importacion.schema.ts`
  - `packages/shared/src/schemas/pago.schema.ts`
  - `packages/shared/src/schemas/indicadores.schema.ts` (o donde viva el esquema de `/indicadores`)
  - `apps/web/src/contratos/poliza.schema.test.ts`, `importacion.schema.test.ts`, `pago.schema.test.ts`
- **Comportamiento:**
  - **HU-65:** quitar `numero` de `crearPolizaSchema`, `actualizarPolizaSchema` (rechazar explícitamente
    si llega con `.strict()` o validación) y `filaPolizaImportacionSchema`; mantener `numero` en los
    esquemas de respuesta (`polizaSchema`, `polizaDetalleSchema`). Exportar constante/regex
    `FORMATO_NUMERO_POLIZA = /^POL-\d{4}-\d{5}$/`.
  - **HU-67:** agregar `venceEnDias: z.coerce.number().int().refine((v) => v === 30 || v === 60).optional()`,
    `venceDesde` y `venceHasta` (fechas ISO `YYYY-MM-DD`, con refinamiento `venceHasta >= venceDesde`) a
    `listarPolizasQuerySchema`; agregar `diasParaVencer: z.number().int().nullable()` a `polizaSchema` y
    `polizasPorVencer30Dias: z.number().int().nonnegative()` al esquema de indicadores del personal.
  - **HU-71:** crear `validarPagosLoteSchema` (`{ pagoIds: z.array(z.string().uuid()).min(1).max(50), confirmado: z.literal(true) }`)
    y `validarPagosLoteRespuestaSchema` (`{ validados: [{ pagoId, reciboId, codigo }], fallidos: [{ pagoId, motivo, mensaje }] }`).
- **Casos borde:** `crearPolizaSchema` con `numero` ignorado o rechazado según contrato estricto;
  `venceEnDias` distinto de 30/60 rechazado; `venceDesde > venceHasta` rechazado; `pagoIds` vacío o > 50
  rechazado; `confirmado: false` rechazado.
- **Pruebas primero (TDD):** pruebas Vitest en `apps/web/src/contratos/` cubriendo cada rechazo y caso
  válido anterior.
- **Verificación:** `pnpm --filter @oasis/shared build && pnpm --filter @oasis/web test src/contratos/`.

### T2. Esquemas de cuentas de clientes y bitácora del sistema (`contrato-shared`; HU-60, HU-66)

- **Agente:** `contrato-shared`.
- **Depende de:** T1.
- **Archivos:**
  - `packages/shared/src/schemas/usuario.schema.ts`
  - `packages/shared/src/schemas/auditoria.schema.ts` (y `packages/shared/src/constants/notificaciones.ts` si declara plantillas)
  - `apps/web/src/contratos/usuario.schema.test.ts`, `auditoria.schema.test.ts`
- **Comportamiento:**
  - **HU-60:** definir `listarCuentasClienteQuerySchema` (`page`, `pageSize`, `q`, `activo`),
    `cuentaClienteItemSchema` (`id`, `email`, `nombre`, `activo`, `debeCambiarContrasena`, `clienteId`,
    `clienteNombre`, `clienteIdentificacion`, `clienteActivo`, `createdAt`) y
    `restablecerContrasenaClienteRespuestaSchema` (`{ contrasenaTemporal, correoEnviado }`). No incluir
    `ultimoIngresoEn` (corresponde a HU-62 en S8). Agregar plantilla `contrasena-restablecida` y acción
    `RESTABLECER` en `ACCIONES_AUDITORIA` si aún no existe.
  - **HU-66:** en el esquema de respuesta de bitácora, permitir `usuarioId: z.string().uuid().nullable()`
    y `usuario: z.object({ id, nombre, email, rol }).nullable()`.
- **Casos borde:** `q` vacío o solo espacios normalizado a `undefined`; bitácora con `usuario: null`
  válida.
- **Pruebas primero (TDD):** specs en `apps/web/src/contratos/` validando listado de cuentas cliente,
  respuesta de restablecimiento y fila de bitácora sin usuario (sistema).
- **Verificación:** `pnpm --filter @oasis/shared build`, limpiar `apps/web/node_modules/.vite`,
  `pnpm --filter @oasis/web test src/contratos/`.

---

## 6. Fase 2 — API, migración y worker (`backend-api`)

### T3. Migración de base de datos del S7 (`backend-api`; HT-17, HU-65, HU-66)

- **Agente:** `backend-api`.
- **Depende de:** T2.
- **Archivos:**
  - `apps/api/prisma/schema.prisma`
  - `apps/api/prisma/migrations/<timestamp>_s7_indice_secuencia_bitacora/migration.sql`
  - `apps/api/prisma/seed.ts` (ajustar creación de pólizas si usa el repositorio o asegurar compatibilidad)
- **Comportamiento:**
  1. **HT-17:** añadir `@@index([polizaId, estado], map: "idx_pago_poliza_estado")` al modelo `Pago`.
  2. **HU-65:** añadir modelo `SecuenciaPoliza` (`anio Int @id`, `ultimoNumero Int @default(0) @map("ultimo_numero")`, `@@map("secuencia_poliza")`).
  3. **HU-66:** cambiar `BitacoraAuditoria.usuarioId` a `String?` y relación `usuario Usuario?`.
  4. Generar migración SQL limpia sin pérdida de datos; conservar pólizas históricas y trigger
     `bitacora_solo_insercion`.
- **Casos borde:** migración idempotente sobre base con datos existentes del seed; verificar que
  `secuencia_poliza` no requiere `DELETE` ni DDL en tiempo de ejecución.
- **Pruebas primero (TDD):** prueba de integración o verificación SQL de `EXPLAIN` sobre
  `SELECT * FROM pago WHERE poliza_id = $1 AND estado = 'VALIDADO'` usando `idx_pago_poliza_estado`
  (con `enable_seqscan = off` si la tabla tiene pocas filas, más verificación real con datos sembrados
  en T19).
- **Verificación:** `pnpm --filter @oasis/api exec prisma migrate deploy && pnpm --filter @oasis/api exec prisma generate && pnpm --filter @oasis/api seed`.

### T4. Numeración automática de pólizas e importación sin número (`backend-api`; HU-65, HU-34)

- **Agente:** `backend-api`.
- **Depende de:** T3.
- **Archivos:**
  - `apps/api/src/modules/polizas/domain/numero-poliza.ts` (formateador `POL-AAAA-NNNNN`, validación)
  - `apps/api/src/modules/polizas/application/use-cases/polizas.use-cases.ts`
  - `apps/api/src/modules/polizas/infrastructure/persistence/prisma-polizas.repository.ts`
  - `apps/api/src/modules/polizas/presentation/http/polizas.controller.ts`
  - `apps/api/src/modules/importaciones/domain/columnas.ts`, `reglas-importacion.ts`
  - `apps/api/src/modules/importaciones/application/use-cases/vista-previa-importacion.use-case.ts`, `confirmar-importacion.use-case.ts`, `plantilla-importacion.use-case.ts`
  - `apps/api/src/modules/importaciones/infrastructure/persistence/prisma-importaciones.repository.ts`
  - Specs unitarios correspondientes (`*.spec.ts`).
- **Comportamiento:**
  - `PrismaPolizasRepository.crear()` abre `$transaction`, obtiene el siguiente correlativo de
    `secuencia_poliza` para el año actual en `America/Guayaquil` con `INSERT … ON CONFLICT (anio) DO UPDATE SET ultimo_numero = secuencia_poliza.ultimo_numero + 1 RETURNING ultimo_numero`, formatea
    `POL-AAAA-NNNNN` (5 dígitos con ceros a la izquierda; si supera 99 999 mantiene el número completo
    sin truncar) y crea la póliza + cuota inicial.
  - `ActualizarPolizaUseCase` nunca modifica `numero` (si llegara en el DTO es rechazado por el esquema).
  - En `importaciones` (HU-34): retirar la columna `numero` de la plantilla y de las cabeceras
    obligatorias de `POLIZAS`; `confirmar-importacion` asigna el número correlativo atómicamente a cada
    fila válida dentro de su transacción de lote sin huecos por carreras.
- **Casos borde:** dos `POST /polizas` concurrentes reciben correlativos consecutivos sin duplicado ni
  hueco; cambio de año reinicia en `00001`; pólizas históricas con otro formato siguen legibles y
  editables (excepto su `numero`); archivo de importación de pólizas que aún traiga columna `numero`
  devuelve `ENCABEZADOS_INVALIDOS`.
- **Pruebas primero (TDD):** specs de `numero-poliza.ts`, `CrearPolizaUseCase`, `ActualizarPolizaUseCase`,
  reglas de importación de pólizas y concurrencia en `prisma-polizas.repository.spec.ts`.
- **Verificación:** `pnpm --filter @oasis/api test polizas && pnpm --filter @oasis/api test importaciones`.

### T5. Vencimiento automático, guarda RN-01 y pólizas por vencer (`backend-api`; HU-66, HU-67)

- **Agente:** `backend-api`.
- **Depende de:** T4.
- **Archivos:**
  - `apps/api/src/modules/polizas/application/use-cases/marcar-polizas-vencidas.use-case.ts` (nuevo)
  - `apps/api/src/modules/polizas/infrastructure/schedule/vencimiento-polizas.task.ts` (nuevo, o ampliando el scheduler del worker)
  - `apps/api/src/modules/polizas/infrastructure/persistence/prisma-polizas.repository.ts`
  - `apps/api/src/modules/polizas/application/use-cases/polizas.use-cases.ts`
  - `apps/api/src/modules/polizas/presentation/http/polizas.controller.ts`
  - `apps/api/src/modules/pagos/application/use-cases/pagos.use-cases.ts` y `prisma-pagos.repository.ts`
  - `apps/api/src/modules/reportes/infrastructure/persistence/prisma-indicadores.repository.ts`
  - `apps/api/src/modules/auditoria/infrastructure/persistence/prisma-auditoria.repository.ts`
  - `apps/api/src/worker.module.ts`
  - Specs unitarios correspondientes (`*.spec.ts`).
- **Comportamiento:**
  - **HU-66 (cron):** `@Cron('5 0 * * *', { name: 'vencimiento-polizas', timeZone: 'America/Guayaquil' })`
    ejecuta `MarcarPolizasVencidasUseCase`: en una `$transaction` selecciona los `id` de pólizas
    `VIGENTE` con `fechaFin < hoy` (Guayaquil), las actualiza a `VENCIDA` e inserta una fila en
    `bitacora_auditoria` (`usuarioId: null`, `accion: 'CAMBIAR_ESTADO'`, `entidad: 'Poliza'`,
    `entidadId: id`, `detalle: { estadoAnterior: 'VIGENTE', estadoNuevo: 'VENCIDA', origen: 'SISTEMA' }`)
    por cada póliza vencida. Es idempotente: correrlo dos veces el mismo día actualiza 0 filas en la
    segunda ejecución. Registra log estructurado `{ tarea: 'vencimiento-polizas', actualizadas, duracionMs }`.
  - **HU-66 (RN-01):** `exigirPolizaVigente` verifica `estado === 'VIGENTE'` **y** `fechaFin >= hoy`
    (Guayaquil) tanto en `CrearPagoUseCase` como en `ValidarPagoUseCase`; si `fechaFin < hoy`, responde
    `422 POLIZA_NO_VIGENTE`.
  - **HU-67:** `PrismaPolizasRepository.listar()` soporta `venceEnDias` (`30 | 60`) y
    `venceDesde`/`venceHasta`, forzando `estado: 'VIGENTE'` cuando se aplican filtros de vencimiento, y
    calcula `diasParaVencer` en días calendario respecto a hoy en Guayaquil (`null` si no es `VIGENTE`).
    `PrismaIndicadoresRepository` agrega `polizasPorVencer30Dias` (`estado = VIGENTE` y
    `hoy <= fechaFin <= hoy + 30`).
  - **Bitácora:** `PrismaAuditoriaRepository` admite `usuarioId: null` al listar y devuelve `usuario: null`.
- **Casos borde:** póliza que vence hoy (`fechaFin === hoy`) sigue vigente y acepta pagos; póliza con
  `fechaFin === ayer` rechaza pago y validación aunque `estado` siga `VIGENTE`; póliza ya `VENCIDA` o
  `CANCELADA` no genera filas duplicadas en bitácora; `GET /polizas?venceEnDias=30` ordena por
  `fechaFin` ascendente por defecto.
- **Pruebas primero (TDD):** specs de `MarcarPolizasVencidasUseCase`, `exigirPolizaVigente` con fecha
  vencida en registro y validación, `ListarPolizasUseCase` con 30/60 días y rango, e indicadores.
- **Verificación:** `pnpm --filter @oasis/api test polizas && pnpm --filter @oasis/api test pagos && pnpm --filter @oasis/api test reportes`.

### T6. Gestión de cuentas de clientes (`backend-api`; HU-60)

- **Agente:** `backend-api`.
- **Depende de:** T3.
- **Archivos:**
  - `apps/api/src/modules/usuarios/application/use-cases/cuentas-cliente.use-cases.ts` (nuevo)
  - `apps/api/src/modules/usuarios/application/ports/usuarios.repository.port.ts`
  - `apps/api/src/modules/usuarios/infrastructure/persistence/prisma-usuarios.repository.ts`
  - `apps/api/src/modules/usuarios/presentation/http/usuarios.controller.ts`
  - `apps/api/src/modules/usuarios/usuarios.module.ts`
  - `apps/api/src/modules/notificaciones/domain/plantillas/contrasena-restablecida.ts` (nuevo) y registro en el procesador de notificaciones
  - Specs unitarios correspondientes (`*.spec.ts`).
- **Comportamiento:**
  - `GET /usuarios/clientes` (`@Roles('ADMIN')`): lista paginada de usuarios con `rol = CLIENTE`
    incluyendo datos del cliente (`clienteNombre`, `clienteIdentificacion`, `clienteActivo`), filtro
    `activo` y búsqueda `q` (por correo, nombre, identificación o `cliente.busqueda`).
  - `POST /usuarios/clientes/:id/restablecer-contrasena` (`@Roles('ADMIN')`,
    `@Auditar('RESTABLECER', 'Usuario')`): verifica que el usuario existe y tiene `rol = CLIENTE` (si no,
    404), genera contraseña temporal segura, actualiza `passwordHash` con argon2 y
    `debeCambiarContrasena = true`, ejecuta `sesiones.cerrarTodas(id)`, encola correo
    `contrasena-restablecida` (si falla al encolar, responde `correoEnviado: false` sin revertir) y
    devuelve `{ contrasenaTemporal, correoEnviado }`.
  - `POST /usuarios/clientes/:id/desactivar` (`@Roles('ADMIN')`, `@Auditar('DESACTIVAR', 'Usuario')`):
    pone `usuario.activo = false` **sin modificar `cliente.activo`** y ejecuta `sesiones.cerrarTodas(id)`.
  - `POST /usuarios/clientes/:id/reactivar` (`@Roles('ADMIN')`, `@Auditar('REACTIVAR', 'Usuario')`):
    verifica que el cliente asociado esté activo (si el cliente está inactivo → `422 CLIENTE_INACTIVO`) y
    pone `usuario.activo = true`.
- **Casos borde:** intentar usar las rutas `/usuarios/clientes/:id/*` con el ID de un `ADMIN` u
  `OPERADOR` devuelve 404; un `OPERADOR` o `CLIENTE` recibe 403; desactivar una cuenta ya inactiva es
  idempotente o controlado; reactivar cuenta de cliente inactivo → 422 `CLIENTE_INACTIVO`.
- **Pruebas primero (TDD):** specs de los 4 casos de uso de cuentas de clientes y de la plantilla
  `contrasena-restablecida` (HTML + texto plano escapado).
- **Verificación:** `pnpm --filter @oasis/api test usuarios && pnpm --filter @oasis/api test notificaciones`.

### T7. Validación de pagos en lote (`backend-api`; HU-71)

- **Agente:** `backend-api`.
- **Depende de:** T5.
- **Archivos:**
  - `apps/api/src/modules/pagos/application/use-cases/validar-pagos-lote.use-case.ts` (nuevo)
  - `apps/api/src/modules/pagos/presentation/http/pagos.controller.ts`
  - `apps/api/src/modules/pagos/pagos.module.ts`
  - `apps/api/src/modules/auditoria/auditoria-cobertura.spec.ts` (verificar cobertura `@Auditar`)
  - `apps/api/src/modules/pagos/application/use-cases/validar-pagos-lote.use-case.spec.ts` (nuevo)
- **Comportamiento:**
  - `POST /pagos/validar-lote` (`@Roles('ADMIN', 'OPERADOR')`, `@Auditar('VALIDAR', 'Pago')` o exención
    documentada si la auditoría individual se escribe en el caso de uso; preferiblemente escribir una
    entrada `VALIDAR`/`Pago` con `entidadId = pagoId` por cada pago validado mediante
    `AuditoriaRepositoryPort` y dejar constancia en el spec de cobertura).
  - Deduplica `pagoIds` conservando el orden recibido.
  - Por cada `pagoId`, invoca `ValidarPagoUseCase.ejecutar(...)` dentro de un `try/catch` que captura
    `DomainError` (sin tragar errores inesperados de infraestructura si corresponden, o registrando fallo
    controlado por pago): cada pago corre en su propia `$transaction`, genera su recibo, encola su
    anclaje y su correo `pago-validado`.
  - Si un pago falla (por ejemplo ya validado, póliza vencida por RN-01, supera saldo por RN-02 o no
    existe), se agrega a `fallidos: [{ pagoId, motivo, mensaje }]` y el bucle continúa con los demás.
- **Casos borde:** lote mixto (2 válidos de la misma póliza donde el 2.º excede el saldo restante tras
  validar el 1.º → 1 validado y 1 fallido `MONTO_SUPERA_SALDO`); IDs duplicados en el mismo arreglo se
  procesan una sola vez; lote con 100 % fallidos responde `200` con `validados: []` y todos los motivos;
  `CLIENTE` recibe 403.
- **Pruebas primero (TDD):** spec unitario de `ValidarPagosLoteUseCase` cubriendo lote exitoso, lote
  parcial con RN-01/RN-02, deduplicación y escritura de auditoría individual por pago validado.
- **Verificación:** `pnpm --filter @oasis/api test pagos`.

### T8. Eventos de seguridad y contador Prometheus (`backend-api`; HT-07)

- **Agente:** `backend-api`.
- **Depende de:** T6, T7.
- **Archivos:**
  - `apps/api/src/common/seguridad/eventos-seguridad.ts` (nuevo: logger estructurado + truncado de IP + contador Prometheus `oasis_eventos_seguridad_total{tipo}`)
  - `apps/api/src/common/filters/all-exceptions.filter.ts` (registrar 401 `NO_AUTENTICADO`, 403 `PROHIBIDO`, 429 `LIMITE`)
  - `apps/api/src/modules/auth/application/use-cases/login.use-case.ts` (`LOGIN_FALLIDO`) y `cambiar-contrasena.use-case.ts` (`CAMBIO_CONTRASENA`)
  - `apps/api/src/modules/usuarios/application/use-cases/` (`CAMBIO_ROL`)
  - `apps/api/src/modules/metrics/metrics.module.ts`
  - Configuración de redacción de `nestjs-pino` en `apps/api/src/app.module.ts` (añadir `req.body.token`)
  - `apps/api/src/common/seguridad/eventos-seguridad.spec.ts` (nuevo)
- **Comportamiento:** D12. Ningún dato personal (correo, nombre, cédula/RUC) ni secreto viaja en los
  eventos; la IP se trunca a `/24` (IPv4) o `/48` (IPv6); el contador usa solo la etiqueta cerrada
  `tipo` (sin cardinalidad abierta).
- **Casos borde:** IPv4 mapeada (`::ffff:190.152.10.45` → `190.152.10.0/24`), IPv6 completa, petición sin
  IP (`desconocida`), cuerpo con `token` redactado como `[Redacted]`.
- **Pruebas primero (TDD):** spec unitario verificando formato JSON, ausencia de correo/contraseña/token,
  truncado IPv4/IPv6 e incremento del contador Prometheus.
- **Verificación:** `pnpm --filter @oasis/api lint && pnpm --filter @oasis/api typecheck && pnpm --filter @oasis/api test && pnpm deps:check`.

---

## 7. Fase 3 — SPA Claroscuro v2 (`frontend-spa`)

### T9. Estabilización de pruebas intermitentes y división de paquete (`frontend-spa`; HT-19, HT-18)

- **Agente:** `frontend-spa`.
- **Depende de:** T2.
- **Archivos:**
  - `apps/web/src/features/polizas/components/FormularioPoliza.test.tsx`
  - `apps/web/src/features/pagos/components/FormularioPago.tsx` y `FormularioPago.test.tsx`
  - `apps/web/src/features/polizas/pages/PolizasPage.test.tsx`
  - `apps/web/src/features/admin/pages/AdminPage.tsx`
  - `apps/web/src/app/router.tsx` (verificar `Suspense` accesible en lazy routes)
  - `apps/web/vite.config.ts`
- **Comportamiento:**
  - **HT-19:** usar `systematic-debugging` sobre los 3 archivos:
    1. `FormularioPoliza.test.tsx`: eliminar `{ timeout: 2000 }` en `findByRole`, usar `QueryClient` con
       `gcTime: 0` y `queryClient.clear()` en `afterEach`, evitar dependencia de timers reales en el
       debounce donde corresponda.
    2. `FormularioPago.tsx` / `FormularioPago.test.tsx`: blindar el `useEffect` de monto sugerido para
       no sobreescribir un campo ya editado o ensuciado por el usuario (`dirtyFields.monto`) y limpiar
       `QueryClient` en `afterEach`.
    3. `PolizasPage.test.tsx`: aislar y limpiar `QueryClient` en `afterEach`, estabilizar la aserción de
       consultas sin depender de re-renders residuales entre tests.
    4. **Prohibido** añadir `retry` en Vitest ni subir `testTimeout` como parche.
  - **HT-18:** convertir las sub-vistas de `AdminPage.tsx` (`UsuariosPage`, `BitacoraPage`,
    `AseguradorasPage`, `RecibosAnclaje`, `SaludAnclaje`) a `React.lazy` envueltas en un `<Suspense>` con
    fallback accesible (`role="status"`, `aria-live="polite"`). Configurar
    `build.rollupOptions.output.manualChunks` en `apps/web/vite.config.ts` agrupando vendors principales
    sin subir `chunkSizeWarningLimit`.
- **Casos borde:** cambiar de pestaña en `/admin` muestra el estado de carga accesible sin romper el
  foco ni `diseno.spec.ts`.
- **Pruebas primero (TDD):** prueba de carga de pestañas lazy en `AdminPage.test.tsx` y prueba de que
  escribir un monto antes de resolverse `cuotas` en `FormularioPago` no es sobreescrito.
- **Verificación:**
  - `for i in $(seq 1 20); do pnpm --filter @oasis/web test FormularioPago.test.tsx FormularioPoliza.test.tsx PolizasPage.test.tsx || exit 1; done`
  - `pnpm --filter @oasis/web build` sin aviso de tamaño de chunk.

### T10. Numeración automática, pólizas por vencer y validación en lote (`frontend-spa`; HU-65, HU-67, HU-71)

- **Agente:** `frontend-spa`.
- **Depende de:** T8, T9.
- **Archivos:**
  - `apps/web/src/features/polizas/components/FormularioPoliza.tsx` y `FormularioPoliza.test.tsx`
  - `apps/web/src/features/polizas/pages/PolizasPage.tsx`, `PolizasPage.test.tsx`, `api.ts`, `hooks.ts`
  - `apps/web/src/features/dashboard/components/PanelPersonal.tsx` y su test
  - `apps/web/src/features/importaciones/pages/ImportarPage.tsx` y `ImportarPage.test.tsx`
  - `apps/web/src/features/pagos/pages/PagosPage.tsx`, `PagosPage.test.tsx`, `api.ts`, `hooks.ts`
  - `apps/web/src/features/pagos/components/ValidarLoteDialog.tsx` (nuevo) y `ValidarLoteDialog.test.tsx`
- **Comportamiento:**
  - **HU-65:** retirar el campo editable «Número» del alta de póliza (mostrar nota breve «El número
    `POL-AAAA-NNNNN` se asigna automáticamente al guardar») y mostrarlo solo lectura en edición.
    Actualizar textos/ayuda de `ImportarPage` para pólizas (sin columna de número).
  - **HU-67:** en `PolizasPage`, añadir filtros de vencimiento («Por vencer en 30 días», «Por vencer en
    60 días» y rango de fechas) persistidos en la URL (`?venceEnDias=30|60`, `?venceDesde=`,
    `?venceHasta=`), mostrar los días restantes en cada fila vigente (ej. «En 12 días», «Vence hoy») y
    añadir en `PanelPersonal` la cifra «Pólizas por vencer (30 días)» con enlace a
    `/polizas?venceEnDias=30`.
  - **HU-71:** en `PagosPage`, añadir casillas de selección accesibles (`aria-label`) para pagos
    `REGISTRADO` y «Seleccionar todos en esta página», barra de acción contextual con cantidad y suma
    total (`formatearMoneda`), y `ValidarLoteDialog` (confirmación con casilla, cantidad y monto total;
    al confirmar llama a `POST /pagos/validar-lote`, invalida `pagos`/`polizas`/`recibos`/`indicadores` y
    muestra resumen de validados y lista de fallidos con su motivo).
- **Casos borde:** cambiar de página o filtro limpia la selección de pagos; pagos ya `VALIDADO` o
  `RECHAZADO` no tienen casilla seleccionable; en `ValidarLoteDialog` si todos fallan muestra el detalle
  sin cerrar silenciosamente; vista móvil 360 px sin desborde.
- **Pruebas primero (TDD):** tests Vitest de `FormularioPoliza` (sin input de número), `PolizasPage`
  (filtros 30/60 y días restantes), `PanelPersonal` (enlace a 30 días) y `ValidarLoteDialog` +
  `PagosPage` (selección múltiple y resultado parcial).
- **Verificación:** `pnpm --filter @oasis/web test polizas && pnpm --filter @oasis/web test pagos && pnpm --filter @oasis/web test dashboard`.

### T11. Gestión de cuentas de clientes y bitácora «Sistema» (`frontend-spa`; HU-60, HU-66)

- **Agente:** `frontend-spa`.
- **Depende de:** T8, T9.
- **Archivos:**
  - `apps/web/src/features/usuarios/api.ts`, `hooks.ts`
  - `apps/web/src/features/usuarios/components/CuentasClientesTab.tsx` (nuevo) y `CuentasClientesTab.test.tsx`
  - `apps/web/src/features/usuarios/pages/UsuariosPage.tsx` (selector «Personal» / «Cuentas de clientes»)
  - `apps/web/src/features/clientes/pages/ClienteDetallePage.tsx` (acciones rápidas de cuenta si existe)
  - `apps/web/src/features/auditoria/pages/BitacoraPage.tsx` y `BitacoraPage.test.tsx` (renderizar «Sistema» cuando `usuario` es `null`)
- **Comportamiento:**
  - **HU-60:** en `/admin?pestana=usuarios`, vista paginada «Cuentas de clientes» con búsqueda por nombre,
    identificación o correo, filtro de estado y acciones por fila: «Restablecer contraseña» (diálogo de
    confirmación que muestra la contraseña temporal una sola vez con botón de copiar y aviso si
    `correoEnviado === false`) y «Desactivar cuenta» / «Reactivar cuenta» (aclarando que no desactiva al
    cliente). En `/clientes/:id`, mostrar también esas acciones en la tarjeta de cuenta del cliente para
    el `ADMIN`.
  - **HU-66:** en `BitacoraPage`, cuando `fila.usuario === null`, mostrar «Sistema» en la columna de
    usuario sin errores de referencia nula.
- **Casos borde:** no mostrar «Último ingreso» (es HU-62 en S8); si el cliente está inactivo, deshabilitar
  o informar al intentar reactivar la cuenta; navegación por teclado y contraste Claroscuro v2.
- **Pruebas primero (TDD):** tests Vitest de `CuentasClientesTab` (búsqueda, restablecer con temporal
  única, desactivar/reactivar) y `BitacoraPage` con entrada del sistema.
- **Verificación:** `pnpm --filter @oasis/web lint && pnpm --filter @oasis/web typecheck && pnpm --filter @oasis/web test && pnpm --filter @oasis/web build`.

---

## 8. Fase 4 — Verificación e2e, revisión y Commit 1

### T12. Pruebas e2e del API y Playwright (`verificador`; HU-60, HU-65, HU-66, HU-67, HU-71, HT-07, HT-18)

- **Agente:** `verificador`.
- **Depende de:** T10, T11.
- **Archivos:**
  - `apps/api/test/polizas-s7.e2e-spec.ts` (HU-65 concurrencia + importación sin número, HU-66 cron idempotente + RN-01 por `fechaFin` + bitácora Sistema, HU-67 filtros 30/60/rango + indicador)
  - `apps/api/test/cuentas-cliente-gestion.e2e-spec.ts` (HU-60 listado, restablecer cierra sesiones, desactivar solo cuenta sin desactivar cliente, RBAC 403/404)
  - `apps/api/test/pagos-lote.e2e-spec.ts` (HU-71 lote exitoso y parcial con RN-01/RN-02, auditoría por pago)
  - `apps/api/test/eventos-seguridad.e2e-spec.ts` (HT-07 eventos 401/403/429/login fallido sin PII + contador `/metrics`)
  - `apps/api/test/acceso-por-rol.e2e-spec.ts` (actualizar con las nuevas rutas)
  - `apps/web/e2e/sprint-s7.spec.ts` (flujos de HU-60, HU-65, HU-67 y HU-71 en navegador real)
  - `apps/web/e2e/diseno.spec.ts` (añadir vista de cuentas de clientes y filtros de pólizas a `PANTALLAS`)
- **Comportamiento:** convertir cada criterio de aceptación de las historias de código del S7 en evidencia
  e2e automatizada contra la infraestructura local real (`compose.dev` + Hardhat + Mailpit).
- **Verificación:** `pnpm test:e2e && pnpm --filter @oasis/web test:e2e`.

### T13. Revisión del bloque de código oficial (`revisor` y dueños)

- **Agente:** `revisor`.
- **Depende de:** T12.
- **Comportamiento:** auditar el diff de Fases 1–4 contra `AGENTS.md`, `apps/api/src/modules/README.md`,
  sección 2 (D2–D12), `ponytail-review`, `security-review` y `accessibility`. Confirmar cero fugas de
  PII en eventos de seguridad, cero `any`, `@Roles` + `@Auditar` cubiertos, y que no se adelantó nada
  del S8. Máximo una ronda de corrección por dueños.

### T14. DoD del bloque de código oficial y T15. Commit 1 (`sesión principal`)

- **Agente:** sesión principal.
- **Depende de:** T13.
- **Verificación (T14):**
  ```bash
  pnpm -r build && pnpm -r lint && pnpm format:check && pnpm -r typecheck
  pnpm deps:check && pnpm deps:check:negativo
  pnpm test
  pnpm test:e2e
  pnpm --filter @oasis/web test:e2e
  ```
- **Commit 1 (T15):** verificar con `git status` que no entren `.env*`, `.superpowers/`, `SESION_ANTERIOR.md`
  ni archivos fuera del alcance, y crear el commit de código oficial del S7 (`feat(srpp): …`, sin push
  ni etiquetas).

---

## 9. Fase 5 — Contenedores, servidor, monitoreo y herramientas locales de evaluación

Dos carriles en paralelo: `infra` (T16–T19) y `documentacion` (T20).

### T16. Contenedores endurecidos, usuarios BD y Redis con contraseña (`infra`; HT-05)

- **Agente:** `infra`.
- **Depende de:** T15.
- **Archivos:** `compose.prod.yaml`, `compose.dev.yaml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`,
  `infra/postgres/init/01-roles.sh` (nuevo).
- **Comportamiento:** aplicar D13 y D14 (imágenes base por digest, `read_only: true`, `cap_drop: [ALL]`,
  `no-new-privileges`, usuarios no root, `tmpfs` mínimos documentados, `oasis_migrator` y `oasis_app`,
  `REDIS_PASSWORD` obligatoria en prod y dev).
- **Casos borde:** verificar que `oasis_app` tiene `INSERT`/`UPDATE`/`SELECT` en `secuencia_poliza` y
  `bitacora_auditoria` y `DELETE` únicamente en `cuota`; verificar que Prisma y Caddy no fallen con
  `read_only: true`.
- **Verificación:** `docker compose -f compose.prod.yaml config` limpio; `docker inspect` confirma
  `ReadonlyRootfs: true`, usuario no root, `CapDrop: [ALL]`; `redis-cli` sin contraseña → `NOAUTH`.

### T17. Prueba local de producción y Grype (`infra`; HT-05)

- **Agente:** `infra`.
- **Depende de:** T16.
- **Archivos:** `infra/scripts/prod-local.sh` (nuevo), `compose.prod.local.yaml` (nuevo),
  `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`.
- **Comportamiento:** D15. `prod-local.sh` construye las 3 imágenes (`api`, `migrator`, `web`), levanta
  `compose.prod.yaml` + `compose.prod.local.yaml`, ejecuta prueba de permisos de `oasis_app` (`CREATE
TABLE` y `DELETE FROM "pago"` deben fallar), verifica que `api` no tiene `OPERATOR_PRIVATE_KEY`, corre
  prueba de humo (`/api/v1/health`, `/`, login) y limpia con `down -v`. Añadir job de Grype fijado por
  SHA en `ci.yml` y `deploy.yml` (`severity-cutoff: critical`, `fail-build: true`).
- **Verificación:** `bash infra/scripts/prod-local.sh` en verde; `shellcheck infra/scripts/*.sh` sin
  avisos.

### T18. Scripts del servidor, respaldos restic y monitoreo con alertas (`infra`; HT-06, HT-07)

- **Agente:** `infra`.
- **Depende de:** T17.
- **Archivos:** `infra/scripts/bootstrap-vps.sh`, `infra/scripts/deploy.sh`,
  `infra/scripts/backup-restic.sh` (nuevo), `infra/scripts/restore-restic.sh` (nuevo),
  `infra/systemd/oasis-backup.service` (nuevo), `infra/systemd/oasis-backup.timer` (nuevo),
  `compose.monitoring.yaml`, `infra/monitoring/grafana/provisioning/alerting/` (nuevo),
  `.github/workflows/deploy.yml`.
- **Comportamiento:** D16 y D18. Scripts con `set -Eeuo pipefail`, `trap`, idempotentes y sin imprimir
  secretos. `deploy.sh` aplica `GRANT DELETE ON TABLE cuota TO oasis_app` tras `migrate`, despliega
  monitoreo y revierte a la etiqueta anterior si falla el humo. Reglas de alerta Grafana provisionadas
  para `oasis_eventos_seguridad_total` (`LOGIN_FALLIDO > 20` y `PROHIBIDO|LIMITE > 50` en 5 min).
- **Pruebas locales:** `bootstrap-vps.sh --dry-run` en contenedor Debian; reversión de `deploy.sh` con
  imagen rota; `backup-restic.sh` + `restore-restic.sh` contra repo restic temporal comparando conteos;
  `docker compose port` de Grafana vacío; `curl` a `/metrics` por Caddy → `404`; `promtool check rules`
  limpio.

### T19. Siembra de evaluación, ajuste de k6 a HU-65 y verificación del análisis (`infra`; HT-10, HT-17)

- **Agente:** `infra`.
- **Depende de:** T18.
- **Archivos:** `infra/k6/sembrar-evaluacion.ts` (nuevo), `infra/k6/evaluacion.js` (actualizar OP2 para
  no enviar `numero` tras HU-65), `infra/evaluacion/analisis_eficiencia.py`, `exportar_prometheus.py`.
- **Comportamiento:** D19 y D20. `sembrar-evaluacion.ts` siembra de forma determinista (semilla fija)
  5 000 clientes, 8 000 pólizas y 40 000 pagos + recibos válidos por RN-11, y verifica que la cola de
  anclaje está vacía. En la corrida de humo local contra `prod-local`, comprobar también `EXPLAIN ANALYZE`
  de `GET /pagos` (HT-17) con los 40 000 pagos sembrados para confirmar uso real de `idx_pago_poliza_estado`.
- **Verificación:** siembra en < 10 min y determinista; corrida de humo `ESCENARIO=E1` de `evaluacion.js`
  en verde; `analisis_eficiencia.py` genera los CSV con las 8 medidas sin nulos y `hipotesis.csv`.

### T20. Contraste de ADRs y guía paso a paso del VPS (`documentacion`; HT-06)

- **Agente:** `documentacion` (en paralelo con T16–T19).
- **Depende de:** T15.
- **Archivos:** `docs/despliegue.md`, `docs/adr/ADR-009-*.md` y `docs/adr/ADR-026-*.md` (solo si el plan
  precisó algún detalle).
- **Comportamiento:** actualizar `docs/despliegue.md` con el procedimiento exacto de T23–T27 (usuario
  `oasis`, `.env.prod`/`.env.worker`/`/etc/oasis/restic.env`, `oasis_migrator`/`oasis_app`, restic/B2,
  Brevo, monitoreo sin puertos y evaluación HT-10).

### T20b. Revisión de infraestructura (`revisor`)

- **Agente:** `revisor`.
- **Depende de:** T19, T20.
- **Comportamiento:** revisar el diff de Fase 5 contra D13–D20, `security-review` y `ponytail-review`:
  contenedores endurecidos, permisos de `oasis_app`, ausencia de secretos, `shellcheck`, reversión de
  `deploy.sh` y OP2 de k6 alineado a HU-65.

### T21. Definición de Terminado local y punto de control previo a `v1.0.0` (`sesión principal`)

- **Agente:** sesión principal.
- **Depende de:** T20b.
- **Verificación completa:**
  ```bash
  pnpm install --frozen-lockfile
  pnpm -r build && pnpm -r lint && pnpm format:check && pnpm -r typecheck
  pnpm deps:check && pnpm deps:check:negativo
  pnpm test
  pnpm test:e2e
  pnpm --filter @oasis/web test:e2e
  bash infra/scripts/prod-local.sh
  shellcheck infra/scripts/*.sh
  ```
- **Punto de control (D24):** presentar al autor la evidencia de todas las comprobaciones (incluidos
  `EXPLAIN` de HT-17, build sin avisos de HT-18, 20 corridas de HT-19, `docker inspect` y Grype de HT-05)
  y esperar **«aprobado» explícito**.

### T22. Commit 2 (`sesión principal`)

- **Agente:** sesión principal.
- **Depende de:** aprobación explícita de T21.
- **Comportamiento:** crear Commit 2 (`feat(infra): …`) con todo el trabajo de Fase 5. Pedir al autor el
  push de la rama, su fusión a `main` y la creación de la etiqueta `v1.0.0`. **A partir de la etiqueta
  `v1.0.0` comienza el congelamiento (D1).**

---

## 10. Fases remotas (condicionadas a VPS, dominio, Brevo y B2)

> **Criterio de parada:** si el VPS, el dominio con DNS, Brevo o Backblaze B2 aún no están disponibles,
> el sprint se detiene tras T22. Se registra R1 en el ledger y **el S7 no se declara cerrado** hasta
> completar las Fases 6 y 7.

### Fase 6 — Despliegue de `v1.0.0` (H4 · por reprogramar)

#### T23. Preparación del VPS (`sesión principal + desarrollador`; HT-06)

- Seguir D21: ejecutar `bootstrap-vps.sh` (D16), verificar SSH sin root/contraseña, `ufw`, `fail2ban`,
  `unattended-upgrades`, `docker`, registro DNS A, archivos `/opt/oasis/.env.prod`, `.env.worker` y
  `/etc/oasis/restic.env` (permisos `600`, verificados solo con `stat` y `grep -c`), cuenta operadora de
  producción con `grant-registrador.ts` en Amoy (guardar txHash), SPF/DKIM/DMARC en Brevo, entorno
  `production` en GitHub y unidades `systemd`.

#### T24. Despliegue por HTTPS, TLS y prueba de humo (`sesión principal + desarrollador`; HT-06)

- Aprobar `deploy.yml` sobre `v1.0.0`, verificar certificado TLS Let's Encrypt (`curl -sI` + `openssl`),
  humo de `/api/v1/health`, SPA y login, seed mínimo de producción, envío real de correo por Brevo
  (SPF/DKIM `pass`) y anclaje real de un pago de prueba en Amoy (anulado después con HU-27).
- **H4 (por reprogramar):** `v1.0.0` desplegada por HTTPS con humo en verde.

#### T25. Respaldos y monitoreo en el VPS (`sesión principal + desarrollador`; HT-06, HT-07)

- Activar timer de respaldos, ejecutar respaldo manual (`restic snapshots` en B2) y probar restauración
  del respaldo cifrado en contenedor limpio + restauración del `pg_dump` local de 7 días.
- Levantar `compose.monitoring.yaml`, verificar `curl https://<dominio>/metrics` → `404`, `docker compose
port` de Grafana vacío, y comprobar por túnel SSH (`ssh -L 3001:localhost:3001`) los 4 objetivos de
  Prometheus, el tablero y las alertas con el contador `oasis_eventos_seguridad_total` activo.

### Fase 7 — Evaluación ISO/IEC 25023 y cierre (H6 · por reprogramar)

#### T26. Piloto y diez repeticiones (`sesión principal + desarrollador`; HT-10)

- **Piloto (no contabilizado):** respaldo previo verificado, levantar `compose.evaluacion.yaml`
  (Prometheus 1 s, 1 800 req/min), correr `sembrar-evaluacion.ts`, ejecutar 1 repetición de E1 y 1 de E2
  desde máquina externa con `grafana/k6:1.0.0`, exportar Prometheus y `recibos.sql` y validar CSVs.
- **Diez repeticiones:** ejecutar `python infra/evaluacion/sortear_orden.py` una vez; correr las 5 de E1
  y 5 de E2 en ese orden (siembra → cola vacía → k6 → esperar anclaje → exportar Prometheus y recibos).
  Cualquier repetición fallida se repite y se declara en el informe.

#### T27. Análisis y limpieza del entorno (`sesión principal + desarrollador`; HT-10)

- Ejecutar `analisis_eficiencia.py` hacia `docs/evaluacion/desempeno/`.
- Vaciar volúmenes de evaluación (`down -v`), levantar `compose.prod` + `compose.monitoring` sin
  `compose.evaluacion.yaml`, aplicar `migrate deploy` y repetir humo (base limpia para datos reales S8).
- Levantar el congelamiento (D1). **H6 (por reprogramar):** evaluación concluida.

#### T28. Informe de desempeño y documentación final (`documentacion`; HT-10, HT-06, HT-07)

- Redactar `docs/evaluacion/desempeno/informe-desempeno.md` (entorno VPS-1, `v1.0.0`, método, 8 medidas
  frente a umbrales, OP5 y gas medio, gráficas, amenazas a la validez y contraste de hipótesis).
- Actualizar `CLAUDE.md`, `docs/despliegue.md`, `docs/proteccion-datos/encargados.md` y
  `docs/sprints/README.md`.

#### T29. Informe del sprint y Commit 3 (`sesión principal`)

- Redactar `docs/sprints/sprint-s7.md` con evidencia real de las 12 historias, DoD, decisiones, horas de
  backlog (56 h), pendientes heredados y acciones del autor.
- Crear Commit 3 (`docs(docs): …`) solo con documentación y evidencia, sin push.

---

## 11. Trazabilidad criterio → prueba → evidencia (12 historias oficiales)

| Historia | Criterio clave                                                                                                                        | Prueba automatizada / verificación                                                                                             | Evidencia final                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| HT-05    | Dockerfiles, `compose.dev`/`prod`, redes, límites, clave solo en worker                                                               | `docker compose config`, `prod-local.sh`                                                                                       | `compose.*.yaml`, `Dockerfile`s, ledger                   |
| HT-05    | Sin root, `read_only`, `cap_drop: ALL`, `no-new-privileges`, roles BD, Redis con contraseña, Grype                                    | `docker inspect`, prueba `oasis_app` y `NOAUTH` en `prod-local.sh`, job Grype                                                  | `01-roles.sh`, `prod-local.sh`, `ci.yml`/`deploy.yml`     |
| HT-06    | VPS endurecido, TLS automático, GHCR + humo + reversión, `REGISTRADOR_ROLE` Amoy                                                      | `bootstrap-vps.sh --dry-run`, prueba reversión local, ejecución remota T23–T24                                                 | `servidor.md`, enlace `deploy.yml`, txHash                |
| HT-06    | `pg_dump` 7 días + restic B2 30 días con restauración probada                                                                         | prueba local restic (T18) y restauración limpia remota (T25)                                                                   | `backup-restic.sh`, `restore-restic.sh`, `servidor.md`    |
| HT-07    | `/metrics` interno, `compose.monitoring`, Grafana sin puertos                                                                         | `curl /metrics → 404`, `docker compose port`, `promtool`                                                                       | `compose.monitoring.yaml`, `servidor.md`                  |
| HT-07    | Eventos de seguridad sin PII + alertas por correo                                                                                     | `eventos-seguridad.spec.ts`, `eventos-seguridad.e2e-spec.ts`, reglas provisionadas                                             | `eventos-seguridad.ts`, `alerting/`, `servidor.md`        |
| HT-10    | E1 y E2 sobre OP1–OP6 (5 rep c/u), 8 medidas ISO, OP5, gas, puntaje e hipótesis                                                       | humo local T19 + piloto y 10 repeticiones (T26–T27)                                                                            | `docs/evaluacion/desempeno/*.csv`, `informe-desempeno.md` |
| HT-17    | Índice `idx_pago_poliza_estado` en `(poliza_id, estado)` antes de `v1.0.0`                                                            | `EXPLAIN` en T3 y `EXPLAIN ANALYZE` con 40 000 pagos en T19                                                                    | migración Prisma, salida `EXPLAIN` en ledger              |
| HT-18    | `React.lazy` accesible, sin aviso de chunk en build, tests en verde                                                                   | `AdminPage.test.tsx`, `pnpm --filter @oasis/web build`, Vitest + Playwright                                                    | `AdminPage.tsx`, `vite.config.ts`, salida build           |
| HT-19    | Causa raíz corregida en 3 pruebas intermitentes, 20 corridas sin reintentos                                                           | bucle de 20 corridas consecutivas en T9                                                                                        | diff de los 3 specs + `FormularioPago.tsx`, ledger        |
| HU-60    | Lista paginada cuentas `CLIENTE`, restablecer temporal + correo + cerrar sesiones, desactivar/reactivar solo cuenta, bitácora         | `cuentas-cliente.use-cases.spec.ts`, `CuentasClientesTab.test.tsx`, `cuentas-cliente-gestion.e2e-spec.ts`, `sprint-s7.spec.ts` | endpoints `/usuarios/clientes*`, UI `/admin`, e2e         |
| HU-65    | `POL-AAAA-NNNNN` secuencial sin huecos, no editable, HU-34 sin número, históricas intactas                                            | `numero-poliza.spec.ts`, concurrencia en repo, `polizas-s7.e2e-spec.ts`, `FormularioPoliza.test.tsx`                           | tabla `secuencia_poliza`, API/SPA/importación, e2e        |
| HU-66    | Cron diario Guayaquil idempotente, RN-01 bloquea pagos fuera de vigencia, bitácora Sistema                                            | `marcar-polizas-vencidas.use-case.spec.ts`, `pagos.use-cases.spec.ts`, `polizas-s7.e2e-spec.ts`, `BitacoraPage.test.tsx`       | `vencimiento-polizas.task.ts`, `usuarioId` nullable, e2e  |
| HU-67    | Filtros 30/60 días y rango, contador en panel con enlace, días restantes por fila                                                     | `polizas.use-cases.spec.ts`, `PolizasPage.test.tsx`, `PanelPersonal.test.tsx`, `polizas-s7.e2e-spec.ts`, `sprint-s7.spec.ts`   | `GET /polizas`, `GET /indicadores`, `PolizasPage.tsx`     |
| HU-71    | Selección múltiple `REGISTRADO`, confirmación con cantidad y total, transacción por pago sin detener lote, resumen validados/fallidos | `validar-pagos-lote.use-case.spec.ts`, `ValidarLoteDialog.test.tsx`, `pagos-lote.e2e-spec.ts`, `sprint-s7.spec.ts`             | `POST /pagos/validar-lote`, `ValidarLoteDialog.tsx`, e2e  |

---

## 12. Horas de backlog oficial

| Historia  |  Horas |
| --------- | -----: |
| HT-05     |      8 |
| HT-06     |      8 |
| HT-07     |      5 |
| HT-10     |     14 |
| HT-17     |      1 |
| HT-18     |      1 |
| HT-19     |      2 |
| HU-60     |      4 |
| HU-65     |      3 |
| HU-66     |      3 |
| HU-67     |      3 |
| HU-71     |      4 |
| **Total** | **56** |

---

## 13. Riesgos y criterios de parada

| #   | Riesgo                                               | Respuesta y criterio de parada                                                                                                                   |
| --- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | VPS, dominio, Brevo o B2 siguen sin contratar        | Completar Fases 0–5 y Commit 2 en local. **Parada obligatoria** antes de Fase 6; H4 y H6 quedan «por reprogramar» y el S7 no se declara cerrado. |
| R2  | Contradicción con `docs/referencia/` o cifras 68/405 | **Parada inmediata:** reportar la contradicción al autor sin modificar las cifras aprobadas ni `PRODUCT_BACKLOG.md`.                             |
| R3  | `read_only: true` rompe Prisma, Caddy o worker       | Añadir `tmpfs` mínimo y documentar la excepción junto al servicio en `compose.prod.yaml`.                                                        |
| R4  | HU-65 rompe pruebas antiguas o `k6/evaluacion.js`    | Actualizar fixtures/helpers de pólizas en T4/T12 y OP2 de `evaluacion.js` en T19 antes del congelamiento de `v1.0.0`.                            |
| R5  | Una medida ISO/IEC 25023 no alcanza su umbral en E2  | Resultado científico válido: reportar el nivel real y el contraste de hipótesis sin alterar código ni hardware durante la medición (D1).         |
| R6  | Secreto expuesto en salida remota                    | Usar solo `stat` y conteos (nunca `cat`); si se expone un secreto, **parada**, rotar según plan de incidentes (HT-16) y limpiar el ledger.       |
| R7  | Alguna prueba de HT-19 falla en las 20 corridas      | **Parada en T9:** volver a `systematic-debugging` hasta eliminar la causa raíz; prohibido añadir reintentos.                                     |

---

## 14. Prompt de arranque definitivo

```text
Ejecuta el Sprint 7 del SRPP – Oasis Seguros siguiendo estrictamente `docs/sprints/sprint-s7-plan.md`,
`AGENTS.md`, `CLAUDE.md` y `apps/api/src/modules/README.md`.

Contexto y reglas obligatorias:
- Rama actual: `feat/sprint-s7-liberacion-evaluacion`. Preserva todos los cambios locales sin commit;
  prohibido ejecutar `git reset`, `git clean` o `git checkout` destructivo.
- Alcance oficial: 12 historias, 56 h (HT-05, HT-06, HT-07, HT-10, HT-17, HT-18, HT-19, HU-60, HU-65,
  HU-66, HU-67, HU-71). No adelantes historias del S8 (HU-50, HU-31, HU-52, HU-62, HU-68, HT-08, HT-09,
  HT-11) ni edites `docs/referencia/PRODUCT_BACKLOG.md`, la tesis ni los documentos Word.
- Orquestación: usa `subagent-driven-development`, `ponytail` y `verification-before-completion`; delega
  cada tarea T0–T29 al agente de área indicado en la sección 0.1 y guarda el ledger en
  `.superpowers/sdd/sprint-s7-plan/`.
- TDD estricto en toda lógica nueva (prueba roja antes del código). En HT-19 exige 20 corridas seguidas
  en verde sin reintentos. En HT-17 verifica el uso de `idx_pago_poliza_estado` con `EXPLAIN`.
- Respeta Claroscuro v2 (`apps/web/DESIGN.md`) y todas las decisiones D1–D25.
- Puntos de control: detente en T21 con el DoD completo local (`build`, `lint`, `format:check`,
  `typecheck`, `deps:check`, `test`, `test:e2e`, Playwright, `prod-local.sh`, Grype y `shellcheck`) y
  espera mi «aprobado» antes del Commit 2.
- Nunca hagas `git push`, PR ni etiquetas; nunca inventes fechas, credenciales, evidencia ni aceptación.
- Si al terminar Fase 5 el VPS, dominio, Brevo o Backblaze B2 aún no están disponibles, detente en el
  criterio R1 dejando H4 y H6 «por reprogramar» y el S7 abierto hasta completar Fases 6 y 7.

Empieza por la Fase 0 (T0) y repórtame el estado inicial antes de lanzar la Fase 1.
```
