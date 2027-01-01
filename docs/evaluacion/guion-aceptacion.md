# Guion de pruebas de aceptación con Oasis Seguros (HT-09)

- **Versión evaluada:** `v1.1.0` (entorno «Pruebas» en VPS-1)
- **Duración estimada de la sesión:** 2 horas (120 minutos)
- **Modalidad:** Presencial o videollamada con pantalla compartida
- **Participantes esperados:** Product Owner / Gerencia (`ADMIN`), personal operativo de Oasis Seguros (`OPERADOR`), cuenta de prueba de cliente (`CLIENTE`) y facilitador/desarrollador (toma notas en vivo sin manipular archivos con datos reales).
- **Precondiciones de la sesión:**
  1. Versión `v1.1.0` desplegada y verificada con `curl -I` y ZAP (`T18`).
  2. Datos reales iniciales de clientes, aseguradoras y pólizas importados por el personal `ADMIN` de Oasis (`T19`, D11), o datos de demostración acordados para acciones destructivas de prueba (anulación/desactivación), sin exponer datos personales en capturas ni documentos versionados.
  3. Aplicación autenticadora TOTP instalada en el dispositivo de quien opera el rol `ADMIN` (HU-52).
  4. Acceso al buzón de correo configurado para verificar notificaciones y enlaces de recuperación (HU-31, HU-39, HU-52).

---

## Agenda sugerida (120 minutos)

| Tramo         | Tiempo | Bloque                                                                  | Responsable en pantalla |
| ------------- | ------ | ----------------------------------------------------------------------- | ----------------------- |
| 00:00 – 00:10 | 10 min | Encuadre, verificación de accesos y reglas de registro de incidencias   | Facilitador             |
| 00:10 – 00:45 | 35 min | Jornada del **Administrador** (A1 – A6)                                 | Gerencia / `ADMIN`      |
| 00:45 – 01:30 | 45 min | Jornada del **Operador** (O1 – O7)                                      | Personal `OPERADOR`     |
| 01:30 – 01:50 | 20 min | Jornada del **Cliente** en el portal (C1 – C4)                          | Cuenta `CLIENTE` guiada |
| 01:50 – 02:00 | 10 min | Cierre de permisos cruzados, revisión de incidencias y lectura del acta | Todos                   |

---

## Instrucciones de registro durante la sesión

En cada paso, quien ejecuta la prueba realiza la tarea en su navegador y el facilitador marca exactamente uno de los tres resultados:

- **Aprobado:** el flujo completo funciona conforme al resultado esperado.
- **Con observación:** cumple la tarea principal, pero presenta un detalle menor de usabilidad, texto o flujo que no impide operar (se registra como severidad _Menor_ o _Mayor_).
- **Bloqueante:** impide completar una operación crítica, incumple una regla de negocio o expone un fallo de seguridad o datos (se registra para corrección en S8 si cabe en alcance).

---

## 1. Tareas del día — Rol Administrador (`ADMIN`)

### A1. Ingreso seguro y protección con segundo factor TOTP

- **Objetivo del día:** Iniciar sesión con contraseña robusta y activar o validar el segundo factor TOTP (HU-01, HU-52).
- **Pasos:**
  1. Abrir la pantalla `/login` e ingresar credenciales incorrectas una vez; luego ingresar con credenciales válidas de `ADMIN`.
  2. Si el segundo factor aún no está activo, seguir el asistente para escanear el código QR en la app autenticadora, ingresar el código TOTP de 6 dígitos y guardar los 10 códigos de recuperación mostrados una sola vez.
  3. Cerrar sesión, volver a iniciar sesión e ingresar el código TOTP vigente (y comprobar opcionalmente el uso de un código de recuperación en un segundo acceso o entorno controlado).
- **Resultado esperado:** El login erróneo muestra mensaje genérico sin revelar si falló correo o contraseña; sin TOTP activo no se permite operar; al activar/verificar TOTP se emite la sesión y llega aviso por correo del cambio de segundo factor.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### A2. Gestión del personal, cuentas de clientes y último ingreso

