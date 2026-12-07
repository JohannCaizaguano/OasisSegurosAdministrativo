# Sprint S8 — Plan de implementación

- **Historias:** HU-50 (8 h), HU-31 (4 h), HT-09 (12 h), HT-08 (9 h), HT-11 (10 h), HU-52 (5 h),
  HU-62 (2 h) y HU-68 (6 h).
- **Horas:** 56 h de backlog sobre 56 h de capacidad. No hay holgura comprometida dentro del sprint;
  las incidencias de aceptación requieren una nueva decisión de alcance y estimación.
- **Épicas:** EP-01 (HU-31, HU-52, HU-62), EP-03 (HU-68), EP-04 (HU-50), EP-07 (HT-08) y EP-08
  (HT-09, HT-11).
- **Fechas objetivo:** 14/12/2026 – 25/12/2026, con cierre objetivo la fecha por confirmar. H5 y H7 tienen como
  objetivo la fecha por confirmar y H8 la fecha por confirmar; todas dependen de cerrar antes la evaluación y se reprograman si el
  VPS no está disponible.
- **Nombre del sprint:** «Pagos notificados, aceptación y entrega». Sale como `v1.1.0` (D1).
- **Rama:** `feat/sprint-s8-aceptacion-entrega`. **Hasta tres commits** (D19) y un solo PR.
- **Ejecuta:** la sesión principal con `subagent-driven-development` y los agentes de área de
  `.opencode/agents/` (sección 0.1). Los pasos en el servidor los ejecuta el desarrollador (S7 D19).
- **Precondición:** `v1.0.0` desplegada y evaluada, con la base vacía para los datos reales (S7 T17).
  Si no, aplica R1.

Este documento es el Sprint Backlog de S8, el último del proyecto. Las reglas generales están en
`AGENTS.md`, el mapa técnico en `CLAUDE.md` y las reglas de los módulos del API en
`apps/api/src/modules/README.md`. Cada agente lee los tres antes de empezar. La fuente de verdad está
en `docs/referencia/`, que no se edita: si algo de este plan la contradice, gana la referencia;
detente y repórtalo.

**Cómo leer las tareas.** Cada tarea indica su **agente**, sus **archivos**, sus **skills**, el
comportamiento esperado, los casos borde, las pruebas que se escriben primero y su verificación. Los
bloques **Ejemplo (orientativo)** muestran la forma o la parte delicada; se adaptan al código real.

## 0. Reglas de ejecución

1. La sesión principal ejecuta las fases en orden: 0 → 1 → 2 → 3 → 4 → 5 → 6. Ningún agente arranca
   una fase por su cuenta. **El calendario es un objetivo:** el commit 1, la aceptación y la entrega se fijan cuando la evaluación del S7 esté cerrada y el VPS disponible.
2. TDD en toda lógica nueva (`test-driven-development`): primero la prueba en rojo, luego el código.
   Antes de cerrar una fase, la sesión principal usa `verification-before-completion` y guarda la
   salida en el ledger.
3. Cada agente invoca al empezar las skills de su tarea en el orden de `AGENTS.md`: proceso →
   tecnología → `ponytail` decide el tamaño.
4. Tras cambiar `packages/shared/src`: `pnpm --filter @oasis/shared build` y borrar
   `apps/web/node_modules/.vite`.
5. Nunca se edita `docs/referencia/`.
6. **Commits (D19):** commit 1 (T17, código), commit 2 (T22, correcciones de la aceptación, si hace
   falta) y commit 3 (T27, solo documentación). Los hace la sesión principal, sin líneas de
   atribución; antes, `git config user.name` debe ser `JohannCaizaguano`. **Sin push, PR ni
   etiquetas**: los hace el usuario.
7. No se adelanta trabajo ni se agrega funcionalidad nueva: lo que surja en la aceptación o en la
   capacitación queda sin asignación documental hasta que el Product Owner decida su destino.
8. Comentarios solo para el porqué no obvio. Simplificaciones deliberadas con `ponytail:` (techo y
   salida).
9. En la fase paralela cada agente compila y prueba **solo su paquete** (`pnpm --filter …`); nadie
   ejecuta `pnpm -r build` ni `pnpm install` hasta que la sesión principal cierre la fase.
10. Las dependencias nuevas las instala **la sesión principal** en T0 (D17): los agentes no editan
    `package.json` ni el lockfile.
11. **Acciones en el servidor y datos reales:** como en el S7 (D19 de ese plan), la sesión principal
    propone cada comando, el desarrollador lo ejecuta y la salida se verifica antes del siguiente.
    Ninguna credencial pasa por la IA y ningún dato personal de los clientes de Oasis entra al
    ledger, a los informes ni a los manuales.
12. **Punto de control antes del commit 1 (D20):** la sesión principal se detiene en T15, presenta
    las capturas y espera un «aprobado» explícito.

### 0.1 Agentes y coordinación

| Agente            | Edita                                                              | Fases   | Tareas                                |
| ----------------- | ------------------------------------------------------------------ | ------- | ------------------------------------- |
| sesión principal  | archivos raíz, ledger                                              | 0–6     | T0, T14, T15, T17, T18, T22, T26, T27 |
| `contrato-shared` | `packages/shared/src/` (salvo `abi/`), `apps/web/src/contratos/`   | 1       | T1, T2                                |
| `documentacion`   | `docs/` (salvo `referencia/`), `CLAUDE.md`, `AGENTS.md`, READMEs   | 1, 4, 6 | T3, T16, T21, T23, T25                |
| `backend-api`     | `apps/api/src/`, `apps/api/prisma/`                                | 2, 4, 6 | T4–T8, T22                            |
| `infra`           | `infra/`, `compose.*.yaml`, `Dockerfile`s, `Caddyfile`, `.github/` | 2, 4    | T9                                    |
| `frontend-spa`    | `apps/web/src/` (salvo `contratos/`)                               | 3, 4, 6 | T10, T11, T22                         |
| `verificador`     | `apps/api/test/`, `apps/web/e2e/`                                  | 4, 6    | T12, T22                              |
| `revisor`         | nada (solo su nota del ledger)                                     | 4       | T13                                   |
| desarrollador     | servidor, sesiones con Oasis, firmas                               | 5, 6    | pasos de T18–T20, T24–T26             |

