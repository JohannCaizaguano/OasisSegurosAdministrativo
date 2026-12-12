# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Las reglas del proyecto (fuente de verdad, stack, comandos, skills, convenciones, alcance y DoD)
están en `AGENTS.md`, importado arriba. Este archivo agrega el mapa técnico que solo se obtiene
leyendo varios archivos.

## Procesos y flujo principal

- **Un código, dos procesos** en `apps/api`: `src/main.ts` levanta el HTTP (`AppModule`) y
  `src/worker.ts` el worker (`WorkerModule`, sin HTTP salvo el exportador de `/metrics` en
  `WORKER_METRICS_PORT`). `pnpm dev` arranca ambos con `concurrently`. Solo el worker importa
  `CuentaOperadoraModule` (wallet de firma) y valida `OPERATOR_PRIVATE_KEY` con
  `validateWorkerEnv`; el esquema del API no la conoce y el API solo lee el contrato.
- **Ciclo del recibo (outbox, ADR-005):**
  1. `PATCH /api/v1/pagos/:id/validar` (exige `confirmado: true`) → `ValidarPagoUseCase`.
  2. `PrismaPagosRepository.validarYCrearRecibo` marca el pago VALIDADO y crea el recibo
     PENDIENTE_ANCLAJE en una sola `$transaction`.
  3. Tras el commit se encola el job `anclar-recibo` en la cola `anclaje-recibos` con
     `jobId = reciboId`.
  4. `AnclajeProcessor` (concurrencia 1; 5 intentos con backoff exponencial definidos en
     `QueueModule`) ejecuta `AnclarReciboUseCase`, idempotente: se sincroniza con la cadena antes
     de enviar `registrar` y pasa ENVIADO → ANCLADO. En el último intento fallido marca FALLIDO.
  5. `BarridoPendientesTask` reencola cada 30 s los PENDIENTE_ANCLAJE con más de 60 s.
     `reinicio-worker.e2e-spec.ts` demuestra que un worker cerrado a mitad del anclaje y uno
     nuevo dejan cada recibo con un solo evento `ReciboRegistrado`.
  6. `POST /api/v1/recibos/:id/anular` marca ANULADO y, si estaba anclado, encola `anular-recibo`;
     el worker llama a `anular()` en el contrato.
- **Tareas del worker (S4 y S7):** `VencimientoCuotasTask` (`@Cron('5 0 * * *')` en
  `America/Guayaquil`) ejecuta `MarcarCuotasVencidasUseCase`, que marca VENCIDA toda cuota
  PENDIENTE o PARCIAL vencida antes de hoy en un `updateMany` idempotente. `VencimientoPolizasTask`
  (`@Cron('5 0 * * *')` en `America/Guayaquil`, HU-66) ejecuta `MarcarPolizasVencidasUseCase`, que
  con `updateManyAndReturn` marca VENCIDA toda póliza VIGENTE con `fechaFin < hoy` e inserta una
  fila `CAMBIAR_ESTADO` sobre `Poliza` en `BitacoraAuditoria` con `usuarioId = null` y
  `detalle.origen = 'SISTEMA'`. `SaldoOperadoraTask`
  lee el saldo al arrancar y cada 5 min, escribe `operadora:saldo` en Redis (TTL 15 min), publica
  `oasis_operadora_saldo_pol` y, bajo `UMBRAL_SALDO_OPERADORA_POL` (solo en el entorno del worker,
  `umbralSaldoOperadoraDelEntorno`), un `warn` `saldo-operadora-bajo`. El API solo lee la llave en
  `GET /operadora/saldo` (ADMIN); sin llave responde `{ disponible: false }`. El worker registra
  estas tareas con proveedores propios, sin importar los controladores de `PolizasModule`.
- **Hash y privacidad (ADR-004):** `domain/payload-recibo.ts` arma el JSON canónico (RFC 8785);
  `hashRecibo = keccak256(sal ‖ payload)` con una sal de 32 bytes que solo vive en PostgreSQL, e
  `idOnchain = keccak256(uuid)`. La verificación (`GET /api/v1/recibos/:codigo/verificacion`)
  recalcula el hash desde la base y lo compara con `verificar()`; los cinco resultados, el acceso
  del CLIENTE y su límite están en «Verificación, recibos y cartera (S5)».

## API: tubería de cada petición

- Guards globales en este orden: `ThrottlerGuard` → `JwtAuthGuard` (JWT válido y sesión viva en
  Redis; `@Public()` lo omite) → `RolesGuard` (niega si el handler o la clase no declaran
  `@Roles(...)`). El usuario llega con `@UsuarioActual()` (`common/auth/decorators.ts`), con su
  `sid`.
- La auditoría de mutaciones se instrumenta con `@Auditar(accion, entidad)` (`common/auditoria/`);
  `AuditoriaInterceptor`, global y declarado en `AuditoriaModule`, inserta en `BitacoraAuditoria`
  tras la respuesta exitosa. La tabla es de solo inserción (trigger `bitacora_solo_insercion`);
  `usuarioId` es opcional (`null` en eventos automáticos del sistema, que la SPA muestra como
  «Sistema»).
- Eventos de seguridad (HT-07): `EventosSeguridadService` (`common/seguridad/`, global en
  `SeguridadModule`) escribe logs estructurados
  `{ evento: 'seguridad', tipo, requestId, ruta, metodo, usuarioId?, ipRed }` sin datos personales
  ni secretos (`ipRed` truncada a `/24` IPv4 o `/48` IPv6; `PINO_REDACT_PATHS` incluye
  `req.body.token`) e incrementa `oasis_eventos_seguridad_total{tipo}` (`LOGIN_FALLIDO`,
  `NO_AUTENTICADO` en 401 salvo `/auth/login`, `PROHIBIDO` en 403, `LIMITE` en 429,
  `CAMBIO_CONTRASENA` y `CAMBIO_ROL`).