- **Objetivo del día:** Administrar accesos del equipo y cuentas de clientes (HU-04, HU-05, HU-60, HU-62, HU-52).
- **Pasos:**
  1. Ir a `/admin?pestana=usuarios` y crear un usuario de prueba con rol `OPERADOR` verificando que se exija contraseña robusta (≥ 12 caracteres y validación de fortaleza en español).
  2. En la lista de personal y en la pestaña de cuentas de clientes, revisar la columna de último ingreso (fecha/hora o «Nunca») y ordenar por ella.
  3. Desde `/clientes/:id` o la pestaña de cuentas de clientes, crear una cuenta para un cliente de prueba sin cuenta (verificando la contraseña temporal mostrada una vez), restablecer la contraseña de esa cuenta y probar desactivar y reactivar solo la cuenta.
- **Resultado esperado:** El correo duplicado se rechaza; las acciones registran su entrada en bitácora; al restablecer o desactivar la cuenta se cierran sus sesiones activas y el cliente no pierde su historial ni se desactiva como ficha. En cuentas nuevas o sin accesos previos figura «Nunca».
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### A3. Recuperación de contraseña olvidada y cierre por inactividad

- **Objetivo del día:** Verificar la autosuficiencia al olvidar la contraseña y la protección de equipos compartidos (HU-31, HU-32, HU-02).
- **Pasos:**
  1. En `/login`, abrir el enlace «¿Olvidó su contraseña?», enviar una solicitud primero con un correo inexistente y luego con un correo de usuario de prueba.
  2. Abrir el enlace recibido en el correo (`/restablecer#token=...`), establecer una nueva contraseña que cumpla la política y confirmar.
  3. Intentar reutilizar el mismo enlace una segunda vez; luego ingresar con la nueva contraseña y probar el botón «Cerrar sesión» y el botón Atrás del navegador.
- **Resultado esperado:** Ambos correos muestran exactamente el mismo mensaje neutro; el enlace funciona una sola vez (vence a los 30 min), cierra las sesiones previas y la URL no conserva el token; al cerrar sesión y volver atrás no se muestran datos protegidos. (El aviso de inactividad a los 29 min / cierre a los 30 min se valida por configuración o en una pestaña dejada en espera).
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### A4. Catálogo de aseguradoras y carga inicial de cartera

- **Objetivo del día:** Mantener el catálogo de aseguradoras y revisar cargas de cartera (HU-11, HU-34, HU-65).
- **Pasos:**
  1. En `/admin?pestana=aseguradoras`, revisar las aseguradoras vigentes, intentar registrar una aseguradora con un RUC ya existente y editar el nombre de una aseguradora de prueba.
  2. En `/importar`, descargar la plantilla de pólizas (.xlsx o .csv), verificar que no solicita columna `numero` y revisar el historial de cargas previas (incluyendo la carga de datos reales de `T19`).
- **Resultado esperado:** Un RUC duplicado se rechaza; las aseguradoras son solo datos de referencia sin cuenta; la importación de pólizas asigna automáticamente `POL-AAAA-NNNNN`.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### A5. Supervisión blockchain, reintento y anulación de recibo

- **Objetivo del día:** Controlar el saldo de POL de la cuenta operadora y gestionar excepciones de recibos (HU-42, HU-26, HU-27).
- **Pasos:**
  1. En el panel inicial (`/`), revisar la tarjeta de salud de anclaje y saldo POL de la cuenta operadora.
  2. Abrir un recibo de prueba en estado `ANCLADO` (`/recibos/:id`), ejecutar «Anular recibo» ingresando un motivo obligatorio (10–300 caracteres) y confirmar.
  3. Verificar el estado del recibo anulado y revisar que el saldo pendiente de la póliza asociada aumentó nuevamente. (Si hubiera un recibo `FALLIDO`, probar el botón «Reintentar» disponible solo para `ADMIN`).
- **Resultado esperado:** El saldo de POL se muestra sin exponer claves privadas; el recibo pasa a `ANULADO` sin borrarse, su pago asociado pasa a `ANULADO`, la anulación se refleja en el contrato y al verificarlo muestra resultado `Anulado`.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### A6. Auditoría y resolución de eliminación de datos personales (LOPDP)