```text
Semana 1 (14–fecha por confirmar)
  Fase 0  sesión principal ── T0 pendientes del S7, rama, dependencias, datos de la sesión, línea base
  Fase 1  contrato-shared ── T1 → T2        documentacion ── T3 (en paralelo)
  Fase 2  ┌ backend-api ── T4 → T5 → T6 → T7 → T8
          └ infra ── T9
  Fase 3  frontend-spa ── T10 → T11
  Fase 4  verificador ── T12 · revisor ── T13 → correcciones · sesión principal ── T14 DoD,
          T15 capturas y PUNTO DE CONTROL · documentacion ── T16 · sesión principal ── T17 COMMIT 1
          ── el desarrollador hace push y etiqueta v1.1.0 (fecha por confirmar) ──
  Fase 5  T18 despliegue, flujo principal con datos de PRUEBA, ZAP y alerta de prueba (fecha por confirmar)
          T19 importación de los datos reales por el personal de Oasis (fecha por confirmar)
          T20 sesión de aceptación (fecha por confirmar)
Semana 2 (21–25/12)
  Fase 6  documentacion ── T21 acta, incidencias, ZAP y ASVS · dueños + verificador ── T22
          correcciones bloqueantes → COMMIT 2 (fix), si hace falta (21–fecha por confirmar) ·
          documentacion ── T23 manuales finales · T24 capacitación (fecha por confirmar) · T25 acta de entrega ·
          T26 paso a producción (fecha por confirmar) · sesión principal ── T27 informe y COMMIT 3 (fecha por confirmar)
```

**Por qué el orden.** HT-08 va después de la evaluación del S7 para no alterar la versión medida
(D1). El commit 1 debe existir la fecha por confirmar para que el despliegue de la fecha por confirmar incluya todo lo que el
personal usará en la aceptación. Si la semana 1 termina antes, la Fase 4 se adelanta: lo que no se
mueve son las fechas con Oasis.

**Traspasos.** Cada agente cierra su tarea con una nota en `.superpowers/sdd/sprint-s8-plan/<agente>.md`
(qué hizo, salida resumida de sus comandos, desvíos con su motivo y lo que necesita el siguiente) y
responde a la sesión principal con un resumen corto.

**Fronteras.** Si un agente necesita un cambio fuera de su carpeta, no lo hace: lo anota y la sesión
principal relanza al dueño. Si el `verificador` encuentra un bug de producto, deja la prueba en rojo
como evidencia.

**Frenos.** Si una decisión de la sección 2 deja de ser viable, la sesión principal se detiene e
invoca `grilling` con su recomendación. Los agentes no reabren decisiones.

### 0.2 Skills por tarea

| Momento                        | Agente            | Skills                                                                                                        |
| ------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------- |
| Todo el sprint                 | sesión principal  | `subagent-driven-development`, `ponytail`, `verification-before-completion`; `grilling` solo como freno       |
| Toda lógica nueva              | todos             | `test-driven-development`                                                                                     |
| Fallo o prueba roja inesperada | todos             | `systematic-debugging`                                                                                        |
| T1–T2 esquemas                 | `contrato-shared` | `zod`, `vitest`                                                                                               |
| T3, T16, T21, T23, T25         | `documentacion`   | `humanizador-es` al final de cada documento; `evaluador-tesis-software-espoch` si el autor lo pide            |
| T4 migración                   | `backend-api`     | `prisma-cli`, `prisma-client-api`                                                                             |
| T5–T8 API                      | `backend-api`     | `nestjs-best-practices`, `nodejs-best-practices`, `nodejs-backend-patterns`, `prisma-client-api`              |
| T9 cabeceras y ZAP             | `infra`           | `bash-defensive-patterns`                                                                                     |
| T10–T11 SPA                    | `frontend-spa`    | `react-best-practices`, `react-hook-form`, `zod`, `impeccable` (`craft`, `harden`), `accessibility`, `vitest` |
| T12 e2e y Playwright           | `verificador`     | `playwright-best-practices`, `nestjs-best-practices`                                                          |
| T13 revisión                   | `revisor`         | `ponytail-review`, `security-review` (diff), `accessibility`                                                  |
| T22 correcciones               | dueños            | `systematic-debugging`, `test-driven-development`                                                             |

**`impeccable`.** Manda `apps/web/DESIGN.md`. La carga de la aseguradora reutiliza el asistente de
`ImportarPage` (S6) y la recuperación de contraseña sigue el estilo del login.

**Sin worktrees ni commits por tarea.** Ledger y capturas en `.superpowers/sdd/sprint-s8-plan/`
(ignorado por git).

## 1. Alcance

### HU-50 — Pagos notificados por la aseguradora (RF-56)

- Se elige la aseguradora y se carga un .xlsx o CSV (identificación del cliente, ramo, fecha de cobro,
  monto y referencia) según una plantilla descargable.
- Cada fila aplica las reglas del registro manual (RN-01, RN-02) e identifica la póliza por aseguradora,
  cliente y ramo; si hay varias coincidencias, el operador elige una antes de confirmar (RN-23).
- Una referencia ya registrada para la misma póliza se rechaza (RN-22).
- Vista previa con válidas y errores por fila antes de confirmar.
- Pagos REGISTRADO con Débito bancario, validables de uno en uno o todos los de la carga con una
  sola confirmación.
- Resumen del resultado y la carga en la bitácora.

### HU-31 — Recuperar contraseña por correo (RF-36, RNF-29)

- La respuesta no revela si el correo existe.
- El enlace es de un solo uso y vence a los 30 minutos.
- La nueva contraseña cumple la política; al restablecerla se cierran las sesiones activas.

### HT-08 — Endurecimiento de seguridad (RNF-09 a RNF-13, RNF-35, RNF-36)

- Helmet y Caddy aplican cabeceras de seguridad.
- Se verifican los límites de tasa en login y en la verificación de recibos.
- Ningún secreto versionado; validaciones, rechazos y anulaciones registran usuario y fecha.
- CSP de Caddy con `frame-ancestors 'none'`, `Permissions-Policy` y `Cross-Origin-Opener-Policy`.
- ZAP base contra el sistema desplegado sin alertas de riesgo alto ni medio.
- Contadores del límite en Redis (`@nest-lab/throttler-storage-redis`).
- Revisión registrada contra OWASP ASVS 5.0, nivel 2.

### HT-09 — Pruebas de aceptación con Oasis Seguros (RNF-23)

- Playwright cubre el flujo principal en Chromium, Firefox y WebKit.
- Se cargan los datos reales iniciales de clientes, aseguradoras y pólizas.
- La sesión de aceptación queda registrada en un acta.
- Las incidencias se corrigen o se registran en el backlog.

### HT-11 — Capacitación y entrega

- Un manual de usuario por rol (ADMIN, OPERADOR y CLIENTE).
- Manual técnico con instalación, configuración, respaldo y restauración.
- La capacitación queda registrada con lista de asistentes.
- El acta de entrega queda firmada por Oasis Seguros.

