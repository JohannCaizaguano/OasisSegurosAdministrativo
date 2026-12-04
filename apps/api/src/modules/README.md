# Módulos del API — estructura obligatoria

Cada módulo de negocio replica la **arquitectura hexagonal** de ARQUITECTURA §5.2 (dentro de la capa de lógica de negocio, §5.1).
Los módulos implementados hoy son la referencia a copiar:

```text
modulo/
├── domain/                    # TypeScript puro: entidades, VOs, errores, reglas
├── application/
│   ├── ports/                 # interfaces + token de inyección (Symbol)
│   └── use-cases/             # una clase por operación de negocio, sin decoradores
├── infrastructure/
│   └── persistence|queue|blockchain|crypto/   # adaptadores de los puertos
├── presentation/
│   └── http/                  # controllers NestJS + DTOs; solo hablan con casos de uso
└── modulo.module.ts           # composición explícita con useFactory + inject por token
```

## Regla de dependencias (verificada en CI)

```
presentation ─┐
infrastructure┴─> application ─> domain        (las flechas son dependencias)
```

- `domain/` y `shared-kernel/` **no** importan NestJS, Prisma, viem, BullMQ, ioredis,
  prom-client, `application/`, `infrastructure/` ni `presentation/`.
- `application/` **no** importa `infrastructure/`, `presentation/` ni frameworks.
- `presentation/` usa los casos de uso por token; nunca instancia un adaptador.
- Sin ciclos.

Se verifica con `pnpm deps:check` (dependency-cruiser, configuración en
`apps/api/.dependency-cruiser.cjs`). Si la regla falla, **no** se relaja la regla: se
mueve el código a la capa que corresponde.

## Convenciones de nombres

| Elemento                 | Convención               | Ejemplo                             |
| ------------------------ | ------------------------ | ----------------------------------- |
| Puerto (interfaz)        | `XxxPort`                | `RecibosRepositoryPort`             |
| Token de inyección       | `XXX_PORT` (Symbol)      | `RECIBOS_REPOSITORY_PORT`           |
| Adaptador Prisma         | `PrismaXxxRepository`    | `PrismaRecibosRepository`           |
| Adaptador de cadena      | `ViemXxxAdapter`         | `ViemRegistroRecibosAdapter`        |
| Adaptador de cola        | `BullMqXxxAdapter`       | `BullMqColaAnclajeAdapter`          |
| Caso de uso              | `VerboSustantivoUseCase` | `ValidarPagoUseCase`                |
| Controlador              | `XxxController`          | `PagosController`                   |
| Términos de dominio      | español                  | `EstadoRecibo`, `saldoPendiente`    |
| Infraestructura genérica | inglés                   | `ConfigService`, `HealthController` |

## Pruebas

- `.spec.ts` junto al código; nombres de `describe`/`it` en español.
- Los casos de uso se prueban con **puertos simulados** (sin base de datos ni red).
- Los e2e viven en `apps/api/test/` (Supertest) y usan los servicios reales.

## Módulos del S6

Tres módulos nuevos, con la misma regla de dependencias:

- **`importaciones`** (HU-34, ADR-022): `domain/` (columnas, filas, límites y reglas de
  importación), `application/ports/` (`LectorHojasPort`, `AlmacenVistaPreviaPort`,
  `ImportacionesRepositoryPort`), `application/use-cases/` (vista previa, confirmar y plantilla),
  `infrastructure/` con SheetJS, Redis y Prisma, y `presentation/http/`. No importa otros módulos:
  resuelve clientes, pólizas, aseguradoras y ramos en su propio repositorio; el archivo se procesa
  en memoria y la vista previa vive 30 minutos en Redis.
- **`notificaciones`** (HU-39, ADR-023): sin `presentation/` ni casos de uso. `domain/plantillas/`
  (HTML y texto), `application/ports/` (`NotificacionesPort` y `ColaNotificacionesPort`) e
  `infrastructure/` con el adaptador SMTP de Nodemailer y el procesador de la cola. El API lo
  importa solo para encolar (`ClientesModule` y `PagosModule`); el worker monta `NodemailerAdapter`
  y `NotificacionesProcessor` y es el único que lee `SMTP_*` y `APP_PUBLIC_URL`.
- **`titulares`** (HU-53, D12 y D13): `domain/` (solicitud, anonimización y errores),
  `application/ports/`, `application/use-cases/` (registrar, listar, resolver, exportar y
  anonimizar), `infrastructure/persistence/` y `presentation/http/`. Importa `AuthModule` para
  cerrar sesiones y `AuditoriaModule` para escribir la entrada `ANONIMIZAR` desde el caso de uso.