- El middleware `sinCache` (`common/middleware/`, aplicado en `AppModule.configure`) pone
  `Cache-Control: no-store` en toda respuesta, incluidos los rechazos de los guards.
- Las entradas se validan con `ZodBody`/`ZodParam`/`ZodQuery` y los esquemas de `@oasis/shared`.
- Los errores de dominio (`shared-kernel/domain-error.ts`) se traducen a HTTP en
  `AllExceptionsFilter` con un formato único
  (`statusCode, code, message, details, requestId, timestamp, path`).
- `trust proxy = 1` (Caddy): `req.ip` y `req.secure` son los reales. Prefijo global `api/v1`,
  salvo `/metrics`.
- Los casos de uso son clases planas sin decoradores; cada `*.module.ts` los instancia con
  `useFactory` + `inject` por token `Symbol`. Un módulo reutiliza otro importándolo (por ejemplo,
  `PagosModule` importa `RecibosModule` para usar `EmitirReciboUseCase` y `COLA_ANCLAJE`).

## Clientes y pólizas (S3 y S7)

- `GET /ramos` (ADMIN y OPERADOR) sirve el `Select` de ramo del formulario de póliza y devuelve
  los ramos activos `{ id, codigo, nombre }` ordenados por nombre, sin paginación. La migración
  `20261026000000_cobertura_ramos_s5` (D18) deja activos VIDA, ASISTENCIA_MEDICA, VEHICULOS,
  EQUIPOS_ELECTRONICOS, AEREO_DRONES y EQUIPOS_MAQUINARIA, y desactiva SALUD, INCENDIO y FIANZAS;
  las pólizas con esos ramos se conservan (RN-09) y el seed usa los mismos códigos. El catálogo hoy es de solo lectura.
- Numeración automática (HU-65, ADR-035): `POST /polizas` asigna `POL-AAAA-NNNNN` sin huecos por
  carreras mediante un upsert atómico sobre `secuencia_poliza (anio, ultimo_numero)` dentro de la
  `$transaction` de alta (año de `America/Guayaquil`). `crearPolizaSchema` y
  `actualizarPolizaSchema` rechazan `numero` (`strict`), el formulario no permite editarlo y las
  pólizas históricas conservan el suyo.
- Pólizas por vencer (HU-67): `GET /polizas` acepta `venceEnDias` (`30 | 60`) y
  `venceDesde`/`venceHasta` (fuerzan `estado = VIGENTE` y orden por `fechaFin` ascendente respecto a
  hoy en Guayaquil) y calcula `diasParaVencer` (`null` si no está vigente). `GET /indicadores`
  incluye `polizasPorVencer30Dias`, enlazado desde `PanelPersonal` a `/polizas?venceEnDias=30`.
- Ciclo de vida de la póliza (ADR-018): nace VIGENTE; `POST /polizas/:id/estado` solo acepta
  VIGENTE → VENCIDA o CANCELADA (ambos terminales) y queda en la bitácora como `CAMBIAR_ESTADO`;
  `PATCH /polizas/:id` solo edita pólizas VIGENTE y no admite `clienteId`, `numero` ni `estado`; la
  prima no cambia si hay pagos VALIDADOS; `DELETE` no existe (RN-09). Renovar es crear una póliza
  nueva.
- RN-01 vive en `CrearPagoUseCase` y `ValidarPagoUseCase` (`exigirPolizaVigente`): póliza
  inexistente → 404 y no VIGENTE o con `fechaFin < fechaEnGuayaquil(ahora)` (HU-66) → 422
  `POLIZA_NO_VIGENTE`, aunque el cron diario aún no haya corrido.

## Pagos, plan de cuotas y aplicación de pagos (S4, S5 y S7)

- RN-01 (`estado === 'VIGENTE'` y `fechaFin >= hoy` en Guayaquil, HU-66) y RN-02 se exigen al
  registrar y otra vez al validar (`exigirPolizaVigente` y `exigirMontoDentroDelSaldo` en
  `pagos.use-cases.ts`). El saldo es `primaTotal − Σ pagos VALIDADOS` (`saldoPoliza`, con
  `aggregate`); el error lleva `details: { campo: 'monto', motivo: 'MONTO_SUPERA_SALDO', saldo }`.
  `Pago` tiene el índice compuesto `idx_pago_poliza_estado` sobre `(poliza_id, estado)` (HT-17).
- **Validación en lote (HU-71):** `POST /pagos/validar-lote` (ADMIN y OPERADOR) recibe
  `{ pagoIds, confirmado: true }` (1–50 UUID deduplicados conservando el orden), ejecuta
  `ValidarPagoUseCase` en una `$transaction` independiente por cada pago, audita cada validación
  individual (`VALIDAR`/`Pago` con `detalle.lote: true`) y captura los `DomainError` en `fallidos`
  sin detener el resto; responde `{ validados, fallidos }`.
- **Aplicación a cuotas (D12 de S5):** `PrismaPagosRepository.validarYCrearRecibo` aplica el pago
  dentro de su `$transaction`: `SELECT … FROM "Cuota" WHERE "polizaId" = $1 FOR UPDATE`, la
  comprobación definitiva de RN-02 con las cuotas bloqueadas, una `AplicacionPago` por cuota tocada
  y `valorPagado`/`estado` actualizados. Dos validaciones simultáneas se serializan y la segunda
  relee lo aplicado por la primera; una cuota VENCIDA cubierta en parte sigue VENCIDA.
- **Invariante (D13 de S5):** por póliza, Σ `Cuota.valorPagado` = Σ pagos VALIDADOS. `GET /pagos/:id`
  devuelve las `aplicaciones` del pago y `GET /polizas/:id/cuotas` las de cada cuota; los pagos
  validados en S4 se aplican una vez con `prisma/backfill-aplicaciones.ts` (ver
  `docs/despliegue.md` §6.1).
