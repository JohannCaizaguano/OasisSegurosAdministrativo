> Documento de arquitectura del SRPP. Versión 1.12 (06/12/2026), transcrita del documento .docx entregado a Oasis Seguros. Los diagramas están en `arquitectura_img/`; el modelo de datos se transcribe en texto en el apartado 9.0. Las reglas de negocio (RN-xx) están en `REGLAS_NEGOCIO.md`.

# DOCUMENTO DE ARQUITECTURA DE SOFTWARE

Sistema de Registro de Pagos de Primas (SRPP)

**Cliente:** Oasis Seguros

**Elaborado por:** Johann Awki Caizaguano Chicaiza

**Supervisión:** Ing. Diego Alejandro García Saraguro

**Fecha:** 6 de diciembre de 2026

Documento elaborado en el marco del proyecto técnico de titulación de la Carrera de Software, Escuela Superior Politécnica de Chimborazo.

**Control de versiones**

| Versión | Fecha | Descripción | Autor |
| --- | --- | --- | --- |
| 1.0 | 07/09/2026 | Versión inicial | J. Caizaguano |
| 1.1 | 28/09/2026 | Módulos de cuotas, notificaciones, reportes y auditoría; servicio de correo; modelo de datos ampliado | J. Caizaguano |
| 1.2 | 29/09/2026 | Actualización de fechas del proyecto (cierre el 08/01/2027) | J. Caizaguano |
| 1.3 | 06/10/2026 | Acceso solo con inicio de sesión para el personal de Oasis Seguros y sus clientes; se elimina la verificación pública y el actor aseguradora. Integración con la pasarela PayPhone para el pago en línea (ADR-014 y ADR-015); tabla 11-1 completada con ADR-010 a ADR-013 del repositorio; diagramas actualizados | J. Caizaguano |
| 1.4 | 09/10/2026 | Se retira el pago en línea con PayPhone (ADR-014 retirada; ADR-019): las primas las cobran las aseguradoras por débito bancario y el SRPP registra los pagos a partir de sus notificaciones, de forma individual o por carga de archivo. Se actualizan los diagramas de contexto, contenedores, hexagonal, despliegue y modelo de datos | J. Caizaguano |
| 1.5 | 10/10/2026 | Seguridad del producto según OWASP Top 10:2025, OWASP ASVS 5.0 (nivel 2), OWASP Smart Contract Top 10 y la LOPDP: herramientas de la cadena de suministro, pruebas de seguridad, manejo de archivos, protección de cuentas, registro y alertas, endurecimiento de contenedores, respaldos cifrados, cuenta administradora del contrato y respuesta a incidentes (RNF-32 a RNF-43) | J. Caizaguano |
| 1.6 | 23/10/2026 | Restricción de metodología: Scrum con sprints de dos semanas | J. Caizaguano |
| 1.7 | 23/10/2026 | Atributo de eficiencia de desempeño con los requisitos RNF-01 a RNF-07 y RNF-44 de la ERS v1.8; el nivel de pruebas de rendimiento mide tiempos, rendimiento y uso de procesador, memoria y disco, sin capacidad | J. Caizaguano |
| 1.8 | 04/11/2026 | Diagramas redibujados en notación UML 2.5 (componentes, secuencia, máquina de estados, actividad, despliegue y clases) con el formato del trabajo de titulación; API y worker en NestJS 11; Tabla 11-1 alineada con docs/adr del repositorio (ADR-001 a ADR-029); la carga de pagos notificados corresponde a ADR-024 | J. Caizaguano |
| 1.9 | 24/11/2026 | Alineación con el trabajo de titulación: la arquitectura cliente-servidor en tres capas pasa a ser la principal (nuevo apartado 5.1 e Ilustración 5-1) y la hexagonal se aplica dentro de cada módulo del API; se retira la ERS: los atributos de calidad se expresan con los escenarios EC-xx y se eliminan las referencias a RNF y RN; EC-01 y EC-02 cubren las operaciones evaluadas; nota con los umbrales de disco y gas; Tabla 11-1 con ADR-030 y ADR-031 | J. Caizaguano |
| 1.10 | 25/11/2026 | Integridad declarativa y nomenclatura física del modelo de datos (ADR-032) | J. Caizaguano |
| 1.11 | 04/12/2026 | Amplificación de Claroscuro v2 y páginas de detalle (ADR-033 y ADR-034); actualización de estados y del alcance diferido | J. Caizaguano |
| 1.12 | 06/12/2026 | Numeración automática de pólizas (ADR-035), vencimiento por fecha, renovación enlazada, último ingreso y validación en lote; HU-50 cruza por aseguradora, cliente y ramo; se retira del alcance vigente la funcionalidad no documentada | J. Caizaguano |

## 1. INTRODUCCIÓN

### 1.1. Propósito

Describir la arquitectura del Sistema de Registro de Pagos de Primas (SRPP): sus componentes, patrones, flujos de ejecución, despliegue, modelo de datos y decisiones técnicas.

### 1.2. Alcance

El documento cubre la aplicación web, el backend, el proceso de anclaje, la base de datos, el contrato inteligente RegistroRecibos y la infraestructura de despliegue.

### 1.3. Convenciones

- Diagramas de arquitectura: UML 2.5, con diagramas de componentes para el contexto, los contenedores, la arquitectura hexagonal y el módulo de recibos, y diagrama de despliegue.
- Diagramas de comportamiento: UML 2.5 de secuencia, de máquina de estados y de actividad; el modelo de datos usa la notación de clases.

### 1.4. Documentos relacionados

- Trabajo de titulación del SRPP, capítulo III (desarrollo con Scrum).
- Historias de usuario y Product Backlog del SRPP.
- Planificación del proyecto SRPP.