## Auditoría (HU-45)

- Todo endpoint que crea, modifica, elimina, valida, rechaza, anula, reintenta, importa o inicia
  sesión declara `@Auditar(accion, entidad)` (`src/common/auditoria/auditar.decorator.ts`), con
  valores de `ACCIONES_AUDITORIA` y `ENTIDADES_AUDITADAS`.
- `auditoria-cobertura.spec.ts` falla si una ruta POST, PUT, PATCH o DELETE no lo declara;
  descubre los controladores con `test/rutas-declaradas.ts` y las mutaciones exentas están en el
  `EXENTOS` del propio spec.
- La bitácora es de solo inserción: no agregues métodos de edición ni de borrado a su puerto.
- Las lecturas no se auditan. Las de S5 —`GET /recibos/:codigo/verificacion`,
  `GET /recibos/:id/imprimible`, `GET /mis-recibos/:id/imprimible`, `GET /pagos/:id` y
  `GET /cuotas`— y las de S6 —`GET /solicitudes-titular`, `GET /solicitudes-titular/:id/exportacion`,
  `GET /importaciones/plantillas/:tipo`, `GET /mis-polizas`, `GET /mis-pagos/:id` y
  `GET /mis-recibos`— están fijadas como GET y sin `@Auditar` en `auditoria-cobertura.spec.ts`; las
  de la bitácora (`GET /bitacora` y `GET /bitacora/usuarios`, ADMIN) siguen la misma regla.
- Acciones del S6: `IMPORTAR`/`Importacion` al confirmar una importación, `ACEPTAR`/`Politica` al
  aceptar la política, `CREAR`/`SolicitudTitular` y `RESOLVER`/`SolicitudTitular` en las
  solicitudes, `ANONIMIZAR`/`Cliente` en la eliminación (además de su `RESOLVER`) y
  `CREAR`/`Usuario` en `POST /clientes/:id/cuenta`; la anulación sigue siendo `ANULAR`/`Recibo`.
- `PUT /polizas/:id/cuotas` se audita como `MODIFICAR` sobre `PlanCuotas` (con `entidadId` = la
  póliza). `GET /operadora/saldo` es una lectura y no se audita.
- El filtro de usuarios de la bitácora se alimenta de `GET /bitacora/usuarios` (ADMIN), que lista
  los usuarios con actividad (incluidas las cuentas CLIENTE); `GET /usuarios` queda solo para el
  personal (D6).

## Acceso (HU-03, ADR-015)

- Todo handler declara `@Roles(...)` (en el handler o en la clase) o `@Public()`. `RolesGuard`
  responde 403 si no hay roles: una ruta nueva nunca queda abierta a cualquier autenticado.
- Solo son públicas `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /health` y
  `GET /metrics`; la recuperación de contraseña se sumará con HU-31. `roles-cobertura.spec.ts` falla
  si cambia esa lista o si una ruta queda sin roles, y `acceso-por-rol.e2e-spec.ts` comprueba 401
  sin token y 403 para cada rol no permitido.
- Los datos del CLIENTE se filtran en un caso de uso con su `clienteId` (RN-07), no solo en el
  controlador.
- `GET /recibos/:codigo/verificacion` es del personal y del CLIENTE; el caso de uso aplica RN-07 y
  `LimitePorUsuarioGuard` pone el límite de 30 por minuto. `GET /mis-recibos/:id/imprimible` es solo
  del CLIENTE; `GET /cuotas` y `GET /pagos/:id`, solo del personal. Las rutas de S5 están descritas
  en `CLAUDE.md` («Verificación, recibos y cartera»).
- `GET/POST/PATCH /usuarios*` es solo ADMIN; desactivar, cambiar el rol y restablecer la contraseña
  cierran todas las sesiones con `cerrarTodas` (HU-04, D8). `aseguradoras` declara `@Roles` por
  handler: lectura para ADMIN y OPERADOR, escritura solo para ADMIN (D14).
- `GET/PUT /polizas/:id/cuotas` es del personal (ADMIN y OPERADOR); `GET /operadora/saldo`, solo
  del ADMIN (lo que es del administrador se oculta al operador, DESIGN.md).
- Rutas del S6: `importaciones` y `solicitudes-titular` declaran `@Roles('ADMIN', 'OPERADOR')` (las
  plantillas y la exportación incluidas); `POST /clientes/:id/cuenta` es solo ADMIN;
  `politica/aceptar` y `auth/me` admiten los tres roles con los guards de la cuenta; `mis-*` es del
  CLIENTE y aplica RN-07 en el caso de uso.