- La referencia es obligatoria y única por póliza (`@@unique([polizaId, referencia])`): el `P2002`
  sale como 409 `REFERENCIA_DUPLICADA`. El rechazo guarda `rechazadoPorId`/`rechazadoEn`, nunca
  los campos de la validación. `Pago.puedeEditarse()` existe aunque no haya edición (D9).
- Los códigos de negocio viajan en `details.motivo` (el `code` es `REGLA_NEGOCIO`, `CONFLICTO`…);
  la SPA los pinta bajo el campo de `details.campo`.
- Plan de cuotas (ADR-020): toda póliza nace con una cuota por la prima (`create` anidado).
  `PUT /polizas/:id/cuotas` reemplaza el plan en una `$transaction` que vuelve a exigir VIGENTE y
  cero pagos VALIDADOS (único borrado del sistema); el dominio `PlanCuotas` valida la suma
  (RN-15, `PLAN_NO_CUADRA`) y la vigencia (`PLAN_FUERA_DE_VIGENCIA`). Editar la prima o la vigencia
  ajusta el plan en la misma transacción (D13 de S4): una cuota sigue a la prima y al inicio; N
  cuotas se recalculan con `proponerPlanCuotas` y conservan sus fechas.
- **Carrera del plan (Q16):** `PUT /polizas/:id/cuotas` y el `PATCH` que cambia prima o vigencia
  bloquean las cuotas y recuentan los pagos VALIDADOS dentro de la transacción (`reemplazarCuotas`
  y `actualizar`); si el recuento cambió responden 409 `POLIZA_MODIFICADA` (`CONFLICTO`) y nunca el
  500 de la FK de `AplicacionPago`. El 422 `PLAN_CON_PAGOS_VALIDADOS` sale de
  `DefinirPlanCuotasUseCase` cuando los pagos ya estaban al leer la póliza.
- `proponerPlanCuotas`, `sumarMontos` y `fechaEnGuayaquil` viven en `@oasis/shared/dominio`: toda
  aritmética de dinero va en centavos enteros y "hoy" es la fecha de Guayaquil.
- Mora (RN-16): `enMora` sale del `_count` de cuotas VENCIDAS en la misma consulta de la póliza.

## Verificación, recibos y cartera (S5)

- **Códigos (D2):** `ESTADOS_VERIFICACION` de `@oasis/shared` lista `AUTENTICO`, `NO_COINCIDE`,
  `EN_PROCESO`, `ANULADO` y `NO_ENCONTRADO`. `VerificarReciboUseCase` decide así:
  recibo inexistente o ajeno → `NO_ENCONTRADO`; anulado en la base o en el contrato → `ANULADO`; sin
  registrar en la cadena (PENDIENTE_ANCLAJE, ENVIADO o FALLIDO) → `EN_PROCESO`; hash distinto →
  `NO_COINCIDE`; si no, `AUTENTICO`. Un RPC caído es 502, nunca un resultado falso.
- **CLIENTE y RN-07 (D3):** `GET /recibos/:codigo/verificacion` admite ADMIN, OPERADOR y CLIENTE y
  vive en `VerificacionController`. Con el CLIENTE, el caso de uso recibe su `clienteId`: un recibo
  ajeno responde exactamente como un código inexistente (mismo cuerpo, 200 y sin consultar la
  cadena) y su respuesta omite `hashOnchain` y `contractAddress`.
- **Límite por usuario (D4):** `LimitePorUsuarioGuard` en el handler, después de la autenticación,
  permite 30 consultas por minuto por `usuario.id` con el `ThrottlerStorage` en memoria; al pasarse
  responde 429 `DEMASIADAS_CONSULTAS` con `Retry-After`. `ponytail:` una sola instancia del API; el
  storage de Redis llega con HT-08 (S8).
- **ANULADO sin cadena (Q17):** un recibo anulado en la base responde `ANULADO` sin llamar al
  registro de recibos; `hashOnchain` queda `null` y al CLIENTE se le omite.
- **Recibo imprimible (D7, D8):** `GET /recibos/:id/imprimible` (ADMIN y OPERADOR) y
  `GET /mis-recibos/:id/imprimible` (CLIENTE; ajeno → 404) devuelven el recibo según
  `reciboImprimibleSchema`, sin sal, payload ni hashes y con la identificación enmascarada
  (`******4065`). La SPA comparte `ReciboImprimiblePage` entre `/recibos/:id/imprimir` y
  `/portal/recibos/:id`; el QR codifica
  `${window.location.origin}/recibos/verificar/<codigo>`, el botón llama a `window.print()` y
  `@media print` oculta navegación y botones (A4 vertical, márgenes de 15 mm).
- **Cartera (D16, Q18):** `GET /cuotas` (ADMIN y OPERADOR) pagina con
  `vista=POR_VENCER|VENCIDAS|TODAS` (por defecto `TODAS`), `clienteId`, `aseguradoraId` y
  `desde`/`hasta` sobre `fechaVencimiento`. Solo devuelve cuotas no PAGADAS de pólizas VIGENTES;
  POR_VENCER es `hoy ≤ vencimiento ≤ hoy + 7` y VENCIDAS `vencimiento < hoy`, con «hoy» de
  Guayaquil y sin depender del cron. Cada fila trae `pendiente` y `diasAtraso` (0 si aún no vence)
  y va ordenada por vencimiento y número. La página `/cartera` es del personal.

## Cuentas de cliente, política y búsqueda (S6 y S7)

