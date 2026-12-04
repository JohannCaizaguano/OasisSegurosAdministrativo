# Sprint S6 — Portal del cliente, importación, cuentas y Claroscuro v2

- **Fechas:** 16/11/2026 – 27/11/2026 (tabla 6-1). El sprint **cerró el 27/11/2026**; la ejecución y
  la evidencia se completaron el 02 y 03/12/2026.
- **Horas de backlog:** 54 h (sección 8). El informe no reporta horas reales (D23).
- **Ramas:** `feat/sprint-s6-diseno-claroscuro-v2` (diseño) y `feat/sprint-s6-portal-importacion`
  (funcional, creada **desde la de diseño**). Sin push ni PR: los hace el autor.
- **Historias:** HU-05, HU-10, HU-15, HU-33, HU-34, HU-53, HT-12, HU-27, HU-29 y HU-39.
- **Ejecución:** sesión principal con `subagent-driven-development` y los agentes de área de
  `.opencode/agents/` (tabla 0.1 de los dos planes), con el modelo `deepseek-v4.1-flash`.

## 1. Objetivo

Cerrar el sprint funcional (cuentas de cliente, ficha, saldo, política de datos, importación de la
cartera, solicitudes del titular, correo, anulación de recibos y portal del cliente) y, en paralelo,
llevar la SPA al diseño final Claroscuro v2 con las ampliaciones aprobadas el 30/11 y el 02/12
(ADR-033 y ADR-034).

## 2. Entregables

| Área            | Entrega                                                                                                                                                                                                                                                  |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API             | Módulos `notificaciones`, `importaciones` y `titulares`; cuentas de cliente con contraseña temporal y guards de cambio y política; saldo y ficha; búsqueda normalizada; anulación con reversión; portal del cliente; `/indicadores` y `/mis-indicadores` |
| Base de datos   | Migraciones `portal_importacion_s6` y `anonimizacion_titular` (8 en total), seed idempotente con `Cliente.busqueda` y la política aceptada                                                                                                               |
| SPA             | Ficha de cliente y de póliza, detalle de pago y de recibo como páginas; vistas rápidas; cuenta y administración; importación; solicitudes del titular; portal del cliente; Claroscuro v2 completo (tokens, navegación, listas, movimiento)               |
| Documentación   | ADR-033 y ADR-034, `DESIGN.md` alineado, `CLAUDE.md`, `docs/despliegue.md`, README de módulos y del sprint; backlog v1.8 con cinco historias nuevas                                                                                                      |
| Infraestructura | Mailpit en `compose.dev.yaml`                                                                                                                                                                                                                            |

## 3. Criterios de aceptación y evidencia

| Criterio                                        | Evidencia                                                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| HU-05.1 una cuenta por cliente                  | `cuentas-cliente.e2e-spec.ts`; `crear-cuenta-cliente.use-case.spec.ts`                                     |
| HU-05.2 rol CLIENTE                             | `cuentas-cliente.e2e-spec.ts`                                                                              |
| HU-05.3 cambio en el primer ingreso             | `cambio-pendiente.guard.spec.ts`; `cuentas-cliente.e2e-spec.ts`; `portal.spec.ts`                          |
| HU-05.4 una sola cuenta (409)                   | `cuentas-cliente.e2e-spec.ts`                                                                              |
| HU-10.1–10.2 ficha con pólizas, pagos y recibos | `ClienteDetallePage.test.tsx`; `navegacion.spec.ts`; `diseno.spec.ts`                                      |
| HU-15.1–15.3 saldo                              | `prisma-polizas.repository.spec.ts`; `polizas.e2e-spec.ts`; `PolizaDetallePage.test.tsx`; `portal.spec.ts` |
| HU-33.1–33.3 política                           | `politica.e2e-spec.ts`; `PoliticaPage.test.tsx`; `portal.spec.ts`                                          |
| HU-34.1–34.6 importación                        | `importacion.e2e-spec.ts`; `fila-*.spec.ts`; `ImportarPage.test.tsx`; `importacion.spec.ts`                |
| HU-53.1–53.4 solicitudes y anonimización        | `solicitudes-titular.e2e-spec.ts`; `SolicitudesTitularPage.test.tsx`                                       |
| HT-12.1–12.4 correo                             | `nodemailer.adapter.spec.ts`; `notificaciones.processor.spec.ts`; plantillas; `env.schema.spec.ts`         |
| HU-27.1–27.4 anulación                          | `anulacion.e2e-spec.ts`; specs de anulación; `anulacion.spec.ts`                                           |
| HU-29.1–29.5 portal e IDOR                      | `portal-idor.e2e-spec.ts`; `portal.spec.ts`; páginas del portal                                            |
| HU-39.1–39.3 avisos de pago                     | `notificaciones.e2e-spec.ts`; specs de los casos de uso                                                    |
| HT-13 Claroscuro v2                             | `diseno.spec.ts` (33 pantallas, axe `wcag2a`/`wcag2aa`, foco, 360 px, 44 px)                               |