### HU-52 — Proteger las cuentas del personal

- Contraseñas robustas, segundo factor TOTP para ADMIN, códigos de recuperación y avisos de seguridad.

### HU-62 — Registrar el último ingreso de cada cuenta

- Guardar el último ingreso y mostrarlo en las listas de personal y de clientes, con orden y estado
  «Nunca». Se integra en la lista de cuentas creada por HU-60 en el S7.

### HU-68 — Renovar una póliza

- Copiar los datos de la póliza anterior, asignar un número nuevo con HU-65 y conservar el enlace
  recíproco. Depende de HU-65 y HU-66, terminadas en el S7.

### Deuda que entra y cierre de HT-07

- Límite de la verificación en memoria (S5 D4) → HT-08 (D6).
- Carreras de desactivación y login (deuda de S2 y S3) → HT-08 (D7).
- El API exige 8 caracteres de contraseña y la interfaz, 12 → HU-31 (D4).
- `enMora` en pólizas CANCELADA con cuotas vencidas → T7 (S6 §9).
- **HT-07 (criterios 4 y 5):** los eventos de seguridad y las alertas se codificaron en el S7; con la
  `v1.1.0` desplegada se comprueba la alerta de prueba por correo (T18).

### Fuera de alcance (no implementar)

- Pago en línea (HU-48 y HU-49, retiradas en el backlog v1.5).
- Cualquier funcionalidad nueva que surja en la aceptación o en la capacitación queda sin asignación
  documental hasta que el Product Owner decida su destino.

## 2. Decisiones tomadas (no reabrir)