- **Contraseña temporal (HU-05, D1):** `POST /clientes/:id/cuenta`, solo ADMIN y auditada como
  `CREAR` sobre `Usuario`, crea la cuenta CLIENTE y devuelve
  `{ usuario, contrasenaTemporal, correoEnviado }`;
  la contraseña se muestra una sola vez y el correo `cuenta-creada` se encola después (si falla,
  la cuenta queda creada y `correoEnviado` es `false`). 404 si el cliente no existe, 422
  `CLIENTE_INACTIVO`, 409 `CUENTA_EXISTENTE` o `EMAIL_DUPLICADO`. Desactivar el cliente desactiva
  su cuenta y cierra sus sesiones con `cerrarTodas`; reactivarlo la reactiva sin crear otra.
- **Gestión de cuentas de clientes (HU-60):** rutas solo ADMIN en `UsuariosController` (`GET /usuarios`
  sigue exclusivo del personal; un ID que no sea `CLIENTE` responde 404): `GET /usuarios/clientes`
  (paginado con `q` y `activo`), `POST /usuarios/clientes/:id/restablecer-contrasena`
  (`@Auditar('RESTABLECER', 'Usuario')`, devuelve `{ contrasenaTemporal, correoEnviado }` una vez,
  ejecuta `cerrarTodas` y encola `contrasena-restablecida`), `POST /usuarios/clientes/:id/desactivar`
  (`@Auditar('DESACTIVAR', 'Usuario')`, cierra sesiones sin modificar `cliente.activo`) y
  `POST /usuarios/clientes/:id/reactivar` (`@Auditar('REACTIVAR', 'Usuario')`, 422 `CLIENTE_INACTIVO`
  si el cliente está inactivo). En la SPA: `CuentasClientesTab` en `/admin?pestana=usuarios` y
  acciones rápidas en `/clientes/:id`.
- **Guards de la cuenta (D2 y D4):** en `AppModule`, después de `RolesGuard` y en este orden,
  `CambioPendienteGuard` (con la temporal pendiente responde 403 `CAMBIO_CONTRASENA_REQUERIDO`) y
  `PoliticaPendienteGuard` (con la política vigente sin aceptar, 403 `POLITICA_PENDIENTE`). Los
  claims `dc` y `pp` del JWT los activan. Exentas: las `@Public()` (login, refresh, logout, health
  y metrics) y las marcadas con `@PermitirConCambioPendiente()` o
  `@PermitirConPoliticaPendiente()`: `GET /auth/me` y `POST /auth/cambiar-contrasena` llevan las
  dos, `POST /politica/aceptar` solo la de política. Aceptar la política escribe
  `AceptacionPolitica` (`@Auditar('ACEPTAR', 'Politica')`) y entrega tokens nuevos.
- **Búsqueda normalizada (D8):** `Cliente.busqueda` guarda en minúsculas y sin diacríticos los
  nombres, apellidos, razón social, identificación y correo (`textoDeBusqueda`, con
  `normalizarBusqueda` de `@oasis/shared`); la escriben el alta, cada edición y el seed. La lista
  `GET /clientes` acepta `?q=` y exige que cada palabra aparezca en esa columna.

## Importación, solicitudes y correo (S6 y S7)

- **Importación (HU-34, HU-65, ADR-022, ADR-035):** módulo `importaciones`, ADMIN y OPERADOR,
  archivo en memoria. `POST /importaciones/vista-previa` (multipart `archivo` +
  `tipo=CLIENTES|POLIZAS`) valida y guarda la vista en Redis 30 minutos; el archivo no puede pasar
  de 5 MB (lo corta multer) ni de 5 000 filas (422 `DEMASIADAS_FILAS`); cabeceras que no cuadran,
  `ENCABEZADOS_INVALIDOS`. La plantilla y la validación de `POLIZAS` rechazan la columna `numero`.
  `POST /:vistaPreviaId/confirmar` recibe `{ confirmado: true }`, se audita como `IMPORTAR` sobre
  `Importacion`, revalida la unicidad e inserta por lotes de 500 (en `POLIZAS` reserva el rango
  `POL-AAAA-NNNNN` en `secuencia_poliza` dentro de la `$transaction` de cada lote); deja el resumen
  en `Importacion` y borra la vista; otra persona recibe 404. Una identificación que ya existe es
  error de fila «Ya existe», nunca una actualización.
  `GET /importaciones/plantillas/:tipo?formato=xlsx|csv` descarga la plantilla.
- **Solicitudes del titular (HU-53, D12 y D13):** módulo `titulares`, ADMIN y OPERADOR. La ruta
  `POST /solicitudes-titular` recibe `{ clienteId, tipo: ACCESO|RECTIFICACION|ELIMINACION }` y fija
  `venceEn` a 10 días calendario; `GET` ordena por vencimiento y calcula `porVencer` (≤ 2 días, también las
  vencidas); `POST /:id/resolver` con `{ nota }` (un OPERADOR que resuelve una `ELIMINACION`
  recibe 403); `GET /:id/exportacion` solo de una `ACCESO` resuelta y sin `sal` ni
  `payloadCanonico`. La `ELIMINACION` la ejecuta el ADMIN en una transacción: solicitud `RESUELTA`,
  cliente y usuario anonimizados (`ANON-<8 hex>`, correo `@invalid.local`, inactivos, `busqueda`
  nula), recibos con `sal` y `payloadCanonico` vacíos y `anonimizadoEn`; después del commit,
  `cerrarTodas` y la entrada `ANONIMIZAR`/`Cliente` (la ruta ya dejó `RESOLVER`/`SolicitudTitular`,
  así que la eliminación deja dos filas). La migración `20261202190000_anonimizacion_titular`
  amplió los `CHECK` de identificación y de sal. Un recibo anonimizado verifica `NO_ENCONTRADO` y
  no se puede anular (404).