## 2. VISIÓN GENERAL DEL SISTEMA

El SRPP es una aplicación web para el registro de pagos de primas de Oasis Seguros. Gestiona clientes, pólizas, planes de cuotas y pagos; cada pago validado genera un recibo digital cuyo hash se registra en un contrato inteligente en Polygon PoS, y tanto el cliente como el personal pueden verificar su autenticidad desde su sesión con el código o el QR. Las primas las cobran las aseguradoras, principalmente por débito bancario; el SRPP no cobra primas y registra los pagos a partir de las notificaciones de cobro de las aseguradoras.

### 2.1. Principios de la arquitectura

- **Registro operativo en PostgreSQL:** clientes, pólizas, pagos y recibos se almacenan en la base de datos relacional.
- **Evidencia en la blockchain:** en el contrato se registran únicamente un identificador opaco y el hash con sal de cada recibo.
- **Anclaje asíncrono:** la validación de un pago responde al usuario tras confirmarse en la base de datos; el registro en la cadena lo realiza un proceso independiente.
- **Arquitectura cliente-servidor en tres capas: presentación (SPA en React), lógica de negocio (API y worker en NestJS) y datos (PostgreSQL y Redis); dentro del API, cada módulo aplica la arquitectura hexagonal.**
- **Aislamiento de la clave de firma:** solo el proceso worker dispone de la clave privada de la cuenta operadora.
- **Despliegue en un servidor:** todos los componentes se ejecutan con Docker Compose en un VPS.

### 2.2. Atributos de calidad prioritarios

**Tabla 2-1:** Atributos de calidad

| Prioridad | Atributo | Escenarios de calidad |
| --- | --- | --- |
| 1 | Eficiencia de desempeño | EC-01, EC-02, EC-03 y EC-09 |
| 2 | Fiabilidad del anclaje | EC-04, EC-05 y EC-11 |
| 3 | Seguridad y privacidad | EC-06, EC-07, EC-10 y EC-12 a EC-14; ADR-004 |
| 4 | Mantenibilidad | EC-08; regla de dependencias (ADR-002) |
| 5 | Bajo costo de operación | Un único VPS (ADR-001) |

### 2.3. Usuarios del sistema

**Tabla 2-2:** Usuarios y uso del sistema

| Usuario | Uso |
| --- | --- |
| Administrador de Oasis Seguros | Administra usuarios, recibos y la configuración operativa |
| Personal administrativo | Gestiona clientes, pólizas y valida pagos; verifica recibos |
| Cliente asegurado | Consulta sus pólizas y pagos, e imprime y verifica sus recibos |

Todos los usuarios acceden al SRPP mediante inicio de sesión. Las aseguradoras no son usuarias del sistema; se registran como datos de referencia de las pólizas. El sitio web institucional de Oasis Seguros, desarrollado como un proyecto independiente, ofrece el botón Iniciar sesión que dirige a la aplicación.

## 3. RESTRICCIONES

**Tabla 3-1:** Restricciones técnicas y operativas

| Tipo | Restricción |
| --- | --- |
| Tecnología | NestJS, PostgreSQL con Prisma, React con Vite, Solidity con Hardhat 3 |
| Red blockchain | Polygon PoS; red de pruebas Amoy (chain ID 80002) |
| Usuarios | Sin wallets; acceso exclusivo con usuario y contraseña para el personal de Oasis Seguros y sus clientes |
| Infraestructura | Un VPS de 4 vCPU y 8 GB (OVHcloud VPS-1) con Docker Compose |
| Legal | LOPDP del Ecuador: sin datos personales en la blockchain |
| Metodología | Scrum con sprints de dos semanas |

## 4. CONTEXTO DEL SISTEMA

![Ilustración 4-1: Diagrama de contexto del SRPP](arquitectura_img/ilustracion-4-1.png)

*Ilustración 4-1: Diagrama de contexto del SRPP*

**Tabla 4-1:** Sistemas externos

| Sistema | Canal | Función |
| --- | --- | --- |
| Navegador de los usuarios | HTTPS, JSON | Acceso autenticado a la aplicación web, incluida la verificación de recibos |
| Alchemy | JSON-RPC sobre HTTPS | Proveedor de nodo para Polygon PoS |
| Contrato RegistroRecibos | ABI del contrato | Registro, anulación y consulta de recibos |
| Servicio de correo | SMTP con TLS | Notificaciones y recuperación de contraseña |
| PolygonScan | Enlace web | Consulta pública de las transacciones de anclaje |
| Sitio web de Oasis Seguros | Enlace web | Proyecto independiente; su botón Iniciar sesión dirige al SRPP |

## 5. PATRONES DE ARQUITECTURA Y DISEÑO

**Tabla 5-1:** Patrones aplicados