| #   | Decisión                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Motivo                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Versión, orden y calendario**: el sprint entrega `v1.1.0` después de evaluar la nueva `v1.0.0`. HT-08 y HU-52 se desarrollan después de la medición. Las fechas del 16, 17, 18, 22 y fecha por confirmar son objetivos sujetos a cerrar la evaluación; si el VPS no está disponible, se reprograman y se registra el desvío.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | La evaluación mide una sola versión y no se contaminan sus resultados.                                                                        |
| D2  | **Pagos de la aseguradora (HU-50, ADR-024 y ADR-035)**: reutiliza `importaciones` con `tipo = PAGOS_ASEGURADORA` y `aseguradoraId`. Columnas: `identificacionCliente, ramo, fechaCobro, monto, referencia`. La póliza se identifica por aseguradora, cliente y ramo; si hay varias coincidencias, el operador elige una. Debe estar VIGENTE y dentro de vigencia (RN-01), con monto acumulado ≤ saldo (RN-02) y referencia única (RN-22). Confirmar crea pagos REGISTRADO con `DEBITO_BANCARIO`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | HU-65 elimina la digitación del número; la ambigüedad se resuelve antes de confirmar.                                                         |
| D3  | **Validar todos**: `POST /importaciones/:id/validar-pagos { confirmado: true }` valida en orden los pagos REGISTRADOS de esa carga con `ValidarPagoUseCase`, **cada uno en su transacción** (RN-01, RN-02 y RN-03 de nuevo), y responde `{ validados, fallidos: [{ pagoId, motivo }] }`: los que fallan no detienen a los demás. Deja una entrada de bitácora `VALIDAR` por pago más una `VALIDAR_CARGA` sobre `Importacion`. Los correos de HU-39 y el anclaje se encolan por pago como siempre.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Avance parcial: un pago malo no bloquea a los buenos (grilling del 24/10).                                                                    |
| D4  | **Recuperación (HU-31)**: `POST /auth/recuperar` (`@Public`, límite 5 por 15 min por IP y por correo) responde siempre 202 con el mismo cuerpo y en un tiempo similar (el trabajo real se encola; el API no espera). Token de 32 bytes aleatorios en base64url; se guarda su SHA-256 en `TokenRecuperacion` con `expiraEn = +30 min`; un token nuevo invalida los anteriores del usuario. Correo `recuperar-contrasena` con el enlace `${APP_PUBLIC_URL}/restablecer#token=<token>` (en el fragmento, para que no llegue a los logs del servidor). `POST /auth/restablecer { token, nuevaContrasena }` (`@Public`, límite 10 por 15 min por IP): token válido, no usado y no vencido; política vigente; marca `usadoEn`, cambia la contraseña, `debeCambiarContrasena = false` y `cerrarTodas`. Auditado como `RESTABLECER` sobre `Usuario` (con el propio usuario como autor). Usuarios inactivos: 202 sin enviar nada. El mínimo de contraseña del API pasa a 12 caracteres, como el de la interfaz (deuda del S6). | Criterios literales; sin enumeración de cuentas.                                                                                              |
| D5  | **Cabeceras (HT-08)**: en `apps/web/Caddyfile`: `Content-Security-Policy` con `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS de 1 año con `includeSubDomains` y `X-Content-Type-Options: nosniff`. Helmet en el API alineado (sin valores contradictorios). Si un componente necesita `style-src 'unsafe-inline'` (estilos en línea de Radix), se mide y se documenta como excepción en el ASVS.                                                                                                                                                                                                                          | Criterio literal.                                                                                                                             |
| D6  | **Límite en Redis**: `ThrottlerModule` con `ThrottlerStorageRedisService` sobre el cliente Redis existente; el `LimitePorUsuarioGuard` de S5 usa el mismo storage. Límites verificados en e2e: login (S2), recuperación (D4) y verificación 30/min por usuario (S5). Se retira el `ponytail:` de S5.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Sobrevive a reinicios y a más de una instancia.                                                                                               |
| D7  | **Carreras pendientes** (deuda de S2 y S3): (a) dos ADMIN que se desactivan a la vez → `SELECT … FOR UPDATE` sobre los ADMIN activos en `prisma-usuarios.repository.ts` dentro de la transacción (se retira el `ponytail:`); (b) login concurrente con la desactivación → el login comprueba `activo` **después** de crear la sesión en Redis y la revoca si el usuario se desactivó entre medias; prueba de concurrencia.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Endurecimiento después de la medición y antes de la aceptación.                                                                               |
| D8  | **ASVS 5.0 nivel 2**: `docs/seguridad/asvs-5.0-l2.md` con cada requisito aplicable, su estado (cumple, no aplica, excepción) y la evidencia (archivo, prueba o ADR); las excepciones con motivo y riesgo. ZAP base (`zaproxy/zap-stable`, `zap-baseline.py -t https://<dominio> -c infra/zap/reglas.tsv`) se ejecuta contra producción **después** del despliegue de la fecha por confirmar y su informe va a `docs/seguridad/zap-<fecha>.md`. Las alertas altas o medias se corrigen; las informativas se anotan.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Criterio literal.                                                                                                                             |
| D9  | **Navegadores (HT-09)**: Playwright con los proyectos `chromium`, `firefox` y `webkit` en `apps/web/playwright.config.ts`. El **flujo principal** (`flujo-principal.spec.ts`): login del operador → registrar pago → validar → recibo anclado → verificación del cliente con su QR → impresión. Corre en los tres navegadores en la CI (job con `pnpm exec playwright install --with-deps`). Contra el servidor se corre **una sola vez, la fecha por confirmar y antes de importar los datos reales**, con un cliente y una póliza de prueba llamados «PRUEBA — no usar»; al terminar, el recibo se anula (HU-27) y el cliente se desactiva.                                                                                                                                                                                                                                                                                                                                                                         | El criterio pide evidencia sobre el sistema real sin mezclarla con datos reales; RN-09 conserva los registros de prueba (grilling del 24/10). |
| D10 | **Sesión de aceptación** (fecha por confirmar, 2 h, presencial o videollamada con pantalla compartida): guion por rol en `docs/evaluacion/guion-aceptacion.md` con cada criterio de las historias de S2 a S8 agrupado por tarea del día del personal (no por historia); el personal ejecuta y el autor anota en el acta `docs/evaluacion/acta-aceptacion-2026-12-18.md` (asistentes, fecha, resultado por paso, incidencias con severidad). Las incidencias bloqueantes se corrigen en este sprint si caben (T22); las demás van a `docs/evaluacion/incidencias-aceptacion.md` con su destino, y el autor las agrega al backlog (que los agentes no editan).                                                                                                                                                                                                                                                                                                                                                          | Criterio literal y trazabilidad del Capítulo IV.                                                                                              |
| D11 | **Datos reales (HT-09)**: los importa el **personal de Oasis** en producción con su propia cuenta ADMIN y la importación de S6 (HU-34), guiado por el desarrollador con pantalla compartida o en persona, la fecha por confirmar. El desarrollador no manipula los archivos; la bitácora registra a Oasis como autor; el informe solo da conteos (clientes, pólizas, aseguradoras), nunca datos personales.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Oasis es responsable del tratamiento y el desarrollador solo encargado técnico (LOPDP; grilling del 24/10).                                   |
| D12 | **Manuales (HT-11)**: `docs/manuales/manual-administrador.md`, `manual-operador.md`, `manual-cliente.md` (tareas paso a paso con capturas de `prod-local` con la `v1.1.0` y el seed (datos sintéticos), en el lenguaje de PRODUCT.md y sin tecnicismos para el cliente) y `manual-tecnico.md` (arquitectura en una página que enlaza ARQUITECTURA.md, instalación desde cero, variables por archivo, despliegue, respaldo, restauración, rotación de secretos, monitoreo y solución de problemas frecuentes). Se exportan a PDF para Oasis (Pandoc o impresión del navegador).                                                                                                                                                                                                                                                                                                                                                                                                                                        | Criterio literal; ninguna captura con datos reales.                                                                                           |
| D13 | **Capacitación (fecha por confirmar, 2 h)**: agenda por rol y práctica guiada en producción con datos reales (las acciones de prueba se anulan o se registran como tales); registro `docs/evaluacion/capacitacion-2026-12-22.md` con asistentes, temas y preguntas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Criterio literal.                                                                                                                             |
| D14 | **Acta de entrega (fecha por confirmar)**: `docs/evaluacion/acta-entrega.md` con versión `v1.1.0`, URL, credenciales entregadas (sin escribirlas: se entregan en sobre o gestor de contraseñas), contrato de Amoy y su administrador en frío, respaldos activos, manuales, estado del monitoreo (D15) y periodo de soporte acordado; firmada por la gerencia de Oasis. El escaneo firmado queda fuera del repositorio; en el repositorio, la versión sin firmas y la constancia de que se firmó.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Criterio literal; sin datos personales ni firmas versionadas.                                                                                 |
| D15 | **Paso a producción (T26)**: `v1.1.0` desplegada con `compose.prod` como en la tabla 8-1. `compose.monitoring` se detiene y queda documentado cómo volver a activarlo (manual técnico); el acta registra que las alertas de HT-07 quedan inactivas salvo que Oasis pida mantenerlas.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Tabla 8-1: «Producción» usa solo `compose.prod`.                                                                                              |
| D16 | **Datos de la sesión**: el desarrollador da en T0 la hora de la sesión de la fecha por confirmar, la de la capacitación de la fecha por confirmar y la de la entrega de la fecha por confirmar con Oasis. Ninguna se versiona.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Datos que no son del repositorio.                                                                                                             |
| D17 | **Dependencias** (T0): `apps/api` → `@nest-lab/throttler-storage-redis` (HT-08). HU-31 usa `node:crypto` para el token y no suma dependencias; `apps/web` y `packages/shared` no suman ninguna.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Ponytail: stdlib antes que dependencias.                                                                                                      |
| D18 | **Pruebas:** TDD de las reglas por fila de HU-50 (acumulado), del token de recuperación y de las carreras; e2e `pagos-aseguradora`, `recuperacion`, `limites-redis` (reiniciar la app conserva el contador) y `cabeceras` (contra `prod-local`); Playwright `aseguradora.spec.ts`, `recuperacion.spec.ts`, `flujo-principal.spec.ts` en tres navegadores y `diseno.spec.ts` extendido.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Evidencia por criterio (sección 13).                                                                                                          |
| D19 | **Commits**: el commit 1 (T17) lleva el código del sprint, antes del despliegue de la fecha por confirmar; el commit 2 (T22, `fix(…): …`), solo si hay incidencias bloqueantes que se corrijan antes de la fecha por confirmar, con su prueba que falla antes y pasa después; el commit 3 (T27, `docs(docs): …`), la evidencia de la aceptación, ZAP, ASVS, manuales, capacitación, acta de entrega, informe del sprint y resumen del proyecto. Un solo PR.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | La evidencia llega después del código (grilling del 24/10).                                                                                   |
| D20 | **Punto de control visual** antes del commit 1 (T15): capturas a 1280 y 360 px de las pantallas nuevas y del correo de recuperación.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Grilling del 24/10.                                                                                                                           |
| D21 | **Horas:** el informe reporta solo las horas de backlog por historia y por sprint (sección 14).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Criterio del proyecto.                                                                                                                        |
| D22 | **Entorno (tabla 8-1 de la arquitectura)**: la aceptación se hace en el VPS-1 que funciona como entorno «Pruebas» hasta la entrega; los datos reales que Oasis importa (D11) se quedan en él cuando pasa a «Producción» con `v1.1.0` (D15).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Un solo VPS que cumple la tabla 8-1.                                                                                                          |