- **Correo (HU-39, HU-60, ADR-023):** cola `notificaciones` (job `enviar-correo`, 5 intentos con espera
  exponencial desde 30 s, concurrencia 5). El API solo encola `{ plantilla, para, datos }`, sin
  enlaces absolutos; el worker renderiza `cuenta-creada`, `contrasena-restablecida`, `pago-validado`
  y `pago-rechazado` (HTML y texto, con escape) y compone los enlaces con `APP_PUBLIC_URL`. `SMTP_*`
  y `APP_PUBLIC_URL` solo las valida el worker al arrancar (`configuracionCorreoDelEntorno`); en
  desarrollo apuntan a un Mailpit local. Los correos de pago se encolan después del commit y un
  fallo al encolar no rompe la respuesta. El procesador registra la plantilla y el destinatario
  enmascarado, nunca el cuerpo.

## Portal del cliente y anulación (S6)

- **Portal (HU-29, D19 y D25):** `GET /mis-polizas`, `/mis-polizas/:id`, `/mis-pagos/:id`,
  `/mis-recibos` y `/mis-recibos/:id` son del CLIENTE, con `clienteId` en el `where` y 404 igual al
  de un recurso inexistente (RN-07). `MisPoliza` añade `proximaCuota` y `cuotaVencida` (por fecha,
  no por el cron, con `pendiente`) y el detalle trae sus cuotas; `MiPagoDetalle` no lleva `nota` y
  el recibo solo `{ id, codigo, estado }`.
- **Anulación (HU-27, D17 y D18):** `POST /recibos/:id/anular` (solo ADMIN, auditada como `ANULAR`
  sobre `Recibo`) exige `{ confirmado: true, motivo }` (10–300) y un recibo `ANCLADO` (422
  `RECIBO_NO_ANCLADO` o `RECIBO_YA_ANULADO`; OPERADOR 403; anonimizado 404). En una transacción
  marca el recibo `ANULADO` con `motivoHash = keccak256(utf8(motivo))`, el pago `ANULADO`,
  `revertidaEn` en sus `AplicacionPago` y recalcula `valorPagado` y el estado de cada cuota; el
  saldo sube. Después del commit encola `anular-recibo` con `{ reciboId, motivoHash }` y el worker
  usa el hash guardado (si falta, falla `MOTIVO_HASH_AUSENTE`). `POST /polizas/:id/estado` bloquea
  las cuotas y recuenta los pagos VALIDADOS; si cambió, 409 `POLIZA_MODIFICADA`.

## Sesiones (ADR-016)

- La llave `sesion:<usuarioId>:<sid>` guarda en Redis el `jti` vigente con TTL
  `TTL_SESION_SEGUNDOS` de `@oasis/shared`; ambos tokens llevan el `sid`.
- `JwtEstrategia` hace `EXPIRE` en cada petición: 401 si la llave no existe y 502 si Redis no
  responde en 2 s (`shared-kernel/tiempo-limite.ts`).
- `cerrarTodas(usuarioId)` recorre con `SCAN` y borra todas las sesiones del usuario; lo usan
  desactivar, cambiar el rol y restablecer la contraseña (HU-04).
- La rotación del refresco es un script Lua en `RedisAlmacenSesionesAdapter` que conserva el `exp`
  de la familia y revoca la sesión ante un `jti` reutilizado.
- En la SPA: Web Locks (`oasis-refresco`) serializa el refresco entre pestañas; `useInactividad`
  en `features/auth/hooks.ts` usa las claves `oasis:ultima-actividad` y `oasis:sesion-cerrada`, y
  late a `GET /auth/me` como máximo una vez por minuto.

## Configuración y datos

- `config/env.schema.ts` valida el entorno con Zod (falla listando todas las variables inválidas)
  y `AppConfig` lo expone tipado (`REDIS_PASSWORD` es obligatoria también en desarrollo). Los `.env`
  se resuelven desde el directorio del proceso: primero `apps/api/.env` y luego el `.env` raíz.
  `prisma.config.ts` hace lo mismo porque Prisma 7 no carga `.env` por sí solo.
- El cliente de Prisma se genera en `apps/api/src/generated/prisma` (no versionado) con
  `pnpm --filter @oasis/api build` o `pnpm --filter @oasis/api exec prisma generate`. El esquema ya
  contiene el modelo completo de la arquitectura, incluidas tablas de historias futuras (ADR-010),
  salvo `TransaccionPagoLinea` (ADR-014, fuera del alcance); no tiene borrados en cascada
  (RN-09). `Usuario.nombre` es una columna con el nombre visible de cada cuenta (S2), que auth lee
  directamente.
- Nombres físicos (ADR-032): tablas, columnas y restricciones en snake_case (`@@map`/`@map`); el SQL
  crudo usa esos nombres (`"cuota"`, `"poliza_id"`). Los `CHECK` de dominio (montos, estado del pago,
  especialización de cliente, rol CLIENTE, formato del anclaje) viven solo en la migración
  `20261124000000_integridad_mere` y se listan en los comentarios `///` de cada modelo.
  `aplicacion_pago` exige `polizaId` (FK compuestas: pago y cuota de la misma póliza).
- Único seed (`prisma/seed.ts`, idempotente): admin, operador, 20 clientes con cuenta (la primera es
  `cliente@oasis.com`), las seis aseguradoras de Oasis y 26 pólizas con pagos y recibos. Cédulas y RUC
  son generados con verificador válido; los RUC de las aseguradoras se sustituyen al cargar los datos
  reales (`ponytail:` en el seed).
- `@oasis/shared` se consume compilado: el build emite CommonJS en `dist/` (condición `default`,
  para el API y Node) y ESM en `dist/esm/` (condición `module`, que solo leen los bundlers), para
  que la SPA haga tree-shaking de zod (ADR-029). Tras cambiar `packages/shared/src`, ejecuta
  `pnpm --filter @oasis/shared build` para que el API y la SPA vean el cambio.

## Contrato

- Hardhat 3 con dos perfiles: `default` (pruebas, cobertura y gas) y `production` (optimizador;
  lo usan `deploy:local` y `deploy:amoy`).