- **Objetivo del día:** Consultar la bitácora y resolver solicitudes de derechos del titular (HU-45, HU-53).
- **Pasos:**
  1. En `/admin?pestana=bitacora`, filtrar por usuario, acción (`VALIDAR`, `ANULAR`, `IMPORTAR`, `RESTABLECER`) y rango de fechas; exportar CSV seguro.
  2. En `/solicitudes-titular`, revisar una solicitud de acceso (descargar exportación) y resolver una solicitud de `ELIMINACION` sobre un **cliente de prueba creado para la sesión** (nunca un cliente real de Oasis).
- **Resultado esperado:** La bitácora muestra actor (incluido «Sistema» para procesos automáticos), fecha e IP y no permite editar ni eliminar entradas; la eliminación anonimiza al titular (`ANON-...`), vacía contenido/sal de recibos sin borrar registros y deja verificación como `No encontrado`.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

---

## 2. Tareas del día — Rol Operador (`OPERADOR`)

### O1. Inicio de jornada, cambio de contraseña y alertas del panel

- **Objetivo del día:** Ingresar al sistema operativo, revisar pendientes del día y gestionar su propia contraseña (HU-01, HU-06, HU-52, HU-67).
- **Pasos:**
  1. Iniciar sesión con cuenta `OPERADOR` (sin TOTP requerido) y revisar que el menú oculta la sección `Admin.`.
  2. En `/cuenta`, probar el cambio de contraseña con una contraseña débil y luego con una robusta (≥ 12 caracteres y validación de fortaleza); confirmar recepción del correo de aviso.
  3. En el panel inicial (`/`), hacer clic en el indicador de pólizas por vencer en 30 días y en el de pagos por validar.
- **Resultado esperado:** El operador no ve funciones exclusivas de `ADMIN`; el cambio de contraseña exige la actual y avisa por correo; los accesos del panel navegan directamente a `/polizas?venceEnDias=30` y `/pagos?estado=REGISTRADO`.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### O2. Registro, búsqueda, edición y ficha de cliente

- **Objetivo del día:** Gestionar clientes de cartera y consultar su historial integral (HU-07, HU-08, HU-09, HU-10).
- **Pasos:**
  1. En `/clientes`, buscar por nombre parcial y por número de identificación (también usando `/` o `Ctrl+K` en el buscador global), y filtrar por activos/inactivos.
  2. Registrar un cliente de prueba validando el rechazo ante cédula/RUC inválido o duplicado.
  3. Abrir la ficha `/clientes/:id`, editar datos de contacto y comprobar que un cliente con pólizas no permite cambiar su identificación; probar desactivar y reactivar el cliente de prueba.
- **Resultado esperado:** Validación RN-11 activa; paginación de 20 en 20; ficha muestra datos, pólizas, pagos, notas internas y acceso directo a recibos; cliente inactivo no aparece al crear pólizas.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### O3. Emisión, plan de cuotas, edición y renovación de póliza

- **Objetivo del día:** Emitir una póliza nueva con cuotas y renovar una póliza próxima a vencer o vencida (HU-12, HU-13, HU-14, HU-35, HU-51, HU-65, HU-67, HU-68).
- **Pasos:**
  1. En `/polizas`, filtrar por cliente, aseguradora, estado y vencimiento (30/60 días) observando la columna de días restantes.
  2. Registrar una nueva póliza para el cliente de prueba eligiendo aseguradora, ramo, prima total, vigencia, cobertura y condiciones (hasta 2 000 caracteres); comprobar que el número se asigna automáticamente (`POL-AAAA-NNNNN`) y no es editable.
  3. En `/polizas/:id`, abrir «Cuotas» y definir un plan de 3 cuotas mensuales (verificando la validación si la suma no cuadra con la prima).
  4. Sobre una póliza de prueba por vencer o `VENCIDA`, ejecutar «Renovar póliza», verificar que precarga cliente, aseguradora, ramo y cobertura con la nueva vigencia sugerida a continuación de la anterior, guardar y comprobar el enlace recíproco entre póliza anterior y renovada.
  5. Probar el cambio de estado a `CANCELADA` sobre una póliza de prueba sin pagos válidos y confirmar que no permite registrar nuevos pagos.
- **Resultado esperado:** Numeración automática sin edición manual; suma de cuotas igual a prima total (RN-15); renovación genera póliza `VIGENTE` con nuevo `POL-AAAA-NNNNN` y vínculo visible en ambos detalles; póliza `CANCELADA` o `VENCIDA` bloquea nuevos pagos (RN-01).
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### O4. Seguimiento de cartera y morosidad