| Nivel | Patrón | Aplicación en el SRPP |
| --- | --- | --- |
| Sistema | Cliente-servidor en tres capas | SPA React, API NestJS y PostgreSQL |
| Sistema | Monolito modular | Un backend desplegable, dividido en doce módulos: auth, usuarios, clientes, aseguradoras, polizas, pagos, recibos, notificaciones, importaciones, titulares, reportes y auditoria |
| Sistema | Proxy inverso | Caddy sirve la SPA, enruta /api al backend y gestiona TLS |
| Backend | Hexagonal (puertos y adaptadores) | Estructura interna de cada módulo del API |
| Backend | Inyección de dependencias | Los puertos se enlazan con sus adaptadores mediante tokens en el contenedor de NestJS |
| Backend | Repositorio y Mapper | Persistencia con Prisma; los mappers convierten filas en entidades de dominio |
| Backend | Caso de uso | Una clase por operación de negocio en application/use-cases |
| Integración | Outbox transaccional | El recibo PENDIENTE_ANCLAJE se crea en la misma transacción que valida el pago |
| Integración | Cola de trabajos y worker | BullMQ sobre Redis; colas anclaje-recibos y notificaciones en un proceso worker independiente |
| Integración | Tareas programadas | @nestjs/schedule en el worker: barrido de recibos y vencimiento de cuotas y pólizas |
| Integración | Consumidor idempotente | jobId igual al identificador del recibo y verificación previa en el contrato |
| Integración | Reintento con espera exponencial | Hasta 5 intentos; luego el recibo pasa a FALLIDO |
| Integración | Importación por lotes con vista previa | Lectura de Excel y CSV con validación por fila antes de confirmar; la usan la importación de cartera y la carga de notificaciones de pago |
| Blockchain | Oráculo de salida (push) | El backend envía el hash del recibo al contrato cuando se valida un pago |
| Blockchain | Datos fuera de la cadena con hash en la cadena | Contenido y sal en PostgreSQL; identificador y hash en el contrato |
| Contrato | Control de acceso por roles | AccessControl de OpenZeppelin: DEFAULT_ADMIN_ROLE y REGISTRADOR_ROLE |
| Contrato | Parada de emergencia | Pausable de OpenZeppelin |
| Frontend | Organización por funcionalidad | Carpetas src/features por módulo |
| Frontend | Caché de estado del servidor | TanStack Query |

### 5.1. Arquitectura en tres capas

![Ilustración 5-1: Arquitectura en capas del SRPP](arquitectura_img/ilustracion-5-1.png)

*Ilustración 5-1: Arquitectura en capas del SRPP*

- **Presentación:** la SPA en React 19 con Vite, servida por Caddy, que solo se comunica con el API mediante la interfaz /api/v1.
- **Lógica de negocio:** el API y el worker, dos procesos del mismo código en NestJS 11; el worker ancla los recibos, envía los correos y ejecuta las tareas programadas.
- **Datos:** PostgreSQL 17 guarda el estado del negocio y los recibos; Redis 7 guarda las colas de BullMQ y las sesiones.
- **Sistemas externos:** la red Polygon PoS (Amoy) y el servidor de correo quedan fuera de las capas.
- Cada capa se ejecuta en su propio contenedor y puede cambiar sin modificar las otras mientras respete la interfaz que la une con la siguiente. Dentro del API, cada módulo aplica la arquitectura hexagonal del apartado 5.2.

### 5.2. Arquitectura hexagonal del backend

![Ilustración 5-2: Diagrama de componentes de la arquitectura hexagonal del backend](arquitectura_img/ilustracion-5-2.png)

*Ilustración 5-2: Diagrama de componentes de la arquitectura hexagonal del backend*

- **Dominio:** entidades, objetos de valor, reglas de negocio y errores de dominio. No depende de NestJS, Prisma, viem ni BullMQ.
- **Aplicación:** casos de uso y puertos (interfaces) que el dominio requiere del exterior.
- **Adaptadores primarios: controladores REST (incluida la verificación de recibos, que exige sesión), procesador de la cola y tareas programadas.**
- **Adaptadores secundarios:** repositorios Prisma (PostgreSQL), adaptador viem (Polygon), adaptador BullMQ (Redis) y lector de archivos Excel y CSV.
- **Regla de dependencias:** las dependencias apuntan hacia el dominio; dependency-cruiser la verifica en la integración continua.

### 5.3. Anclaje con outbox transaccional

1. Al validar un pago, una única transacción de base de datos marca el pago como VALIDADO y crea el recibo en estado PENDIENTE_ANCLAJE.

2. Tras la confirmación de la transacción, el API encola el trabajo en BullMQ con jobId igual al identificador del recibo.

3. Cada 30 segundos, una tarea de barrido reencola los recibos en PENDIENTE_ANCLAJE con más de 60 segundos de antigüedad.

4. El worker procesa la cola con concurrencia 1. Antes de enviar, consulta el estado del recibo, el receipt de un txHash previo y la función verificar del contrato.

5. Si el recibo ya existe en el contrato, se marca ANCLADO sin reenviar la transacción.

6. El contrato rechaza identificadores repetidos.

### 5.4. Integración con la blockchain

- El módulo Blockchain actúa como oráculo de salida: envía al contrato el hash de cada recibo cuando ocurre la validación del pago.
- El contenido completo del recibo y su sal se almacenan en PostgreSQL; el contrato almacena el identificador opaco, el hash, la fecha de registro y el indicador de anulación.
- La lectura del contrato (verificar) no consume gas.

### 5.5. Contrato inteligente

- **Roles:** DEFAULT_ADMIN_ROLE administra roles y pausa; su cuenta se custodia fuera del servidor. REGISTRADOR_ROLE registra y anula recibos; lo utiliza el worker.
- **Parada de emergencia:** pause() detiene nuevos registros sin afectar los existentes.
- **Inmutabilidad:** el contrato no utiliza proxy actualizable. Una nueva versión se despliega como un contrato nuevo.

## 6. VISTA DE CONTENEDORES Y COMPONENTES

![Ilustración 6-1: Diagrama de componentes de los contenedores del SRPP](arquitectura_img/ilustracion-6-1.png)

*Ilustración 6-1: Diagrama de componentes de los contenedores del SRPP*

**Tabla 6-1:** Contenedores