- Pruebas en Solidity (`test/*.t.sol`, forge-std) y en `node:test` + viem (`test/*.test.ts`).
  `pnpm --filter @oasis/contracts reporte` exige ≥ 90 % de líneas y regenera
  `REPORTE-COBERTURA.md` y `REPORTE-GAS.md`, que no se editan a mano.
- `pnpm dev:chain` despliega con Ignition en `localhost:8545`, otorga `REGISTRADOR_ROLE` a la
  cuenta #1 de Hardhat y escribe `CONTRACT_ADDRESS`, `OPERATOR_PRIVATE_KEY`, `CHAIN_ID`, `RPC_URL`
  y `EXPLORER_BASE_URL` en `apps/api/.env`.
- Para Amoy, los secretos van en `hardhat keystore` (`DEPLOYER_PRIVATE_KEY`, `AMOY_RPC_URL`,
  `ETHERSCAN_API_KEY`, y `ADMIN_FRIA_PRIVATE_KEY` solo en la laptop del autor), nunca en un `.env`.
  Pasos en `docs/despliegue.md` §4.
- Administración en frío (HT-15, ADR-021): la lógica está en `scripts/administracion.ts`
  (`transferirAdmin`, `rotarOperadora`), probada con el nodo en proceso en
  `test/administracion.test.ts`. Los envoltorios `transferir-admin.ts` y `rotar-operadora.ts` se
  ejecutan con `node` (no con `hardhat run`, que rechaza opciones propias como `--pausar`) y por
  eso los imports relativos llevan `.ts` (`allowImportingTsExtensions`). Se lanzan con
  `pnpm --filter @oasis/contracts <script>`: con `node` desde la raíz, Hardhat no halla su
  configuración (HHE3).

## SPA

- **Diseño final implementado:** Claroscuro v2 (ADR-030, ADR-031 y ADR-033) y las páginas de
  detalle (ADR-034) están en la SPA desde el S6; los tokens de `src/index.css` son los definitivos
  y `apps/web/DESIGN.md` manda. `docs/diseno/README.md` conserva el prototipo, los tokens de
  referencia y los enlaces al cierre.
- Diseño Claroscuro (ADR-019): tokens y reglas en `apps/web/DESIGN.md`, contexto de producto en
  `apps/web/PRODUCT.md` y prototipo navegable en `docs/diseno/prototipo/`. Los tokens viven en
  `src/index.css` (correspondencia con shadcn/ui en `docs/diseno/README.md`); `--color-*: initial`
  anula la paleta de Tailwind, así que `bg-red-500` o `bg-white` no generan CSS. El punto de corte
  `riel:` es 760 px.
- Rutas y protección por rol en `src/app/router.tsx` (`RutaProtegida roles={[...]}`).
  `components/layout/AppLayout.tsx` elige la navegación según el rol: el personal ve
  `RielPersonal` (sus secciones, 92 px en la noche) desde 760 px y, por debajo,
  `BarraInferiorPersonal` (Inicio, Pagos, Pólizas, Cartera y «Más», una hoja inferior con
  Clientes, Recibos, Solicitudes, Admin. y la cuenta); `CabeceraPersonal` es fija en todo
  ancho (56 px en el teléfono, con un botón «Buscar» que abre el buscador en un diálogo). El
  CLIENTE ve una cabecera con `MenuUsuario` y `BarraInferiorCliente`, con las pestañas `/portal`,
  `/portal/polizas`, `/portal/recibos` y `/portal/cuenta`; `/` lo redirige a `/portal`. Las
  páginas con sesión ponen su título con `Encabezado` (el `h1`, con las acciones como `children`).
- Rutas del S6: `/importar` y `/solicitudes-titular` (ADMIN y OPERADOR), `/cuenta` (solo ADMIN y
  OPERADOR; el CLIENTE usa `/portal/cuenta`) y las del portal (`/portal`, `/portal/polizas`,
  `/portal/polizas/:id`, `/portal/recibos`, `/portal/recibos/:id` y `/portal/cuenta`). Los detalles
  tienen página propia (ADR-034): `/clientes/:id`, `/polizas/:id`, `/pagos/:id` y `/recibos/:id`,
  con `Migas` y «Volver». `/usuarios`, `/bitacora` y `/aseguradoras` redirigen a
  `/admin?pestana=usuarios|bitacora|aseguradoras`; `/recibos/verificar` sin código redirige a
  `/recibos` y `/recibos/verificar/:codigo` (la URL del QR) sigue viva.
- Movimiento (ADR-033): todo `<Link>` lleva `viewTransition` (y `navigate(…, { viewTransition: true })`);
  en `index.css` la raíz hace fundido y subida y la navegación tiene `view-transition-name` propio.
  El fondo del ítem activo de riel y barras es un único elemento detrás del contenido que se
  desliza con CSS (`components/layout/use-indicador.ts`); no lleva `view-transition-name`, porque
  esa capa se pintaría encima del icono y del texto. El riel es expandible (248/92 px, preferencia
  en `localStorage` `oasis:riel-contraido`) y en escritorio lleva la cuenta (`menu-usuario`) al pie. Menús, diálogos, selects y hojas (`SheetContent lado="abajo"`) animan entrada
  y salida con `data-[state]`. `lib/use-cifra-animada.ts` cuenta las cifras y no anima sin
  `matchMedia`, así que jsdom ve el valor final.
- `BuscadorGlobal`: atajos `/` y Ctrl/⌘K y «Accesos rápidos» con el campo vacío; un cliente navega
  a `/clientes?q=<identificación>` y `ClientesPage` inicializa su búsqueda con `?q=`.
  `lib/use-abierto-desde-url.ts` hace que `/pagos?nuevo=1` y `/polizas?nuevo=1` abran su
  formulario y consuman el parámetro.