## 3. Estado de partida (a confirmar en T0)

- **Estado esperado del S7, a confirmar en T0:** contenedores endurecidos, respaldos con restic y
  monitoreo preparado en local. El VPS, el despliegue, la nueva `v1.0.0` y la evaluación siguen
  pendientes hasta que la infraestructura esté disponible; no se declaran como entregados.
- **HU-50 y HU-31:** `TokenRecuperacion` en el esquema, sin endpoints. **Importaciones:** de S6, con
  `Importacion` y vista previa en Redis. **Correo:** de S6 (cola `notificaciones`) y Brevo desde S7.
- **HT-08:** Helmet en `main.ts`, cabeceras en `apps/web/Caddyfile` con `frame-ancestors 'self'`; sin
  `Permissions-Policy` ni COOP; throttler en memoria. gitleaks y secretlint desde S4.
- **HT-09:** Playwright solo con `chromium`; `flujo-completo.spec.ts` existente (se reutiliza o se
  convierte en `flujo-principal.spec.ts`).

## 4. Fase 0 — Preparación (sesión principal)

### T0. Pendientes del S7, rama, dependencias, datos de la sesión y línea base

1. **Pendientes:** lee `docs/sprints/sprint-s7.md`; si el despliegue o la evaluación del S7 quedaron
   abiertos, se cierran primero (R1). Anota las acciones del autor que siguen abiertas (HT-15.1,
   aceptación del Product Owner del S6, política de datos y pruebas manuales). Si trae historias
   completas, detente e invoca `grilling`.
2. **Rama** `feat/sprint-s8-aceptacion-entrega` desde `main` con el S7 fusionado. Si `main` tiene
   cambios sin commit del desarrollador, detente y pregunta.
3. **Dependencias** de D17 (versión exacta, anotada en el ledger).
4. **Datos de la sesión (D16):** pregunta al desarrollador la hora de la aceptación de la fecha por confirmar, de la
   capacitación de la fecha por confirmar y de la entrega de la fecha por confirmar.
5. **Línea base:** `pnpm install --frozen-lockfile`, `pnpm -r build`, `pnpm -r typecheck`,
   `pnpm test`; totales en el ledger. Si algo está rojo, detente.

## 5. Fase 1 — Contratos y documentación (en paralelo)

### T1. Pagos de la aseguradora (`contrato-shared`, HU-50; TDD)

- `TIPOS_IMPORTACION` suma `PAGOS_ASEGURADORA`; `filaPagoAseguradoraSchema` (desde
  `crearPagoSchema`, con `identificacionCliente`, `ramo` y `fechaCobro`, y el preprocesado de fechas y
  montos de S6);
  `vistaPreviaImportacionSchema` admite `aseguradoraId`; `validarCargaSchema` y
  `resultadoValidacionCargaSchema` (`{ validados, fallidos: [{ pagoId, motivo }] }`); acción
  `VALIDAR_CARGA`.
- **Pruebas primero:** fila sin referencia → error; `fechaCobro` con número de serie de Excel →
  fecha ISO.

### T2. Recuperación (`contrato-shared`, HU-31; TDD)

- `solicitarRecuperacionSchema { email }`, `restablecerContrasenaSchema { token, nuevaContrasena }`
  (con la política vigente), acción `RESTABLECER`, plantilla `recuperar-contrasena` en
  `PLANTILLAS_CORREO`.
- **Pruebas primero:** token vacío → error; contraseña fuera de la política → error con su `path`.

### T3. Contraste de ADR, ASVS, guion y borradores (`documentacion`)

- ADR-024 (cargas de la aseguradora) ya está redactada y registrada; se contrasta con D2 y D3 (por
  ejemplo, el avance parcial de D3) y se ajusta solo si el plan la precisó.
- Esqueleto de `docs/seguridad/asvs-5.0-l2.md` con los capítulos aplicables (V1 a V17 de ASVS 5.0)
  para que T13 y T18 lo completen.
- `docs/evaluacion/guion-aceptacion.md` (D10) y la plantilla del acta.
- Estructura y contenido de los cuatro manuales de D12 sobre la versión del S7, con marcadores
  `[captura: …]` donde irán las imágenes; las capturas se toman en T23.

**Cierre de la Fase 1 (sesión principal):** `pnpm --filter @oasis/shared build` y `test`; borrar
`apps/web/node_modules/.vite`; resumen para la Fase 2.

## 6. Fase 2 — API y cabeceras (en paralelo)

Dos carriles en un mismo mensaje: `backend-api` (T4–T8) e `infra` (T9).

### T4. Migración (`backend-api`, HU-50)

- `Importacion.aseguradoraId` (relación e índice) y `Pago.importacionId` (relación e índice), con los
  nombres físicos de ADR-032; `@@index([usuarioId, usadoEn])` en `TokenRecuperacion` si hace falta.
- **Verificación:** `migrate dev` sobre la base del S7; `seed` dos veces; `migrate diff` sin deriva.

### T5. Recuperación de contraseña (`backend-api`, HU-31; TDD)

- **Archivos:** módulo `auth`: `SolicitarRecuperacionUseCase`, `RestablecerContrasenaUseCase`, puerto
  `TokensRecuperacionPort` con repositorio Prisma, rutas en `auth.controller.ts`; plantilla
  `recuperar-contrasena` en `notificaciones`; límites en `config/throttle.ts`.
- **Comportamiento:** D4.
- **Pruebas primero:** correo inexistente y existente → mismo cuerpo y estado; token usado → 400
  `TOKEN_INVALIDO`; vencido (reloj a +31 min) → 400; dos solicitudes → solo el último token sirve;
  restablecer cierra todas las sesiones y limpia `debeCambiarContrasena`; el token en claro nunca se
  guarda ni aparece en logs; usuario inactivo → 202 sin job; una contraseña de 11 caracteres → 400.

### T6. Pagos de la aseguradora (`backend-api`, HU-50; TDD)

- **Archivos:** `modules/importaciones/` (fila `fila-pago-aseguradora.ts`, vista previa con
  `aseguradoraId`, confirmación, plantilla), `modules/pagos/` (`importacionId`,
  `ValidarCargaUseCase`), `importaciones.controller.ts` (`POST /importaciones/:id/validar-pagos`).