| Contenedor | Tecnología | Responsabilidad |
| --- | --- | --- |
| web | Caddy 2 + build estático de React | Sirve la SPA, enruta /api al backend, gestiona TLS y cabeceras de seguridad |
| api | NestJS 11 sobre Node.js 24 | Casos de uso, autenticación y reglas de negocio; lectura del contrato |
| worker | Misma imagen que api, punto de entrada worker.ts | Anclaje de recibos, envío de correos y tareas programadas |
| postgres | PostgreSQL 17 | Clientes, pólizas, cuotas, pagos, recibos y bitácora |
| redis | Redis 7 con AOF | Persistencia de los trabajos de BullMQ |
| migrate | Prisma CLI | Aplica las migraciones antes del arranque de api y worker |

### 6.1. Módulos del backend

**Tabla 6-2:** Módulos del backend

| Módulo | Responsabilidad | Librerías de soporte |
| --- | --- | --- |
| auth | Inicio y cierre de sesión, renovación de tokens, recuperación de contraseña, cierre por inactividad | @nestjs/jwt, passport, argon2 |
| usuarios | Cuentas del personal y de clientes, aceptación de la política de datos | Prisma |
| clientes | Registro, consulta e importación de clientes | Prisma, SheetJS 0.20.3 |
| polizas | Aseguradoras, pólizas, plan de cuotas, vencimientos y catálogos | Prisma, @nestjs/schedule |
| pagos | Registro, validación individual y en lote, rechazo y aplicación de pagos a cuotas; carga de pagos notificados por las aseguradoras | Prisma, lector de Excel y CSV |
| recibos | Emisión, anclaje, verificación y anulación de recibos; formato imprimible con QR y saldo de la cuenta operadora | viem, BullMQ, canonicalize, qrcode.react |
| notificaciones | Plantillas y envío de correos | Nodemailer, BullMQ |
| auditoria | Registro y consulta de la bitácora de acciones | Prisma (solo inserción) |

### 6.2. Componentes del módulo Blockchain

![Ilustración 6-2: Diagrama de componentes del módulo de recibos (blockchain)](arquitectura_img/ilustracion-6-2.png)

*Ilustración 6-2: Diagrama de componentes del módulo de recibos (blockchain)*

**Tabla 6-3:** Componentes del módulo Blockchain

| Componente | Capa | Responsabilidad |
| --- | --- | --- |
| RecibosController | Presentación | Consulta de recibos, reintento y anulación |
| VerificacionRecibosController | Presentación | Verificación por código para usuarios autenticados; el cliente solo verifica sus propios recibos |
| AnclajeProcessor | Infraestructura (cola) | Consume la cola anclaje-recibos y ejecuta AnclarRecibo |
| BarridoPendientesTask | Infraestructura (tarea) | Reencola recibos pendientes cada 30 segundos |
| EmitirRecibo / AnclarRecibo / VerificarRecibo | Aplicación | Casos de uso del ciclo del recibo |
| Recibo, EstadoRecibo, HashRecibo | Dominio | Entidad, máquina de estados y objeto de valor del hash |
| RegistroRecibosPort → ViemRegistroRecibosAdapter | Puerto → adaptador | Operaciones sobre el contrato mediante viem |
| RecibosRepositoryPort → PrismaRecibosRepository | Puerto → adaptador | Persistencia de recibos |
| ColaAnclajePort → BullMqColaAnclajeAdapter | Puerto → adaptador | Encolado de trabajos de anclaje |

### 6.3. Estructura del repositorio

oasis-seguros/

├── apps/

│   ├── api/src/

│   │   ├── main.ts            # entrada HTTP

│   │   ├── worker.ts          # entrada del worker

│   │   ├── config/  shared-kernel/  common/  infrastructure/

│   │   └── modules/

│   │       ├── auth/  usuarios/  clientes/  polizas/  pagos/

│   │       ├── notificaciones/  reportes/  auditoria/

│   │       └── recibos/

│   │           ├── domain/

│   │           ├── application/ (ports/ use-cases/)

│   │           ├── infrastructure/ (blockchain/ persistence/ queue/)

│   │           └── presentation/http/

│   └── web/src/

│       ├── app/  components/ui/  lib/

│       └── features/ (auth/ clientes/ polizas/ pagos/ recibos/ verificacion/)

├── packages/

│   ├── contracts/  (RegistroRecibos.sol, pruebas, Ignition)

│   └── shared/     (esquemas Zod, ABI tipado)

├── infra/ (monitoring/ k6/ scripts/)

├── docs/ (arquitectura/ adr/ despliegue.md)

└── compose.dev.yaml  compose.prod.yaml  compose.monitoring.yaml

## 7. VISTA DE EJECUCIÓN

### 7.1. Validación de pago y anclaje del recibo

![Ilustración 7-1: Secuencia de validación de pago y anclaje del recibo](arquitectura_img/ilustracion-7-1.png)

*Ilustración 7-1: Secuencia de validación de pago y anclaje del recibo*

- Pasos 1 a 4: solicitud del operador; finaliza al confirmarse la transacción de base de datos.
- Pasos 5 a 13: anclaje en el worker; cada cambio de estado registra su marca de tiempo (creadoEn, enviadoEn, ancladoEn).

### 7.2. Verificación de un recibo

![Ilustración 7-2: Secuencia de verificación de un recibo por un usuario autenticado](arquitectura_img/ilustracion-7-2.png)

*Ilustración 7-2: Secuencia de verificación de un recibo por un usuario autenticado*

**Tabla 7-1:** Resultados de la verificación

| Resultado | Condición |
| --- | --- |
| Auténtico | El hash recalculado coincide con el registrado en el contrato |
| No coincide | El hash recalculado difiere del registrado |
| En proceso | El recibo aún no está anclado |
| Anulado | El recibo fue anulado en el contrato |
| No encontrado | El código no existe o el recibo pertenece a otro cliente |