- `components/BarraFiltros.tsx`: en escritorio, una línea con conteo y filtros; bajo 760 px el
  buscador queda visible y el resto va a una hoja inferior «Filtros». Los campos se montan una
  sola vez según `matchMedia` (jsdom cuenta como escritorio). `ListaDatos` admite `resumen` para la
  tarjeta del teléfono.
- Inicio: el personal usa `useIndicadores()` (`PanelPersonal` con `PorValidar`, `GraficoCobranza`,
  `BarrasSegmento`, `SaludAnclaje` y `RecibosAnclaje`; lógica pura en `features/dashboard/panel.ts`)
  y el cliente, `useMisIndicadores()` y `useMisPagos()` (`PanelCliente` con `HeroePortal`,
  `TarjetaPolizaCliente` e `HistorialPagos`; lógica en `portal-cliente.ts`). Las mutaciones de pago
  invalidan `['indicadores']`.
- Todo estado se muestra con `components/EstadoInsignia.tsx` (`dominio` + `estado`). El vocabulario
  está en `components/estados.ts`, tipado contra los enums de `@oasis/shared`: omitir un estado
  rompe el `typecheck`. El texto es el nombre accesible y el código técnico queda en
  `data-estado`, que es lo que leen las pruebas. Cada estado lleva además una `descripcion` (el
  tipo `Presentacion` la exige); `components/LeyendaEstados.tsx` la muestra en un `<details>`
  nativo, sin tooltips, en Pagos, Recibos y Pólizas, y `VerificacionPage` explica con ella cada
  resultado.
- `components/RamoEtiqueta.tsx` pinta el ícono del ramo según `ramoCodigo` (mapa fijo en
  `components/ramos.ts`, con `Shield` para un código desconocido) junto al nombre, que es el dato
  accesible.
- `AvisoVacio` (`components/DataState.tsx`) recibe el título como `children` y, opcionales,
  `descripcion` y `accion`.
- Los filtros de `PagosPage` y `CarteraPage` viven en la URL (`useFiltrosEnUrl`, que escribe con
  `replace`): `?estado=` se valida contra `ESTADOS_PAGO` y al recargar con `?polizaId=` (Pagos) o
  `?clienteId=` (Pagos y Cartera) el combobox muestra el número de la póliza o el nombre del
  cliente. La cifra «Por validar» del inicio abre `/pagos?estado=REGISTRADO`. En el portal,
  `features/dashboard/components/SeguimientoPago.tsx` muestra los tres pasos de cada pago con su
  estado en texto.
- Montos y fechas se formatean solo con `lib/format.ts` (`formatearMoneda`, `formatearFecha`,
  `formatearFechaHoraEcuador`, `acortarHash`); las fechas sin hora salen en `dd/mm/aaaa` sin
  pasar por `Date`.
- `lib/api-client.ts` envía el access token y, ante un 401, renueva la sesión una sola vez,
  deduplicada en la pestaña y serializada entre pestañas con Web Locks; si no puede, cierra la
  sesión con el motivo `expirada`, que el login muestra.
- En desarrollo, Vite redirige `/api` a `:3000`, igual que Caddy en producción.
- `components/ComboboxBusqueda.tsx` es el combobox ARIA 1.2 compartido (sin dependencias): busca
  en el servidor con debounce de 300 ms mediante un hook que recibe por props.
  `SelectorCliente` (clientes activos; formulario de póliza y filtros de `PolizasPage`, `PagosPage`
  y `CarteraPage`) y `SelectorPoliza` (con `soloVigentes`, que por defecto es `true`: el formulario
  de pago solo ofrece VIGENTES por RN-01 y el filtro de `PagosPage` pasa `false` para ver cualquier
  estado) lo envuelven. Dentro de un `Dialog`, el `onEscapeKeyDown` del contenido protege la lista
  abierta del cierre del diálogo.
- `components/Campo.tsx` pone label, ayuda y error con su ARIA; lo usan `FormularioPoliza` y
  `FormularioPago`, que llevan el error del API a su campo con `details.campo`.
- Pagos (S4 y S7): `ValidarPagoDialog` (resumen, casilla y «Validar y emitir recibo», tres acciones
  desde la fila), `ValidarLoteDialog` (HU-71, selección múltiple de `REGISTRADO` en `PagosPage`
  congelada al abrir y resumen con enlaces a recibos y motivos de fallo) y `RechazarPagoDialog`
  (chips de `MOTIVOS_RECHAZO_FRECUENTES`, contador y botón deshabilitado fuera de 5–300). El toast
  del recibo enlaza a su detalle. `PlanCuotasDialog` se abre con el botón «Cuotas» de cada póliza;
  `SaludAnclaje` solo se monta para el ADMIN. `AdminPage.tsx` carga sus sub-vistas con `React.lazy`
  y `<Suspense>` accesible, y `vite.config.ts` separa chunks de proveedores con `manualChunks`
  (HT-18).

## Pruebas: detalles que no están en AGENTS.md

- Los e2e del API crean la app en proceso desde `AppModule`, así que deben repetir
  `cookieParser()` y `setGlobalPrefix('api/v1', { exclude: ['metrics'] })`; los flujos con
  anclaje levantan `WorkerModule` en el mismo proceso. Usuarios del seed: `admin@oasis.com` /
  `Admin.Oasis1`, `operador@oasis.com` / `Operador.Oasis1` y `cliente@oasis.com` /
  `Cliente.Oasis1`. Para crear clientes por el API se usa `cedulaValida`/`rucSociedad` de
  `test/identificaciones.ts` (RN-11, ADR-017), nunca valores fijos.
- Los e2e activan `trust proxy` y cada caso envía su `X-Forwarded-For`; Playwright hace lo mismo
  con `page.setExtraHTTPHeaders`. El seed no restablece contraseñas (`update: {}`), así que las
  pruebas que las cambian crean su usuario.