- **Comportamiento:** D2 y D3.
- **Pruebas primero:** fila de otra aseguradora → error RN-23; dos filas de la misma póliza cuyo
  acumulado supera el saldo → la segunda con error RN-02; referencia ya registrada → error RN-22;
  referencia repetida en el archivo → la segunda con error; validar la carga con un pago que ya no
  cabe → aparece en `fallidos` y los demás se validan; bitácora `IMPORTAR` y `VALIDAR_CARGA`.

### T7. Endurecimiento del API y deuda (`backend-api`, HT-08; TDD)

- D5 (Helmet), D6 (storage de Redis para el throttler global y el guard por usuario) y D7
  (carreras). Además, `enMora` deja de contar las cuotas vencidas de pólizas CANCELADA.
- **Pruebas primero:** el contador del login sobrevive a cerrar y abrir la app (misma instancia de
  Redis); la carrera de dos desactivaciones deja al menos un ADMIN activo (`Promise.all`); un login
  que coincide con la desactivación no deja sesión viva; una póliza CANCELADA con cuotas vencidas
  no está en mora.

### T8. Cobertura y cierre del carril (`backend-api`)

- `@Roles`, `@Auditar` y exenciones de las rutas nuevas (`POST /auth/recuperar`,
  `POST /auth/restablecer`, `POST /importaciones/:id/validar-pagos`); `rutas-declaradas`.
- **Cierre:** `pnpm --filter @oasis/api lint`, `typecheck`, `test` y `pnpm deps:check`.

### T9. Cabeceras y ZAP (`infra`, HT-08)

- **Archivos:** `apps/web/Caddyfile` (D5), `infra/zap/reglas.tsv` (sin ignorar nada salvo falsos
  positivos justificados con su motivo) e `infra/scripts/zap-baseline.sh` (contenedor efímero;
  informes HTML y Markdown en un directorio temporal).
- **Verificación:** en `prod-local`, `curl -I` muestra todas las cabeceras; ZAP contra `prod-local`
  sin alertas altas ni medias. Contra el servidor se ejecuta en T18.

**Cierre de la Fase 2 (sesión principal):** `pnpm -r build`, `lint`, `format:check`, `typecheck`,
`deps:check`, `deps:check:negativo`, `pnpm test`; `bash infra/scripts/prod-local.sh`; resumen de la
API para `frontend-spa`.

## 7. Fase 3 — SPA (`frontend-spa`)

Una línea de trabajo, en orden: T10 → T11.

### T10. Recuperación de contraseña (`frontend-spa`, HU-31; TDD)

- **Archivos:** `features/auth/pages/RecuperarContrasenaPage.tsx` y `RestablecerPage.tsx` (+tests,
  nuevos), `LoginPage.tsx` (enlace «¿Olvidó su contraseña?»), `router.tsx` (rutas públicas).
- **Comportamiento:** mensaje neutro tras solicitar («Si el correo está registrado, recibirá un
  enlace»); `RestablecerPage` lee el token del fragmento y lo borra de la URL con
  `history.replaceState` antes de cualquier petición; tras restablecer, vuelve al login con aviso.
- **Pruebas primero:** la URL queda sin token; el mensaje es igual con correo existente o no; error
  de política por campo.

### T11. Carga de la aseguradora (`frontend-spa`, HU-50; TDD)

- **Archivos:** `features/pagos/pages/CargaAseguradoraPage.tsx` (+test, nuevo), reutiliza los
  componentes del asistente de `ImportarPage` (S6), `PagosPage.tsx` (botón secundario «Cargar
  notificación»), `router.tsx`.
- **Asistente:** aseguradora → plantilla → archivo → vista previa (errores RN-23, RN-02 y RN-22 por
  fila) → confirmar → resumen con «Validar los N pagos» (una confirmación) y el resultado de
  `validados` y `fallidos` con su motivo y enlace a cada pago.
- **Pruebas primero:** la vista previa muestra los errores por fila; validar la carga pide
  confirmación una vez; los fallidos aparecen con su motivo.

**Cierre de la Fase 3 (sesión principal):** `pnpm --filter @oasis/web lint`, `typecheck`, `test` y
`build`; `pnpm format:check`.

## 8. Fase 4 — Evidencia, revisión y commit 1

### T12. e2e y Playwright (`verificador`)

- **API:** `pagos-aseguradora.e2e-spec.ts` (HU-50 completa, incluida la validación de la carga con un
  fallido y la bitácora), `recuperacion.e2e-spec.ts` (con Mailpit: solicitud, restablecer, token
  usado, vencido, sesiones cerradas), `limites-redis.e2e-spec.ts` y `cabeceras` (contra
  `prod-local`, o verificado con `curl` en `prod-local.sh`); `acceso-por-rol.e2e-spec.ts` con la
  matriz nueva.
- **Playwright:** proyectos `firefox` y `webkit` en `apps/web/playwright.config.ts` y
  `flujo-principal.spec.ts` en los tres con `BASE_URL` configurable (local por defecto);
  `aseguradora.spec.ts` (carga con un error por fila, confirmación y validar todos),
  `recuperacion.spec.ts` (solicitud → correo en Mailpit → restablecer → login con la nueva) y
  `diseno.spec.ts` con las pantallas nuevas. Lo que falle solo en un navegador se corrige o se anota
  con su motivo (nunca `skip` sin nota).
- **CI:** el job de Playwright con los tres navegadores lo agrega `infra` en `ci.yml` (la sesión
  principal lo coordina).

### T13. Revisión (`revisor` y dueños)

- Con `security-review` sobre el diff: token de recuperación solo hasheado y fuera de logs,
  indistinguibilidad de la respuesta, límites en Redis, cabeceras, reglas por fila de la carga
  (RN-01, RN-02, RN-22 y RN-23), permisos de las rutas nuevas. Completa en `asvs-5.0-l2.md` los
  requisitos que el diff cubre.
- Una ronda de confirmación como máximo; después se repiten los cierres de las Fases 2, 3 y 4.