### 7.3. Estados del recibo

![Ilustración 7-3: Diagrama de estados del recibo digital](arquitectura_img/ilustracion-7-3.png)

*Ilustración 7-3: Diagrama de estados del recibo digital*

**Tabla 7-2:** Estados del recibo

| Estado | Descripción |
| --- | --- |
| PENDIENTE_ANCLAJE | Recibo creado al validar el pago; en espera de anclaje |
| ENVIADO | Transacción enviada; txHash registrado |
| ANCLADO | Transacción confirmada; bloque y gas registrados |
| FALLIDO | Se agotaron los 5 intentos; el ADMIN puede reintentar |
| ANULADO | Anulado por el ADMIN; la anulación consta en el contrato |

### 7.4. Estados de la cuota

**Tabla 7-3:** Estados de la cuota

| Estado | Descripción |
| --- | --- |
| PENDIENTE | Cuota sin pagos aplicados y con fecha de vencimiento futura |
| PARCIAL | Cuota con pagos aplicados que no cubren su valor |
| PAGADA | Cuota cubierta en su totalidad |
| VENCIDA | Cuota no pagada en su totalidad después de su fecha de vencimiento; la marca la tarea diaria de las 00:05 |

### 7.5. Tareas programadas

**Tabla 7-4:** Tareas programadas del worker

| Tarea | Frecuencia | Acción |
| --- | --- | --- |
| Barrido de recibos pendientes | Cada 30 segundos | Reencola recibos en PENDIENTE_ANCLAJE con más de 60 segundos |
| Vencimiento de cuotas | Diaria, 00:05 | Marca como VENCIDA las cuotas no pagadas con fecha de vencimiento pasada |
| Vencimiento de pólizas | Diaria, zona horaria de Guayaquil | Marca VENCIDA toda póliza VIGENTE cuya fecha de fin ya pasó; operación idempotente |
| Saldo de la cuenta operadora | Cada hora | Consulta el saldo de POL y registra una alerta si es menor al umbral |

### 7.6. Pagos notificados por las aseguradoras

Oasis Seguros no cobra primas: las aseguradoras las cobran, principalmente por débito bancario, y notifican al bróker los pagos cobrados. El SRPP no integra pasarela de pagos ni se conecta con bancos o con los sistemas de las aseguradoras (ADR-024).

- Carga: el operador elige la aseguradora y sube el archivo Excel o CSV con identificación del cliente, ramo, fecha de cobro, monto y referencia, según la plantilla del SRPP.
- Validación: el caso de uso aplica a cada fila las reglas del registro individual e identifica la póliza por aseguradora, cliente y ramo; si hay varias coincidencias, el operador elige una antes de confirmar. También comprueba que la referencia no esté registrada para esa póliza; la vista previa muestra las filas válidas y los errores antes de confirmar.
- Registro: al confirmar, los pagos válidos se crean en estado REGISTRADO con el método Débito bancario, en una sola transacción, y la carga queda en la bitácora.
- Validación y recibo: el operador valida pagos individualmente o selecciona varios en lote; cada pago conserva sus reglas y su resultado, y cada validación sigue el ciclo pago → recibo → anclaje de la sección 7.1.

## 8. VISTA DE DESPLIEGUE

![Ilustración 8-1: Diagrama de despliegue del SRPP](arquitectura_img/ilustracion-8-1.png)

*Ilustración 8-1: Diagrama de despliegue del SRPP*

- Solo el contenedor web publica puertos (80 y 443).
- PostgreSQL, Redis, API y worker se ejecutan en una red interna sin exposición pública.
- El perfil de monitoreo (Prometheus, Grafana, cAdvisor, node-exporter) se activa durante las pruebas de rendimiento; Grafana se accede por túnel SSH.

**Tabla 8-1:** Entornos

| Entorno | Ubicación | Red blockchain | Uso |
| --- | --- | --- | --- |
| Desarrollo | Equipo local: PostgreSQL, Redis y nodo Hardhat en Docker; aplicaciones con pnpm dev | Nodo local de Hardhat (chain ID 31337) | Desarrollo y pruebas de integración |
| Pruebas | OVHcloud VPS-1 con compose.prod y compose.monitoring | Amoy (chain ID 80002) | Pruebas de aceptación y de rendimiento |
| Producción | OVHcloud VPS-1 con compose.prod | Amoy; Polygon PoS por configuración | Operación de Oasis Seguros |

### 8.1. Integración y despliegue continuos

![Ilustración 8-2: Diagrama de actividad de la integración y el despliegue continuos](arquitectura_img/ilustracion-8-2.png)

*Ilustración 8-2: Diagrama de actividad de la integración y el despliegue continuos*

- **ci.yml** (cada push y pull request): instalación, lint, verificación de tipos, dependency-cruiser, pruebas del API y del frontend, pruebas del contrato, solhint, Slither y construcción de imágenes.
- **deploy.yml** (etiquetas v*): publicación de imágenes en GHCR y despliegue por SSH con migraciones y prueba de humo.

## 9. MODELO DE DATOS

![Ilustración 9-1: Modelo de datos del SRPP](arquitectura_img/ilustracion-9-1.png)

*Ilustración 9-1: Modelo de datos del SRPP*

- Identificadores UUID.
- Montos en Decimal(12,2).
- Los registros con historial se desactivan o cambian de estado; no se eliminan.
- AplicacionPago registra qué parte de cada pago cubre cada cuota.
- BitacoraAuditoria admite solo inserciones.

### 9.0. Transcripción textual del modelo de datos (Ilustración 9-1)