- **Objetivo del día:** Identificar cuotas por vencer y vencidas para gestión de cobranza (HU-38, HU-37, HU-66, HU-15).
- **Pasos:**
  1. Abrir `/cartera` y alternar las vistas `Por vencer` (próximos 7 días), `Vencidas` y `Todas`.
  2. Filtrar por cliente, aseguradora y rango de fechas, y comprobar las columnas de cliente, póliza, número de cuota, valor pendiente y días de atraso.
- **Resultado esperado:** Solo aparecen cuotas no pagadas de pólizas `VIGENTE`; pólizas con cuotas vencidas muestran estado en mora en su detalle.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### O5. Registro manual de pago, validación, rechazo y aplicación a cuotas

- **Objetivo del día:** Registrar cobros individuales, validar/rechazar y confirmar emisión de recibo y notificación (HU-16, HU-18, HU-19, HU-20, HU-36, HU-39, HU-71).
- **Pasos:**
  1. En `/pagos`, registrar un pago `REGISTRADO` con método Débito bancario sobre la póliza de prueba (comprobar rechazo si el monto supera el saldo pendiente RN-02).
  2. Registrar un segundo pago de prueba y rechazarlo indicando motivo obligatorio; comprobar que no emite recibo.
  3. Validar el primer pago desde el listado (≤ 3 acciones con confirmación) y verificar en `/polizas/:id` y `/pagos/:id` que se aplicó a las cuotas en orden de vencimiento (`PARCIAL` / `PAGADA`), actualizó el saldo pendiente y encoló el correo al cliente.
  4. Seleccionar dos o más pagos `REGISTRADO` de prueba y ejecutar «Validar seleccionados» (HU-71), revisando el resumen de `validados` y `fallidos`.
- **Resultado esperado:** `REGISTRADO` → `VALIDADO` o `RECHAZADO` (estados finales); referencia duplicada en misma póliza rechazada (RN-22); saldo descontado al instante y un recibo único por pago validado (RN-04).
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### O6. Carga masiva de pagos notificados por la aseguradora

- **Objetivo del día:** Procesar un archivo de notificación de cobros enviado por una aseguradora (HU-50).
- **Pasos:**
  1. Desde `/pagos` (botón «Cargar notificación») o el flujo de importación de pagos de aseguradora, seleccionar la aseguradora y descargar la plantilla (.xlsx o .csv) con columnas `identificacionCliente, ramo, fechaCobro, monto, referencia`.
  2. Cargar un archivo de prueba preparado que contenga: (a) filas válidas, (b) una fila con póliza de otra aseguradora (RN-23) o vencida (RN-01), (c) una referencia ya registrada (RN-22) o monto acumulado superior al saldo (RN-02) y, si aplica al caso de prueba, (d) un cliente con dos pólizas del mismo ramo para elegir cuál corresponde.
  3. Revisar la vista previa con errores por fila, resolver ambigüedad si la hay y confirmar la carga.
  4. En el resumen posterior, ejecutar la acción «Validar los N pagos» con una sola confirmación y revisar el resultado `{ validados, fallidos }` y su registro en bitácora.
- **Resultado esperado:** Solo se registran las filas válidas como `REGISTRADO` con método Débito bancario; las inválidas muestran su motivo exacto por fila; la validación en bloque no detiene pagos válidos si uno falla y deja trazabilidad en bitácora (`IMPORTAR` y `VALIDAR_CARGA`).
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### O7. Consulta de recibos, anclaje en Polygon, impresión y solicitudes de titular

- **Objetivo del día:** Confirmar evidencia blockchain y emitir comprobante imprimible con QR (HU-22, HU-23, HU-24, HU-25, HU-28, HU-53).
- **Pasos:**
  1. En `/recibos` y `/recibos/:id`, observar la transición automática del estado de anclaje hasta `ANCLADO`, revisar `txHash` y abrir el enlace al explorador `amoy.polygonscan.com`.
  2. Abrir «Imprimir recibo» (`/recibos/:id/imprimir`), verificar vista previa de impresión (sin menú ni botones) y escanear o navegar a `/recibos/verificar/:codigo`.
  3. En `/solicitudes-titular`, registrar una solicitud de `ACCESO` o `RECTIFICACION` para el cliente de prueba y verificar que calcula vencimiento a 10 días y destaca las próximas a vencer.