- `test/rutas-declaradas.ts` descubre las rutas del grafo de `AppModule` y alimenta la cobertura de
  `@Roles` y `@Auditar`, además del e2e de acceso por rol.
- Playwright arranca `apps/api/test/start-servicios.mjs` (nodo Hardhat, `dev:chain`, API y
  worker) y el `pnpm dev` de la SPA, y reutiliza los servidores que ya estén corriendo. Si :8545
  ya responde (el nodo de `dev:infra`), lo reutiliza sin redesplegar, para no cambiar
  `CONTRACT_ADDRESS`. En POSIX los hijos comparten el grupo de procesos del lanzador: así el
  `SIGKILL` que Playwright envía al grupo los alcanza y la corrida termina.
- `apps/web/e2e/diseno.spec.ts` recorre el arreglo `PANTALLAS` con axe (`wcag2a`/`wcag2aa`), foco
  visible al tabular, sin desborde a 360 px, recursos del mismo origen y objetivos de 44 × 44 px
  en el portal del CLIENTE. Una pantalla nueva se agrega a `PANTALLAS`.
- `pnpm deps:check:negativo` demuestra que la regla hexagonal falla cuando debe.

## Contenedores, monitoreo y evaluación (S7)

- **Endurecimiento y roles de BD (HT-05):** todos los servicios de `compose.prod.yaml` aplican
  `read_only: true`, `cap_drop: [ALL]`, `no-new-privileges:true`, usuarios no root (`oasis` UID
  10001 en API, migrador, worker y Caddy; `70:70` en PostgreSQL; `999:999` en Redis) e imágenes por
  digest `@sha256:` (`NET_BIND_SERVICE` solo en Caddy). `infra/postgres/init/01-roles.sh` separa
  `oasis_migrator` (`MIGRATION_DATABASE_URL`, DDL en `migrate`) y `oasis_app` (`DATABASE_URL`,
  `SELECT, INSERT, UPDATE`, `USAGE` en secuencias y `DELETE` solo sobre `cuota`, concedido tras
  migrar en `deploy.sh`). `ci.yml` y `deploy.yml` escanean las imágenes `api`, `migrator` y `web`
  con Grype (`severity-cutoff: critical`, `fail-build: true`).
- **Verificación local y respaldos (HT-05, HT-06):** `bash infra/scripts/prod-local.sh`
  (`compose.prod.local.yaml`) construye las tres imágenes y verifica en 8 pasos endurecimiento,
  privilegios de `oasis_app`, `NOAUTH` de Redis, ausencia de `OPERATOR_PRIVATE_KEY` en `api`,
  bloqueo `404` de `/metrics` en Caddy, humo HTTP y el pipeline `tar` del volumen `archivos-data`
  que `infra/scripts/backup-restic.sh` respalda junto con `pg_dump` (`--tag oasis-db` y
  `--tag oasis-archivos`, retención 30 días y `--check` de 48 h).
- **Monitoreo y siembra de evaluación (HT-07, HT-10):** `compose.monitoring.yaml` mantiene Grafana
  sin puertos publicados (acceso por túnel SSH) y aprovisiona alertas sobre
  `oasis_eventos_seguridad_total` en `infra/monitoring/grafana/provisioning/alerting/`.
  `infra/k6/sembrar-evaluacion.ts` siembra de forma determinista (semilla `20260710`) 5 000 clientes
  RN-11, 8 000 pólizas `POL-2026-NNNNN` y 40 000 pagos/recibos y verifica que `anclaje-recibos` esté
  vacía antes de correr `infra/k6/evaluacion.js` (OP2 sin `numero`).

## Cadena de suministro (HT-14)

- Las acciones de GitHub van fijadas por SHA con su versión en comentario, con `permissions: {}`
  global y permisos mínimos por job; cada `checkout` usa `persist-credentials: false`. Renovate
  (`renovate.json`) mantiene los SHA y agrupa por ecosistema.
- El job `seguridad` de `ci.yml` corre `pnpm audit --prod --audit-level=high` (excepciones con
  motivo y fecha en `auditConfig` de `pnpm-workspace.yaml`), Semgrep CE, gitleaks sobre todo el
  historial (falsos positivos en `.gitleaksignore`) y zizmor.
- `secretlint` corre en lint-staged sobre todo archivo preparado; `.secretlintrc.json` solo permite
  URLs de PostgreSQL con la contraseña entre `<…>` (ejemplos de la documentación).

## Trampas conocidas

- No subir a NestJS 12 (solo ESM; el API es CommonJS) ni a TypeScript 7 (sin soporte en
  `typescript-eslint` ni `ts-jest`). Detalle en `docs/sprints/sprint-s1.md` §7.
- pnpm 12: los binarios de un paquete se ejecutan con `pnpm --filter <pkg> exec <bin>`.
- Prettier respeta `.gitignore` y `.prettierignore`: cualquier archivo no ignorado, aunque no esté
  versionado, entra en `pnpm format:check`.
- En viem, `concat` con tipos mezclados (bytes y hex) cae en `concatBytes` y copia el texto hex
  como números: concatene siempre hex con hex (`ViemHasherRecibosAdapter`).
- Las e2e que crean pagos usan `fechaEnGuayaquil(new Date())`: desde las 19:00 de Ecuador la fecha
  UTC ya es «mañana» y D6 la rechaza. Las que validan pagos usan una póliza propia
  (`test/polizas-de-prueba.ts`, `crearPolizaPropia` en `e2e/ayudas.ts`) para que RN-02 no agote
  la del seed entre corridas.
- En WSL, un repositorio bajo `/mnt/<disco>` (sistema de archivos de Windows) hace mucho más
  lentos `pnpm install`, Vitest, Jest, builds y Playwright; conviene clonarlo en el disco de Linux
  (`~/`). Docker Desktop y los puertos de `dev:infra` funcionan igual desde ahí.