Todas las entidades usan `id: uuid` como clave primaria. Montos en `Decimal(12,2)`.

| Entidad | Campos | Relaciones |
| --- | --- | --- |
| Usuario | email (único), passwordHash, rol (ADMIN \| OPERADOR \| CLIENTE), activo, clienteId? (único, FK), politicaAceptadaEn, politicaVersion, ultimoIngresoEn? | 0..1 ↔ 1 Cliente; 1:N TokenRecuperacion; 1:N BitacoraAuditoria |
| TokenRecuperacion | usuarioId (FK), tokenHash, expiraEn, usadoEn | N:1 Usuario |
| BitacoraAuditoria | usuarioId (FK), accion, entidad, entidadId, ip, detalle (json), creadoEn | N:1 Usuario; solo inserción |
| Cliente | tipoIdentificacion (enum: cédula, RUC, pasaporte), identificacion (único), nombres / apellidos / razonSocial, email, telefono, activo | 1:N Poliza; 1:0..1 Usuario |
| Aseguradora | nombre, ruc (único, 13 dígitos) | 1:N Poliza |
| Ramo | nombre, activo | 1:N Poliza |
| Poliza | numero (único, asignado por el sistema), clienteId, aseguradoraId, ramoId (FK), primaTotal, fechaInicio, fechaFin, estado (VIGENTE \| VENCIDA \| CANCELADA), polizaAnteriorId? (autorrelación) | 1:N Cuota; 1:N Pago; 0..1:1 renovación |
| Cuota | polizaId (FK), numero (int), valor, valorPagado, fechaVencimiento, estado (PENDIENTE \| PARCIAL \| PAGADA \| VENCIDA) | N:1 Poliza; 1:N AplicacionPago |
| MetodoPago | nombre, activo | 1:N Pago |
| Pago | polizaId (FK), monto, fechaPago, metodoPagoId (FK), referencia, estado (REGISTRADO \| VALIDADO \| RECHAZADO), registradoPorId, validadoPorId (FK), validadoEn, motivoRechazo | N:1 Poliza; 1:N AplicacionPago; 1:0..1 Recibo |
| AplicacionPago | pagoId (FK), cuotaId (FK), monto | N:1 Pago; N:1 Cuota |
| Recibo | codigo (único, de verificación), pagoId (FK, único), idOnchain, hashRecibo, sal (hex), payloadCanonico (text), estado (PENDIENTE_ANCLAJE \| ENVIADO \| ANCLADO \| FALLIDO \| ANULADO), txHash, blockNumber, gasUsed, creadoEn, enviadoEn, ancladoEn | 1:0..1 con Pago |

La fuente exacta de los campos es `apps/api/prisma/schema.prisma`; esta tabla resume las entidades del diagrama. Los campos `ultimoIngresoEn` (HU-62, S8) y `polizaAnteriorId` (HU-68, S8) y el índice compuesto `(poliza_id, estado)` de HT-17 (S7) se incorporan en sus respectivas migraciones.

### 9.1. Interfaz del contrato RegistroRecibos

**Tabla 9-1:** Interfaz del contrato RegistroRecibos

| Elemento | Firma | Acceso | Descripción |
| --- | --- | --- | --- |
| Función | registrar(bytes32 id, bytes32 hash) | REGISTRADOR_ROLE, contrato no pausado | Registra un recibo; revierte si el id existe o el hash es cero |
| Función | anular(bytes32 id, bytes32 motivoHash) | REGISTRADOR_ROLE | Marca el recibo como anulado |
| Función | verificar(bytes32 id) view | Público, sin gas | Devuelve existe, hash, registradoEn y anulado |
| Función | pause() / unpause() | DEFAULT_ADMIN_ROLE | Parada de emergencia |
| Evento | ReciboRegistrado(id, hash, registradoEn) | — | Registro de un recibo |
| Evento | ReciboAnulado(id, motivoHash) | — | Anulación de un recibo |

## 10. ASPECTOS TRANSVERSALES

### 10.1. Cálculo del hash

- Contenido del recibo serializado como JSON canónico (RFC 8785).
- hashRecibo = keccak256(sal ‖ contenido); sal aleatoria de 32 bytes almacenada en PostgreSQL.
- idOnchain = keccak256(uuid del recibo).

### 10.2. Seguridad