### T14. Definición de Terminado (sesión principal)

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
pnpm --filter @oasis/web test:e2e        # chromium, firefox y webkit
bash infra/scripts/prod-local.sh
```

### T15. Capturas y punto de control (sesión principal)

1. Script de Playwright temporal en `.superpowers/sdd/sprint-s8-plan/` (no se versiona), a 1280 y
   360 px: recuperar y restablecer contraseña, los pasos de la carga de la aseguradora (con errores y
   con el resultado de validar todos) y el correo de recuperación en Mailpit. En `capturas/`.
2. **Punto de control (D20):** presenta las capturas (rutas absolutas) y el resultado de T14. Espera
   «aprobado» o ajustes.

### T16. Documentación técnica (`documentacion`)

- **`CLAUDE.md`:** cargas de la aseguradora, validar todos, recuperación de contraseña, cabeceras,
  throttler en Redis y los tres navegadores de Playwright.
- **`docs/despliegue.md`:** ZAP y el procedimiento de la prueba con datos de PRUEBA (D9), paso a
  producción (D15) y cómo reactivar el monitoreo.
- **ADR:** ajustes que T3 o la ejecución hayan dejado pendientes.
- **`docs/sprints/README.md`:** estado del S8.

### T17. Informe parcial y commit 1 (sesión principal, a más tardar la fecha por confirmar)

`docs/sprints/sprint-s8.md` con la estructura de `sprint-s6.md` y los apartados **Aceptación**,
**Seguridad**, **Entrega** y **Resumen del proyecto** marcados «pendiente». Revisa con `git status`
que no entren `.env*` reales, `.superpowers/`, `.agents/`, `.claude/` ni `*.docx`. Solo con el
«aprobado» de T15:

```bash
git add -A
git commit -F - <<'EOF'
feat(repo): completar el sprint S8 con pagos notificados, recuperación de contraseña y endurecimiento

- HU-50: carga de pagos notificados por la aseguradora con RN-22 y RN-23, y validación por carga.
- HU-31: recuperación de contraseña con enlace de un solo uso.
- HT-08: cabeceras finales, límites en Redis, carreras cerradas y guía de ZAP y ASVS 5.0 nivel 2.
- HT-09: flujo principal en Chromium, Firefox y WebKit; guion de aceptación.
- HT-11: borradores de los manuales.

Refs: HU-50, HU-31, HT-08, HT-09, HT-11
EOF
```

Pide al desarrollador el push y la etiqueta `v1.1.0`.

## 9. Fase 5 — Servidor y aceptación

### T18. Despliegue, prueba con datos de PRUEBA, ZAP y alerta (sesión principal + desarrollador, fecha por confirmar)

1. El desarrollador aprueba el despliegue de `v1.1.0`; la sesión principal sigue `deploy.yml` y la
   prueba de humo. `curl -I https://<dominio>` muestra las cabeceras de D5.
2. **Flujo principal contra el servidor (D9):** el ADMIN crea el cliente y la póliza «PRUEBA — no
   usar»; `BASE_URL=https://<dominio> pnpm --filter @oasis/web exec playwright test
flujo-principal --project=chromium`; se anula el recibo y se desactiva el cliente. Evidencia: el
   informe de Playwright y el txHash.
3. **ZAP contra el servidor:** `bash infra/scripts/zap-baseline.sh https://<dominio>`; las alertas
   altas o medias se corrigen antes de la sesión (si hace falta, un `v1.1.1` con su prueba; entra al
   commit 2).
4. **Alerta de prueba (HT-07):** se baja temporalmente un umbral de la regla de logins fallidos, se
   provocan logins fallidos y se comprueba que el correo llega a los destinatarios de D14 del S7; se
   restablece el umbral. Cierra los criterios 4 y 5 de HT-07.

### T19. Importación de los datos reales (personal de Oasis + desarrollador, fecha por confirmar)

- El ADMIN de Oasis, guiado por el desarrollador (D11), descarga las plantillas, carga sus archivos de
  clientes y pólizas, revisa la vista previa y confirma.
- La sesión principal solo registra en el ledger los **conteos** del resumen (importadas y con
  error); los errores por fila los corrige Oasis en su archivo.

### T20. Sesión de aceptación (desarrollador + personal de Oasis, fecha por confirmar, 2 h, H5 y H7)

- Se sigue el guion (D10); el autor anota en vivo el resultado de cada paso y las incidencias con su
  severidad. La sesión principal no participa con datos reales; recibe las notas del autor.

**H5:** monitoreo y seguridad verificados en el servidor (T18). **H7:** aceptación con acta.

## 10. Fase 6 — Acta, correcciones, entrega y cierre

### T21. Acta, incidencias, ZAP y ASVS (`documentacion`, 21/12)

- `docs/evaluacion/acta-aceptacion-2026-12-18.md` (asistentes, resultados por paso, firmas
  pendientes) e `incidencias-aceptacion.md` (severidad bloqueante, mayor o menor; historia afectada;
  destino S8 o sin asignación documental), a partir de las notas del autor.
- `docs/seguridad/zap-<fecha>.md` con el resultado de T18 y `asvs-5.0-l2.md` completo.
- El informe completa los apartados **Aceptación** (resumen del acta, conteos de la importación,
  incidencias y su destino) y **Seguridad** (ZAP y ASVS).

### T22. Correcciones de la aceptación y commit 2 (dueños + `verificador`, 21–fecha por confirmar)

- Solo bloqueantes, cada una con su prueba que falla antes y pasa después; el dueño de cada carpeta
  corrige y el `verificador` confirma; despliegue `v1.1.x` y ZAP de nuevo. Como no hay holgura en el
  sprint, cualquier corrección adicional exige reestimar o decidir alcance con el Product Owner.
  `incidencias-aceptacion.md` actualiza el estado real de cada una.
- Si hubo correcciones:

```bash
git add -A
git commit -m "fix(repo): corregir las incidencias bloqueantes de la aceptación del sprint S8"
```

### T23. Manuales finales (`documentacion`, HT-11, fecha por confirmar)

- Capturas de `prod-local` con la `v1.1.0` y el seed (D12) en los marcadores de T3, revisión con
  `humanizador-es` y PDF para Oasis.

### T24. Capacitación (desarrollador + personal de Oasis, HT-11, fecha por confirmar)

- Según D13; la sesión principal prepara la agenda y la plantilla del registro, y redacta el registro
  desde las notas del desarrollador.

### T25. Acta de entrega (`documentacion` + desarrollador, HT-11, fecha por confirmar)

- Según D14; el desarrollador recoge la firma de la gerencia de Oasis.

### T26. Paso a producción (sesión principal + desarrollador, fecha por confirmar)

- Correcciones bloqueantes de la capacitación, si las hay, en un `fix` con su prueba (D19).
- El desarrollador crea la etiqueta definitiva (`v1.1.0` o `v1.1.x`) y aprueba el despliegue; prueba de
  humo; `compose.monitoring` se detiene (D15); respaldo del día verificado (`restic snapshots`).

### T27. Informe del sprint y del proyecto, commit 3 (sesión principal, fecha por confirmar)

- `docs/sprints/sprint-s8.md` completa **Aceptación**, **Seguridad**, **Entrega** (capacitación, acta,
  versión) y **Resumen del proyecto**: historias terminadas por sprint, horas de backlog por sprint y
  totales (68 elementos y 405 h planificados), deuda abierta con su destino, lista de ADR y los PNG y `.docx`
  pendientes desde S1 resueltos o declarados fuera del repositorio. Incluye el cierre de HT-07
  (T18).