- **Resultado esperado:** La respuesta de validación no bloqueó mientras se anclaba; el estado se actualiza automáticamente; el recibo impreso no expone sal ni datos internos; el verificador confirma estado `Auténtico`.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

---

## 3. Tareas del día — Rol Cliente (`CLIENTE`)

### C1. Primer ingreso, cambio obligatorio y aceptación de política de datos

- **Objetivo del día:** Activar el acceso del cliente cumpliendo requisitos de seguridad y privacidad (HU-05, HU-33, HU-01).
- **Pasos:**
  1. Iniciar sesión con la cuenta de cliente de prueba y su contraseña temporal.
  2. Completar el cambio obligatorio de contraseña en `/cambiar-contrasena`.
  3. Leer y aceptar la política de tratamiento de datos en `/politica`.
- **Resultado esperado:** El portal no permite navegar a `/portal` hasta completar ambos pasos; la aceptación queda registrada con fecha, hora y versión de la política.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### C2. Consulta de pólizas, pagos y notificaciones recibidas

- **Objetivo del día:** Revisar situación de pólizas, cuotas y detalle de pagos propios (HU-29, HU-15, HU-19, HU-39).
- **Pasos:**
  1. En `/portal`, `/portal/polizas` y `/portal/polizas/:id`, revisar vigencia, cobertura, saldo pendiente y estado de cuotas.
  2. En `/portal/pagos` y `/portal/pagos/:id`, revisar pagos validados y pagos rechazados (confirmando que se ve el motivo de rechazo y no notas internas del operador).
  3. Revisar en el correo del cliente de prueba los avisos recibidos de pago validado (con enlace) y pago rechazado (con motivo).
- **Resultado esperado:** Datos claros sin tecnicismos innecesarios; saldo actualizado; aislamiento estricto de los datos propios.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### C3. Impresión y verificación de recibo propio vs. recibo ajeno

- **Objetivo del día:** Obtener comprobante imprimible y validar autenticidad con código QR (HU-25, HU-28, HU-03, RN-07).
- **Pasos:**
  1. Desde `/portal/recibos` abrir el recibo imprimible (`/portal/recibos/:id`), verificar póliza, monto, fecha, código y QR.
  2. Navegar a `/recibos/verificar/:codigo` con el código propio y luego probar con el código de un recibo perteneciente a otro cliente (o intentar abrir `/portal/polizas/<id-ajeno>`).
- **Resultado esperado:** El recibo propio verifica como `Auténtico`; un recibo ajeno responde exactamente igual que un código inexistente (`No encontrado`) y omite `hashOnchain` y `contractAddress`; la URL de una póliza ajena responde 404.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

### C4. Autoservicio de cuenta, recuperación de contraseña y cierre de sesión

- **Objetivo del día:** Gestionar datos propios, recuperar contraseña y cerrar sesión de forma segura (HU-31, HU-02, HT-09).
- **Pasos:**
  1. En `/portal/cuenta`, actualizar datos de contacto permitidos y probar el cierre de sesión.
  2. Probar la visualización del portal y del verificador en ancho móvil (360 px o teléfono real) con barra inferior de navegación.
- **Resultado esperado:** El portal funciona sin desbordes horizontales en móvil; al cerrar sesión no quedan datos visibles al retroceder.
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

---

## 4. Cierre transversal — Seguridad de acceso y navegadores (HT-08, HT-09)

- **Pasos:**
  1. Con la sesión `CLIENTE` activa, intentar acceder por URL a `/admin`, `/pagos` o `/clientes`.
  2. Sin sesión activa, intentar acceder directamente a `/recibos/verificar/<codigo>` y comprobar que redirige a `/login` y tras ingresar vuelve a la verificación.
  3. Confirmar en el reporte previo de CI / Playwright que el flujo principal ejecutó en **Chromium, Firefox y WebKit** (y en el navegador de escritorio usado por el personal de Oasis).