- **Autenticación:** token de acceso JWT de 15 minutos y token de renovación de 7 días en cookie httpOnly, con rotación.
- **Autorización: guard de roles en cada endpoint, incluida la verificación de recibos; el cliente accede solo a sus datos. No existen endpoints públicos de negocio: solo el inicio de sesión y la recuperación de contraseña se atienden sin token.**
- **Contraseñas:** argon2.
- **Borde:** HTTPS, cabeceras de seguridad (helmet y Caddy) y límite de solicitudes por IP.
- **Claves:** la clave de la cuenta operadora solo existe en el worker; los secretos no se versionan.
- **Recuperación de contraseña:** token de un solo uso, almacenado como hash, válido 30 minutos.
- **Sesión:** cierre tras 30 minutos de inactividad.
- **Auditoría:** bitácora de acciones de solo inserción, conservada al menos 1 año.
- **Referencias:** OWASP Top 10:2025 para priorizar los riesgos, OWASP ASVS 5.0 nivel 2 como lista de verificación y OWASP Smart Contract Top 10 para el contrato, del que aplican el control de acceso, los errores de lógica, la validación de entradas y la denegación de servicio.
- **Cadena de suministro:** Renovate con las acciones de GitHub fijadas por SHA, pnpm audit, Semgrep CE, gitleaks en la CI, secretlint en cada commit, zizmor para los workflows y Grype para las imágenes. Toda herramienta de terceros se fija por versión y SHA: en marzo de 2026 las etiquetas de trivy-action se movieron a commits maliciosos.
- **Pruebas de seguridad:** pruebas e2e de acceso a recursos ajenos mediante el cambio de identificadores y escaneo base de OWASP ZAP contra el sistema desplegado.
- **Archivos:** la importación usa SheetJS 0.20.3 desde su CDN oficial con límites de tamaño y filas, validación por fila y vista previa antes de confirmar.
- **Cuentas del personal:** contraseñas de 12 caracteres o más evaluadas con zxcvbn-ts, segundo factor TOTP (otplib) para el rol ADMIN con códigos de recuperación guardados con argon2 y aviso por correo de los cambios de credenciales.
- **Registro y alertas:** eventos de seguridad con su requestId y redacción de pino, alertas de Grafana por picos de inicios de sesión fallidos y de respuestas 403 y 429, y límite de solicitudes con almacenamiento en Redis (@nest-lab/throttler-storage-redis).
- **Infraestructura:** contenedores sin root, de solo lectura, sin capacidades y con no-new-privileges; la aplicación usa un usuario de PostgreSQL sin permisos de DDL; Redis exige contraseña; los respaldos se cifran con restic y se copian fuera del servidor.
- **Contrato:** DEFAULT_ADMIN_ROLE pertenece a una cuenta distinta de la operadora que no reside en el servidor (billetera fría o Safe multifirma), con un procedimiento probado para rotar la cuenta operadora y pausar el registro.
- **Protección de datos:** plan de respuesta a incidentes con notificación a la Superintendencia de Protección de Datos Personales por el SISPDP en un máximo de 5 días, atención de las solicitudes de los titulares en 10 días y anonimización sin borrado de registros.

### 10.3. Manejo de errores

- El dominio define errores propios (por ejemplo, PolizaNoVigenteError); un filtro global los convierte en respuestas HTTP con formato uniforme.
- Los errores del worker generan reintentos; al agotarse, el recibo pasa a FALLIDO con el último mensaje de error.

### 10.4. Observabilidad

- Logs en formato JSON (nestjs-pino) con requestId por solicitud.
- /health: estado de PostgreSQL y Redis.
- /metrics: métricas de Prometheus, solo en la red interna.
- Marcas de tiempo y gas de cada recibo para medir la latencia y el costo del anclaje.

### 10.5. Pruebas

**Tabla 10-1:** Niveles de prueba

| Nivel | Alcance | Herramienta |
| --- | --- | --- |
| Contrato | Roles, duplicados, pausa, eventos, fuzzing de registrar | Hardhat 3 |
| Dominio y casos de uso | Reglas de negocio con puertos simulados | Jest |
| Integración | Repositorios contra PostgreSQL; adaptador viem contra el nodo local | Jest y nodo Hardhat |
| Extremo a extremo | Validar pago, anclar recibo y verificarlo con sesión; carga de una notificación de pagos de una aseguradora | Supertest y Playwright |
| Rendimiento | Tiempo de respuesta, tiempo de anclaje, rendimiento y uso de procesador, memoria y disco | k6, cAdvisor y Prometheus |
| Seguridad estática | Dependencias, secretos, código, workflows e imágenes | pnpm audit, Semgrep, gitleaks, secretlint, zizmor y Grype |
| Seguridad dinámica | Acceso a recursos ajenos y configuración del sistema desplegado | Supertest y OWASP ZAP |

## 11. DECISIONES TÉCNICAS

Cada decisión se registra en docs/adr/ del repositorio.

**Tabla 11-1:** Registro de decisiones técnicas

| ID | Decisión | Estado |
| --- | --- | --- |
| ADR-001 | Monolito modular en contenedores con Docker Compose en un VPS | Aceptada |
| ADR-002 | Arquitectura hexagonal por módulo, verificada con dependency-cruiser | Aceptada |
| ADR-003 | Red Polygon PoS; red de pruebas Amoy | Aceptada |
| ADR-004 | En la cadena se registran solo un identificador opaco y un hash con sal | Aceptada |
| ADR-005 | Anclaje asíncrono con outbox transaccional y cola BullMQ | Aceptada |
| ADR-006 | Firma de transacciones con una cuenta operadora del bróker | Aceptada |
| ADR-007 | API y worker como procesos y contenedores separados | Aceptada |
| ADR-008 | Contrato inmutable, sin proxy actualizable | Aceptada |
| ADR-009 | Caddy como punto de entrada único: SPA, proxy del API y TLS | Aceptada |
| ADR-010 | Modelo de datos completo en la migración inicial | Aceptada |
| ADR-011 | Alcance mínimo de compose.dev.yaml en el Sprint 1 | Aceptada |
| ADR-012 | /health con Terminus, dentro del prefijo /api/v1 | Aceptada |
| ADR-013 | Bitácora de auditoría declarativa y de solo inserción | Aceptada |
| ADR-014 | Pago en línea con la Cajita de Pagos de PayPhone | Retirada (sustituida por ADR-024) |
| ADR-015 | Acceso solo con inicio de sesión; sin página pública de verificación | Aceptada |
| ADR-016 | Sesiones por familia de rotación con cierre por inactividad en Redis | Aceptada |
| ADR-017 | Validación de identificaciones ecuatorianas | Aceptada |
| ADR-018 | Ciclo de vida de la póliza: estados terminales y edición restringida | Aceptada |
| ADR-019 | Diseño de interfaz Claroscuro (estructura de C con el negro y oro del manual) | Aceptada |
| ADR-020 | Plan de cuotas y saldo de la póliza | Aceptada |
| ADR-021 | Administración del contrato con billetera fría | Aceptada |
| ADR-022 | Importación de cartera en el servidor con vista previa | Aceptada |
| ADR-023 | Notificaciones por correo desde el worker | Aceptada |
| ADR-024 | Carga de pagos notificados por la aseguradora | Aceptada |
| ADR-025 | Almacenamiento y entrega de comprobantes | Sin asignación documental |
| ADR-026 | Respaldos cifrados con restic en almacenamiento externo | Aceptada |
| ADR-027 | Segundo factor TOTP para el administrador | Aceptada (S8) |
| ADR-028 | Generación de reportes en CSV y PDF en el servidor | Sin asignación documental |
| ADR-029 | @oasis/shared en CJS y ESM para el bundler | Aceptada |
| ADR-030 | Colores del sistema alineados con la landing de Oasis Seguros | Aceptada |
| ADR-031 | Diseño final de la interfaz: Claroscuro v2 | Aceptada |
| ADR-032 | Integridad declarativa y nomenclatura física del modelo de datos | Aceptada |
| ADR-033 | Amplificación de Claroscuro v2 | Aceptada |
| ADR-034 | Páginas de detalle y ventanas | Aceptada |
| ADR-035 | Numeración automática de pólizas | Aceptada |