## 4. Definición de Terminado

| Comprobación                              | Resultado                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`          | OK                                                                                |
| `pnpm -r build`                           | OK                                                                                |
| `pnpm -r lint`                            | 0 errores (3 avisos previos de react-refresh en `router.tsx` y `main.tsx`)        |
| `pnpm format:check`                       | limpio                                                                            |
| `pnpm -r typecheck`                       | los cuatro paquetes, limpio                                                       |
| `pnpm deps:check` y `deps:check:negativo` | 0 violaciones                                                                     |
| `pnpm test`                               | API 89 suites / 478 pruebas; SPA 97 archivos / 877 pruebas                        |
| `pnpm test:e2e`                           | 24 suites / 316 pruebas                                                           |
| `pnpm --filter @oasis/web test:e2e`       | 78/78 (solo Chromium)                                                             |
| Docker Compose                            | PostgreSQL, Redis, nodo Hardhat y Mailpit arriba; migraciones y seed idempotentes |

## 5. Versiones exactas de las dependencias nuevas

| Paquete             | Versión                                                              | Motivo                                                          |
| ------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------- |
| `nodemailer`        | `^10.6.2`                                                            | HT-12 (D14, ADR-023)                                            |
| `@types/nodemailer` | `^8.0.2` (dev)                                                       | Tipos del adaptador SMTP                                        |
| `xlsx`              | `0.20.3` desde `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` | HU-34 (D20): la versión de npm tiene vulnerabilidades conocidas |
| `recharts`          | **retirada**                                                         | Sin uso y contraria al ADR-033 (gráficos propios en SVG y CSS)  |

## 6. Decisiones y discrepancias

Las decisiones D1–D25 del plan no se reabrieron. Además:

1. **ADR-034 (nuevo).** El detalle de cliente, póliza, pago y recibo pasa a **página propia**; la
   ventana modal queda para acciones cortas, formularios y vistas rápidas; toda página de detalle
   lleva Migas y «Volver». Cambia la «ventana modal» del ADR-031, que sigue vigente en lo demás.
2. **HU-30 adelantada.** `/indicadores` y `/mis-indicadores` entraron con el inicio de Claroscuro v2
   (ADR-033) aunque HU-30 era del S8. Con la replanificación del 04/12/2026, HU-30 pasa a una
   versión posterior: sus rutas quedan en la `v1.0.0`, pero la historia no se cierra contra sus
   criterios. Es el desvío de alcance más relevante del sprint.
3. **Backlog v1.8, no v1.6.** La tabla de cambios ya estaba en 1.7, así que la edición autorizada
   entró como 1.8: cinco historias nuevas de prioridad BAJA y sin sprint asignado (HU-54 dirección
   del cliente, HU-55 cargo del usuario, HU-56 estado de servicios y tareas programadas, HU-57
   búsqueda global de pólizas y recibos, HU-58 exportar listas). No se implementan; con la
   replanificación del 04/12/2026 pasan a una versión posterior.
4. **Contraseña temporal por correo.** La contraseña se devuelve una sola vez en la respuesta y
   viaja en el correo `cuenta-creada`; sin correo, `correoEnviado: false` y la SPA avisa de
   entregarla por otro medio (D1).
5. **Reversión del pago al anular.** El pago pasa a ANULADO, sus aplicaciones se revierten y las
   cuotas recuperan su estado; el invariante de ADR-020 cuenta solo aplicaciones no revertidas (D17,
   D18).
6. **Eliminación solo para el ADMIN.** Resolver una solicitud de ELIMINACION con el OPERADOR responde
   403 (D13), y la anonimización deja dos filas de bitácora (`RESOLVER` y `ANONIMIZAR`) porque
   `@Auditar` es estático.
7. **Días calendario.** El vencimiento de las solicitudes del titular son 10 días calendario (D12).
8. **Registro rápido del inicio.** Registra con `DEBITO_BANCARIO` y la cuota es informativa: el API
   aplica el pago a las cuotas al validar.
9. **Requisitos de contraseña.** La interfaz exige 12 caracteres con mayúscula, minúscula y número
   (`DESIGN.md`); el API sigue exigiendo 8. La interfaz es más estricta a propósito.
10. **Cuenta del cliente.** `/cuenta` es del personal (ADMIN y OPERADOR); el CLIENTE usa
    `/portal/cuenta`. Evita dos páginas de cuenta para el mismo rol.
11. **«Verificar recibo» deja de ser un destino** del riel y de la hoja «Más» (D2): el verificador
    vive en el detalle del recibo y en la URL del QR (`/recibos/verificar/:codigo`).
12. **Decisiones sin ADR propio.** D17 (anulación), D12/D13 (solicitudes y anonimización), D1/D2
    (contraseña temporal), D4 (política), D8 (búsqueda) y D19 (portal) quedan documentadas en este
    plan y en `CLAUDE.md`; no se creó un ADR por cada una.

## 7. Impedimentos y observaciones

- **Interrupciones de la sesión.** La ejecución se repartió en varias jornadas con cortes del
  entorno; un carril del API quedó a medias (10 pruebas rojas y 2 errores de tipos) y se cerró con un
  carril nuevo antes de seguir. El ledger conserva el detalle.
- **Docker se reinició dos veces** y se llevó por delante el nodo Hardhat: hubo que redesplegar el
  contrato (`pnpm dev:chain`) antes de las suites de anclaje. No es un defecto del código.
- **Pruebas intermitentes.** `FormularioPago.test.tsx`, `FormularioPoliza.test.tsx` y
  `PolizasPage.test.tsx` fallan a veces **bajo carga** y pasan en aislamiento; dejaron una corrida
  roja en la Definición de Terminado y la siguiente quedó verde. Es anterior al S6 y queda como
  deuda.
- **`verificar()` del contrato** no devuelve el `motivoHash` de la anulación: viaja en el evento
  `ReciboAnulado` y la prueba lo compara con la base.
- **La revisión final (T23)** no encontró defectos de producto: dos pruebas unitarias que el
  diff había eliminado (`ValidarPagoUseCase` y `CambiarContrasenaUseCase`), la falta de prueba de
  `AceptarPoliticaUseCase`, un `textarea` copiado en cuatro diálogos y dos detalles de estilo. Se
  restauraron y adaptaron las pruebas (API 478 → 497) y se creó `components/ui/textarea.tsx`
  (SPA 877 → 881), con siete mutaciones comprobadas para verificar que las pruebas nuevas fallan
  cuando deben.
- **Tres defectos reales** los destapó el e2e de diseño y los arreglaron sus dueños: desborde a
  360 px en Inicio, `<dl>` inválido en Mi cuenta y en la ficha, y paginación de 40 px en el portal.
  Además, la seed no escribía `Cliente.busqueda` y se corrigió.

## 8. Horas de backlog

| Historia  |  Horas |
| --------- | -----: |
| HU-05     |      4 |
| HU-10     |      4 |
| HU-15     |      4 |
| HU-33     |      3 |
| HU-34     |      9 |
| HU-53     |      4 |
| HT-12     |      6 |
| HU-27     |      8 |
| HU-29     |      9 |
| HU-39     |      3 |
| **Total** | **54** |

Las 54 h son del backlog (D23). El trabajo de Claroscuro v2 no suma horas (D23 del plan de diseño).

## 9. Deuda y fuera de alcance

| Deuda                                                                               | Destino                         |
| ----------------------------------------------------------------------------------- | ------------------------------- |
| Sesiones abiertas y segundo factor (HU-52)                                          | Versión posterior               |
| Recuperar contraseña por correo (HU-31) y bloqueo tras 5 intentos                   | S8                              |
| El API exige 8 caracteres de contraseña; la interfaz, 12                            | S8 (HU-31)                      |
| `enMora` en pólizas CANCELADA con cuotas vencidas                                   | S8                              |
| `GET /pagos` del personal: índice compuesto `(poliza_id, estado)` si la tabla crece | Sin sprint                      |
| `/mis-pagos/:id` y `/mis-recibos/:id` sin consumir en la SPA                        | Versión posterior (HU-30/HU-47) |
| Chunk de la SPA por encima del umbral de aviso                                      | Sin sprint                      |
| `LineaTiempoAnclaje` no se usa en la pestaña Anclaje (exige un recibo concreto)     | Versión posterior               |
| Tres pruebas de formularios intermitentes bajo carga                                | Sin sprint                      |
| Texto de la política v1.0 con «[a completar por Oasis]»                             | Autor/Oasis                     |
| HU-54 a HU-58 del backlog v1.8                                                      | Versión posterior               |
| Confirmación del Product Owner y aceptación en la revisión                          | Autor (pasa al S7)              |

Fuera de alcance: pago en línea con PayPhone (HU-48 y HU-49, retirados) y, desde la replanificación
del 04/12/2026, el PDF generado en el servidor (HU-41), los recordatorios de cuota (HU-40), la
exportación de pagos (HU-21) y los catálogos administrables (HU-46), que pasan a una versión
posterior.

## 10. Acciones del autor

- [ ] Contratar el VPS (OVHcloud VPS-1, tabla 8-1), el dominio o subdominio y su registro DNS A.
- [ ] Abrir la cuenta de Brevo y verificar el dominio remitente con SPF y DKIM.
- [ ] Abrir la cuenta de Backblaze B2 con un bucket privado.
- [ ] Confirmar con Oasis Seguros la política de tratamiento de datos v1.0 (si cambia, se publica
      como 1.1 y los clientes la aceptan de nuevo).
- [ ] Revisar las capturas del punto de control y dar el «aprobado».
- [ ] Push de las dos ramas y abrir los dos PR; aceptación del Product Owner en la revisión.

Estas acciones pasan al S7 (replanificación del 04/12/2026), junto con HT-15.1 y las pruebas
manuales de la sección 11. Sin el VPS y el dominio, el S7 queda bloqueado (R1): solo avanzan las
herramientas locales de HT-05, HT-06 y HT-10, y la evaluación se retrasa.

## 11. Pruebas manuales

| Prueba                                                             | Resultado                                                                               |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Importar el Excel real de Oasis                                    | ⏳ Pendiente: no hay archivo en el repositorio; se probó con las plantillas del sistema |
| Abrir los tres correos en Mailpit en vista móvil y de texto plano  | ✅ Revisados en las capturas del punto de control                                       |
| Lector de pantalla en la política y en el asistente de importación | ⏳ Pendiente del autor; axe y los nombres accesibles están cubiertos por Playwright     |
| Imprimir un recibo a PDF A4                                        | ⏳ Pendiente del autor (heredado del S5)                                                |

Las pruebas pendientes pasan al S7 (replanificación del 04/12/2026).

## 12. Cómo verificar

```bash
pnpm install --frozen-lockfile
pnpm -r build && pnpm -r lint && pnpm format:check && pnpm -r typecheck
pnpm deps:check && pnpm deps:check:negativo
pnpm test
docker.exe compose -f compose.dev.yaml up -d      # incluye Mailpit
pnpm dev:chain
pnpm --filter @oasis/api exec prisma migrate deploy
pnpm --filter @oasis/api seed
pnpm test:e2e
pnpm --filter @oasis/web test:e2e
```

Usuarios del seed: `admin@oasis.com` / `Admin.Oasis1`, `operador@oasis.com` / `Operador.Oasis1` y
`cliente@oasis.com` / `Cliente.Oasis1`. El portal del cliente está en `/portal` y la administración
en `/admin`. Las capturas del punto de control están en
`.superpowers/sdd/sprint-s6-plan/capturas/t25/` (no se versionan).

## 13. Trabajo de diseño (fuera del plan funcional)

El rediseño Claroscuro v2 se ejecutó en su propia rama con el plan
[`sprint-s6-diseno-plan.md`](sprint-s6-diseno-plan.md): D1 (tokens y botón), D2 (navegación, listas y
paginación), D3 (páginas de detalle, vistas rápidas, formularios y registro rápido) y D4 (cuenta,
administración, redirecciones y pie legal), más las ampliaciones del ADR-033 (inicio con indicadores,
barra inferior del personal, View Transitions y riel expandible). El cierre D6 se hizo junto con
T21–T26. No suma horas de backlog.