- **Resultado esperado:** El cliente recibe bloqueo de acceso (403/redirección) fuera del portal; no hay verificación anónima sin sesión (`ADR-015`).
- **Resultado:** `[ ] Aprobado` `[ ] Con observación` `[ ] Bloqueante` — **Incidencia / Notas:** ________________________

---

## 5. Plantilla del acta de aceptación (D10)

> Al finalizar la sesión (`T21`), copiar esta plantilla con los datos registrados en vivo al archivo `docs/evaluacion/acta-aceptacion-2026-12-18.md`. No incluir datos personales de clientes reales de Oasis Seguros.

```markdown
# Acta de pruebas de aceptación — SRPP Oasis Seguros (HT-09)

- **Fecha:** [AAAA-MM-DD]
- **Hora de inicio y cierre:** [HH:MM – HH:MM (America/Guayaquil)]
- **Modalidad:** [Presencial / Videollamada con pantalla compartida]
- **Entorno y versión evaluada:** VPS-1 (`https://<dominio>`) · versión `v1.1.0`

## 1. Asistentes

| Rol en el proyecto / cargo         | Organización  | Participación                                         |
| ---------------------------------- | ------------- | ----------------------------------------------------- |
| Product Owner / Gerencia (`ADMIN`) | Oasis Seguros | Ejecución de bloques A1–A6 y decisión de aceptación   |
| Personal operativo (`OPERADOR`)    | Oasis Seguros | Ejecución de bloques O1–O7                            |
| Facilitador / Equipo de desarrollo | ESPOCH        | Guía de sesión y registro de resultados e incidencias |

## 2. Resumen de resultados

| Bloque / Rol                    | Pasos evaluados | Aprobados | Con observación | Bloqueantes | Resultado por paso                                                  |
| ------------------------------- | --------------: | --------: | --------------: | ----------: | ------------------------------------------------------------------- |
| Administrador (A1–A6)           |               6 |       [ ] |             [ ] |         [ ] | A1: [ ] · A2: [ ] · A3: [ ] · A4: [ ] · A5: [ ] · A6: [ ]           |
| Operador (O1–O7)                |               7 |       [ ] |             [ ] |         [ ] | O1: [ ] · O2: [ ] · O3: [ ] · O4: [ ] · O5: [ ] · O6: [ ] · O7: [ ] |
| Cliente (C1–C4)                 |               4 |       [ ] |             [ ] |         [ ] | C1: [ ] · C2: [ ] · C3: [ ] · C4: [ ]                               |
| Control transversal (Sección 4) |               1 |       [ ] |             [ ] |         [ ] | T: [ ]                                                              |
| **Total**                       |          **18** |   **[ ]** |         **[ ]** |     **[ ]** |                                                                     |

- **Conteo de importación inicial de datos reales (`T19`, sin PII):**
  - Aseguradoras activas: [N] · Clientes importados: [N] (con error: [N]) · Pólizas importadas: [N] (con error: [N]).

## 3. Incidencias con severidad

| ID     | Bloque   | Descripción de la incidencia                | Historia / Módulo           | Severidad                    | Destino                                               |
| ------ | -------- | ------------------------------------------- | --------------------------- | ---------------------------- | ----------------------------------------------------- |
| INC-01 | [ej. O6] | [Descripción objetiva sin datos personales] | [ej. HU-50 / importaciones] | [Bloqueante / Mayor / Menor] | [Corregida en S8 (`T22`) / Sin asignación documental] |

> Toda incidencia **Bloqueante** se corrige en `T22` con prueba automatizada de regresión antes del paso a producción. Las incidencias **Mayores** o **Menores** y cualquier solicitud nueva quedan registradas en `docs/evaluacion/incidencias-aceptacion.md` sin asignación documental hasta decisión del Product Owner.

## 4. Resolución de aceptación

- **Dictamen de la sesión:** `[ ] Aceptado` · `[ ] Aceptado con observaciones (sin bloqueantes)` · `[ ] Pendiente de corrección de bloqueantes`

## 5. Firmas

| Por Oasis Seguros (Product Owner / Gerencia) | Por el equipo de desarrollo (ESPOCH) |
| -------------------------------------------- | ------------------------------------ |
| Nombre: ____________________________         | Nombre: ____________________________ |
| Cargo: _____________________________         | Rol: Desarrollador SRPP              |
| Firma: _____________________________         | Firma: _____________________________ |
```