```bash
git add docs/
git commit -m "docs(docs): registrar la aceptación, la entrega y el cierre del proyecto"
```

Sin push. Mensaje final: resumen de la verificación, acciones del autor, título y cuerpo del PR.

## 11. Acciones del autor e hitos

- Push y etiqueta `v1.1.0` la fecha por confirmar; push de los commits 2 y 3.
- Guiar al personal de Oasis en la importación (D11), conducir la sesión de la fecha por confirmar, la capacitación
  de la fecha por confirmar y la entrega de la fecha por confirmar; recoger las firmas del acta de aceptación y del acta de entrega.
- Entregar el documento al director la fecha por confirmar y trasladar el informe de desempeño del S7 al
  Capítulo IV de la tesis.
- Agregar al backlog las incidencias no corregidas (que los agentes no editan) y cerrar el estado
  final de cada historia; agregar a la tabla 11-1 cualquier ADR nuevo.
- Las acciones abiertas del S4 y del S6 (HT-15.1, aceptación del Product Owner del S6, política de
  datos y pruebas manuales), si siguen abiertas.
- Aprobar el punto de control, el PR y la aceptación del Product Owner.

| Hito | Fecha               | Condición                                                              |
| ---- | ------------------- | ---------------------------------------------------------------------- |
| H5   | fecha por confirmar | Monitoreo (alerta de prueba) y endurecimiento de seguridad verificados |
| H7   | fecha por confirmar | Sesión de aceptación con acta                                          |
| H8   | fecha por confirmar | Entrega a Oasis y documento al director; cierre del proyecto           |

## 12. Riesgos

| #   | Riesgo                                        | Respuesta                                                                                                                                                               |
| --- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | El servidor o la evaluación del S7 no cerró   | Se cierran primero (T0); las fechas de aceptación y entrega se reprograman si hace falta y se registra el desvío. No se afirma una evaluación pendiente como realizada. |
| R2  | Oasis no puede la fecha por confirmar         | Fecha alternativa 21/12; la capacitación y la entrega se comprimen el 22 y la fecha por confirmar. Si tampoco, se declara en el informe.                                |
| R3  | WebKit falla en WSL                           | Se ejecuta en la CI (Ubuntu) y se documenta; local con Chromium y Firefox.                                                                                              |
| R4  | `style-src 'self'` rompe estilos en línea     | Se mide; excepción `'unsafe-inline'` solo para estilos, documentada en el ASVS.                                                                                         |
| R5  | Muchas incidencias en la aceptación           | Se corrigen las bloqueantes con su prueba; cualquier trabajo adicional requiere reestimar o decidir alcance con el Product Owner porque no hay holgura en el sprint.    |
| R6  | El commit 1 no llega a la fecha por confirmar | Se prioriza HU-50 y HT-08; HU-31 sale en un `v1.1.1` el 21/12 con las correcciones.                                                                                     |
| R7  | ZAP encuentra alertas altas o medias          | Se corrigen antes de la sesión con un `v1.1.1` (T18); si no caben, se documenta la excepción con su riesgo en el ASVS.                                                  |

## 13. Trazabilidad criterio → evidencia

| Criterio                                                        | Evidencia esperada                                                                 |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| HU-50.1–HU-50.6                                                 | `pagos-aseguradora.e2e-spec.ts`; `aseguradora.spec.ts`; specs de filas             |
| HU-31.1–HU-31.4                                                 | `recuperacion.e2e-spec.ts`; `recuperacion.spec.ts`                                 |
| HT-07.4 eventos de seguridad (código del S7)                    | `eventos-seguridad.e2e-spec.ts`; muestra de logs en el informe                     |
| HT-07.5 alertas por correo                                      | reglas provisionadas; correo de prueba recibido (T18)                              |
| HT-08.1 cabeceras                                               | `cabeceras` (prod-local); `curl -I` del servidor                                   |
| HT-08.2 límites verificados                                     | `limites-redis.e2e-spec.ts`                                                        |
| HT-08.3 sin secretos versionados                                | gitleaks en la CI                                                                  |
| HT-08.4 usuario y fecha en validaciones, rechazos y anulaciones | e2e de S4 y S6; ASVS                                                               |
| HT-08.5 CSP, Permissions-Policy, COOP                           | `Caddyfile`; `cabeceras`                                                           |
| HT-08.6 ZAP sin altas ni medias                                 | `docs/seguridad/zap-<fecha>.md` (commit 3)                                         |
| HT-08.7 throttler en Redis                                      | `limites-redis.e2e-spec.ts`                                                        |
| HT-08.8 ASVS 5.0 L2                                             | `docs/seguridad/asvs-5.0-l2.md` (commit 3)                                         |
| HT-09.1 tres navegadores                                        | `playwright.config.ts`; job de la CI; ejecución contra el servidor (T18)           |
| HT-09.2 datos reales                                            | conteos de la importación (T19), sin datos personales                              |
| HT-09.3 acta                                                    | `docs/evaluacion/acta-aceptacion-2026-12-18.md` (commit 3)                         |
| HT-09.4 incidencias                                             | `docs/evaluacion/incidencias-aceptacion.md`; correcciones con su prueba (commit 2) |
| HU-52.1–HU-52.4                                                 | specs de política de contraseñas, TOTP, recuperación y avisos                      |
| HU-62.1–HU-62.3                                                 | specs de último ingreso y listas de usuarios y clientes                            |
| HU-68.1–HU-68.4                                                 | specs de renovación, numeración y enlace recíproco                                 |
| HT-11.1 manual por rol                                          | `docs/manuales/manual-{administrador,operador,cliente}.md`                         |
| HT-11.2 manual técnico                                          | `docs/manuales/manual-tecnico.md`                                                  |
| HT-11.3 capacitación                                            | `docs/evaluacion/capacitacion-2026-12-22.md`                                       |
| HT-11.4 acta de entrega                                         | `docs/evaluacion/acta-entrega.md`                                                  |

## 14. Horas de backlog

| Historia  |  Horas |
| --------- | -----: |
| HU-50     |      8 |
| HU-31     |      4 |
| HT-09     |     12 |
| HT-08     |      9 |
| HT-11     |     10 |
| HU-52     |      5 |
| HU-62     |      2 |
| HU-68     |      6 |
| **Total** | **56** |

## 15. Prompt de arranque

**Pendiente de actualización operativa.** Debe incorporar las ocho historias y las fechas efectivas
antes de ejecutarse; los totales y la asignación documental ya están en la sección 14 y en el backlog
v2.0.