## 12. ESCENARIOS DE CALIDAD

**Tabla 12-1:** Escenarios de calidad

| ID | Atributo | Escenario | Medida |
| --- | --- | --- | --- |
| EC-01 | Desempeño | 20 usuarios concurrentes consultan listados y verifican recibos | p95 ≤ 1 s |
| EC-02 | Desempeño | Un operador registra una póliza o un pago, o valida un pago | p95 ≤ 1 s |
| EC-03 | Desempeño | Un recibo pasa de PENDIENTE_ANCLAJE a ANCLADO en Amoy | Media ≤ 30 s; p95 ≤ 60 s |
| EC-04 | Fiabilidad | El worker se detiene mientras se validan 10 pagos y luego se reinicia | 10 de 10 anclados, sin duplicados |
| EC-05 | Fiabilidad | El RPC principal no responde | Uso del RPC de respaldo o reintento; ningún FALLIDO por caídas menores a 5 min |
| EC-06 | Seguridad | Acceso no autorizado al contenedor del API | La clave de firma no está presente |
| EC-07 | Seguridad | Alteración del monto de un recibo en la base de datos | La verificación del recibo muestra "No coincide" |
| EC-08 | Mantenibilidad | Cambio de Amoy a otra red EVM | Solo cambian variables de entorno y el despliegue del contrato |
| EC-09 | Recursos | Operación normal en el VPS | CPU ≤ 70 %; API + worker ≤ 1 GB de memoria |
| EC-10 | Seguridad | Un cliente intenta verificar el recibo de otro cliente | Respuesta "Recibo no encontrado"; sin datos del otro cliente |
| EC-11 | Fiabilidad | La misma notificación de una aseguradora se carga dos veces | No se duplica ningún pago |
| EC-12 | Seguridad | Un cliente cambia en la URL el identificador de una póliza de otro cliente | Respuesta 404; sin datos del otro cliente |
| EC-13 | Seguridad | Un desarrollador intenta versionar un secreto | El hook de commit y la CI lo bloquean |
| EC-14 | Seguridad | Se filtra la clave de la cuenta operadora | El administrador revoca el rol y rota la cuenta sin redesplegar el contrato |

La evaluación de la eficiencia de desempeño usa además dos valores acordados fuera de estos escenarios: una utilización media del disco de 0,70 o menos con la carga del escenario E2, acordada con el Product Owner, y un máximo de 100 000 unidades de gas para la función registrar del contrato, criterio de aceptación de la HT-02.

## 13. RIESGOS TÉCNICOS Y LIMITACIONES

**Tabla 13-1:** Riesgos técnicos

| Riesgo | Probabilidad | Impacto | Mitigación |
| --- | --- | --- | --- |
| Caída o degradación de Amoy o Polygon PoS | Media | Demora en el anclaje | Cola persistente, reintentos y barrido de pendientes |
| Límite o caída del plan gratuito de Alchemy | Baja | Anclaje detenido | RPC público de respaldo (transporte fallback de viem) |
| Saldo insuficiente de POL en la cuenta operadora | Media | Transacciones rechazadas | Monitoreo del saldo y recarga desde el faucet o compra |
| Filtración de la clave operadora | Baja | Registros no autorizados | Revocar REGISTRADOR_ROLE y rotar la clave |
| Pérdida de datos del servidor | Baja | Pérdida del registro operativo | Respaldo diario externo y procedimiento de restauración |
| Correos marcados como spam | Media | El cliente no recibe notificaciones | Dominio con SPF, DKIM y DMARC configurados |
| La aseguradora envía su notificación en otro formato | Media | La carga rechaza el archivo | Plantilla única del SRPP; el operador adapta las columnas antes de cargar o registra los pagos de forma individual |
| Dependencia o herramienta de la CI comprometida | Media | Código malicioso en la CI o en producción | Renovate, pnpm audit y Grype; lockfile congelado y acciones fijadas por SHA |
| Vulneración de datos personales | Baja | Sanción de la LOPDP y pérdida de confianza | Plan de respuesta a incidentes y notificación a la Superintendencia en 5 días |

### 13.1. Limitaciones conocidas

- La clave operadora se almacena como secreto de Docker; para operar en Polygon mainnet se trasladará a un servicio KMS.
- El sistema se ejecuta en un único servidor, sin alta disponibilidad.
- El envío de correos depende de la disponibilidad del proveedor SMTP; los correos no enviados se reintentan desde la cola.
