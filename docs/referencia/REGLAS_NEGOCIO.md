# Reglas de negocio e identificadores heredados de la ERS — SRPP

> Versión 1.0 (24/11/2026). Con Scrum, el Product Backlog y sus historias de usuario son el documento de requisitos del SRPP (ver `PRODUCT_BACKLOG.md`), y la Especificación de Requisitos de Software (ERS v1.9) se retiró. Este archivo conserva las **reglas de negocio** (RN-xx), que siguen vigentes y se citan en el código, y traduce los identificadores **RF-xx** y **RNF-xx** que aún aparecen en el repositorio a las historias y a los escenarios de calidad que los reemplazan. No se crean identificadores RF ni RNF nuevos.

## 1. Reglas de negocio

Las reglas se aplican en la capa de dominio del backend y rigen para todas las interfaces del sistema. RN-19 a RN-21 (pago en línea) se retiraron en la ERS v1.4 y no se reutilizan.

| ID | Regla | Historias |
|---|---|---|
| RN-01 | Un pago solo puede registrarse sobre una póliza en estado VIGENTE | HU-16, HU-17, HU-50 |
| RN-02 | El monto de un pago es mayor que cero y no supera el saldo pendiente de la póliza | HU-15, HU-16, HU-17, HU-50 |
| RN-03 | Solo un pago REGISTRADO puede validarse o rechazarse; VALIDADO y RECHAZADO son estados finales | HU-18, HU-19 |
| RN-04 | Cada pago validado genera exactamente un recibo | HU-18, HU-22 |
| RN-05 | Un recibo anclado no se modifica ni se elimina; solo puede anularse, y la anulación también queda en la cadena | HU-27 |
| RN-06 | En la blockchain solo se registran un identificador opaco y un hash con sal, nunca datos personales | HU-22, HU-23, HU-28 |
| RN-07 | Un cliente solo accede a sus propias pólizas, pagos y recibos, incluida su verificación | HU-17, HU-28, HU-29 |
| RN-08 | Un pago reportado por un cliente con comprobante o cargado desde la notificación de una aseguradora queda REGISTRADO hasta que el personal lo valide | HU-17, HU-18, HU-50 |
| RN-09 | Clientes, pólizas y pagos con historial no se eliminan; se desactivan o cambian de estado | HU-08, HU-13 |
| RN-10 | Los montos se expresan en USD con dos decimales | HU-12, HU-16 |
| RN-11 | La identificación es válida según su tipo: cédula de 10 dígitos con dígito verificador, RUC de 13 dígitos, pasaporte alfanumérico | HU-07 |
| RN-12 | El código de verificación del recibo es aleatorio, de al menos 10 caracteres, y no revela información del pago | HU-22, HU-28 |
| RN-13 | Un pago validado se aplica a las cuotas pendientes en orden de vencimiento; el excedente de una cuota pasa a la siguiente | HU-36 |
| RN-14 | Una cuota pasa a VENCIDA al día siguiente de su fecha de vencimiento si no está pagada en su totalidad | HU-37 |
| RN-15 | La suma de las cuotas de una póliza es igual a su prima total | HU-35 |
| RN-16 | Una póliza con al menos una cuota vencida se considera en mora | HU-38, HU-44 |
| RN-17 | Los registros de la bitácora de auditoría no se modifican ni se eliminan | HU-45 |
| RN-18 | El cliente debe aceptar la política de tratamiento de datos antes de usar el portal | HU-33 |
| RN-22 | Un pago notificado se identifica por la póliza y la referencia de la notificación; una referencia ya registrada para la misma póliza no genera un segundo pago | HU-50 |
| RN-23 | En la carga de una notificación solo se aceptan pólizas de la aseguradora que la emitió | HU-50 |

## 2. Requisitos funcionales heredados (RF-xx)

Cada RF quedó cubierto por las historias indicadas; los criterios de aceptación de esas historias son la referencia vigente.

| ID | Requisito (ERS v1.9) | Historias |
|---|---|---|
| RF-01 | Permitir iniciar sesión con correo y contraseña | HU-01 |
| RF-02 | Permitir cerrar sesión e invalidar el token de renovación | HU-02 |
| RF-03 | Renovar la sesión de forma automática mientras el token de renovación sea válido | HU-01 |
| RF-04 | Restringir cada función según el rol ADMIN, OPERADOR o CLIENTE | HU-03 |
| RF-05 | Permitir al ADMIN crear, editar y desactivar usuarios del personal | HU-04 |
| RF-06 | Permitir crear una cuenta CLIENTE vinculada a un cliente registrado | HU-05 |
| RF-07 | Permitir a cada usuario cambiar su contraseña | HU-06 |
| RF-36 | Permitir recuperar la contraseña mediante un enlace enviado al correo, de un solo uso y válido 30 minutos | HU-31 |
| RF-37 | Cerrar la sesión tras 30 minutos de inactividad, con aviso previo | HU-32 |
| RF-38 | Solicitar al cliente la aceptación de la política de tratamiento de datos en su primer ingreso y registrar la aceptación | HU-33 |
| RF-58 | Exigir al personal contraseñas de al menos 12 caracteres, un segundo factor TOTP para el rol ADMIN y avisar por correo los cambios de contraseña, rol o segundo factor | HU-52 |
| RF-08 | Registrar clientes con tipo y número de identificación, nombres o razón social y datos de contacto | HU-07 |
| RF-09 | Editar y desactivar clientes, sin eliminar los que tienen pólizas | HU-08 |
| RF-10 | Listar y buscar clientes por identificación o nombre, con paginación | HU-09 |
| RF-11 | Mostrar la ficha del cliente con sus pólizas y pagos | HU-10 |
| RF-39 | Importar clientes y pólizas desde un archivo Excel o CSV, con vista previa y reporte de errores por fila | HU-34 |
| RF-52 | Permitir al cliente actualizar su correo y teléfono de contacto | HU-47 |
| RF-59 | Registrar y resolver las solicitudes de acceso, rectificación y eliminación de los titulares de datos, con un plazo de 10 días | HU-53 |
| RF-12 | Registrar aseguradoras con nombre y RUC | HU-11 |
| RF-13 | Registrar pólizas con número, cliente, aseguradora, ramo, prima total y vigencia | HU-12 |
| RF-14 | Editar pólizas y cambiar su estado (vigente, vencida, cancelada) | HU-13 |
| RF-15 | Listar y filtrar pólizas por cliente, aseguradora y estado | HU-14 |
| RF-16 | Mostrar el saldo pendiente de cada póliza (prima total menos pagos validados) | HU-15 |
| RF-51 | Administrar los catálogos de ramos de seguro y métodos de pago | HU-46 |
| RF-57 | Registrar en la póliza la cobertura contratada y sus condiciones | HU-51 |
| RF-40 | Definir el plan de cuotas de una póliza: número de cuotas, valor y fecha de vencimiento de cada una | HU-35 |
| RF-41 | Aplicar cada pago validado a las cuotas pendientes en orden de vencimiento | HU-36 |
| RF-42 | Marcar como VENCIDA, mediante una tarea diaria, la cuota no pagada cuya fecha de vencimiento ya pasó | HU-37 |
| RF-43 | Listar las cuotas por vencer en los próximos 7 días y las cuotas vencidas, con filtros | HU-38 |
| RF-45 | Enviar al cliente un recordatorio por correo 5 días antes del vencimiento de cada cuota pendiente | HU-40 |
| RF-17 | Permitir al personal registrar un pago con póliza, monto, fecha, método (incluido el débito bancario) y referencia | HU-16 |
| RF-18 | Permitir al cliente reportar, adjuntando el comprobante (PDF, JPG o PNG de hasta 5 MB), un pago realizado por un medio distinto del débito bancario | HU-17 |
| RF-19 | Permitir al OPERADOR o ADMIN validar un pago registrado | HU-18 |
| RF-20 | Permitir rechazar un pago indicando el motivo | HU-19 |
| RF-21 | Listar pagos con filtros por estado, fechas, póliza y cliente, con paginación | HU-20 |
| RF-22 | Permitir al cliente consultar sus pagos y el estado de cada uno | HU-29 |
| RF-23 | Exportar el listado filtrado de pagos a CSV | HU-21 |
| RF-24 | Registrar quién validó o rechazó cada pago y cuándo | HU-18, HU-19 |
| RF-44 | Notificar por correo al cliente la validación de su pago (con enlace al recibo) o su rechazo (con el motivo) | HU-39 |
| RF-56 | Registrar en lote los pagos notificados por una aseguradora a partir de un archivo Excel o CSV, con vista previa, reporte de errores por fila y sin duplicar pagos ya registrados | HU-50 |
| RF-25 | Generar, al validar un pago, un recibo con código de verificación único y hash con sal | HU-22 |
| RF-26 | Anclar el hash del recibo en el contrato de forma asíncrona, sin bloquear la respuesta al usuario | HU-23 |
| RF-27 | Reintentar el anclaje de forma automática ante fallos, hasta 5 intentos con espera creciente | HU-23 |
| RF-28 | Reencolar de forma automática los recibos pendientes que no se procesaron | HU-23 |
| RF-29 | Mostrar el estado de anclaje del recibo, su txHash y el enlace al explorador | HU-24 |
| RF-30 | Mostrar el recibo en un formato imprimible con código QR de verificación | HU-25 |
| RF-31 | Permitir al ADMIN reintentar de forma manual un recibo fallido | HU-26 |
| RF-32 | Permitir al ADMIN anular un recibo con motivo, registrando la anulación en la cadena | HU-27 |
| RF-46 | Descargar el recibo en PDF con código QR y la identidad visual de Oasis Seguros | HU-41 |
| RF-47 | Mostrar al ADMIN el saldo de POL de la cuenta operadora y alertar cuando sea menor al umbral configurado | HU-42 |
| RF-33 | Permitir al usuario autenticado verificar un recibo con su código o QR e indicar si es auténtico, su fecha de anclaje y el enlace al explorador; el cliente solo verifica sus propios recibos | HU-28 |
| RF-34 | Recalcular el hash desde la base de datos y compararlo con el del contrato; si difieren, indicar "no coincide" | HU-28 |
| RF-35 | Mostrar un panel con pagos por validar, pagos validados del mes, cuotas vencidas y recibos anclados y fallidos | HU-30 |
| RF-48 | Generar el reporte de pagos validados por aseguradora y periodo (conciliación), exportable a CSV y PDF | HU-43 |
| RF-49 | Generar el reporte de cartera vencida por cliente y aseguradora, exportable a CSV y PDF | HU-44 |
| RF-50 | Registrar en una bitácora las acciones de creación, modificación, validación, rechazo, anulación, inicio de sesión e importación, y permitir su consulta al ADMIN | HU-45 |

## 3. Requisitos no funcionales heredados (RNF-xx)

Los requisitos no funcionales se expresan ahora como escenarios de calidad (EC-xx) en `ARQUITECTURA.md` y, los de eficiencia de desempeño, con las medidas de ISO/IEC 25023:2016 de la HT-10. Los umbrales de disco (PRu-3-G ≤ 0,70, antes RNF-44) y de gas (≤ 100 000 por registro, antes RNF-07) se conservan como acuerdo con el Product Owner y criterio de aceptación de la HT-02.

| ID | Requisito (ERS v1.9) | Escenario o medida vigente | Historias |
|---|---|---|---|
| RNF-01 | Los listados y consultas responden con rapidez bajo carga | EC-01 | HT-10 |
| RNF-02 | El registro de pólizas y pagos y la validación de un pago responden sin esperar a la blockchain | EC-02 | HT-10 |
| RNF-03 | El recibo queda anclado poco después de validar el pago | EC-03 | HT-10 |
| RNF-04 | El API atiende completa la carga ofrecida | PTb-5-G (HT-10) | HT-10 |
| RNF-05 | El sistema no satura el procesador del servidor | EC-09 | HT-07, HT-10 |
| RNF-06 | El sistema usa la memoria del servidor con margen | EC-09 | HT-07, HT-10 |
| RNF-44 | El sistema no satura el disco del servidor | PRu-3-G ≤ 0,70 (HT-10) | HT-10 |
| RNF-07 | Cada registro en la cadena consume poco gas | Gas ≤ 100 000 (HT-02) | HT-02 |
| RNF-08 | El sistema atiende a los usuarios concurrentes previstos | Fuera de la evaluación | — |
| RNF-09 | Las contraseñas se almacenan con argon2, nunca en texto plano | — | HT-08 |
| RNF-10 | En producción toda comunicación usa HTTPS | — | HT-06, HT-08 |
| RNF-11 | La clave privada de firma existe solo en el worker y fuera del repositorio | EC-06 | HT-15, HT-05, HT-08 |
| RNF-12 | El inicio de sesión admite 5 intentos por minuto por IP y la verificación de recibos 30 por usuario | — | HT-08 |
| RNF-13 | Cada validación, rechazo y anulación registra usuario y fecha | — | HT-08 |
| RNF-14 | El contrato no presenta hallazgos de severidad alta en Slither | — | HT-02 |
| RNF-15 | Ningún pago validado queda sin anclar tras una caída del worker o del RPC | EC-04 | — |
| RNF-16 | La base de datos se respalda a diario y la restauración está probada | — | HT-06 |
| RNF-17 | El dominio no depende de frameworks ni de infraestructura | — | HT-03 |
| RNF-18 | Cobertura de pruebas ≥ 90 % en el contrato y ≥ 70 % en dominio y casos de uso | Definición de terminado (contrato ≥ 90 %) | — |
| RNF-19 | Cambiar de red EVM solo requiere modificar la configuración | EC-08 | — |
| RNF-20 | La interfaz está en español y se adapta desde 360 px de ancho | — | HT-04, HT-13 |
| RNF-21 | Validar un pago toma como máximo tres acciones desde el listado | — | HU-18 (criterio 4) |
| RNF-22 | El sistema completo se despliega con Docker Compose en un servidor de 4 vCPU y 8 GB | — | HT-05 |
| RNF-23 | La aplicación funciona en las dos últimas versiones de Chrome, Firefox, Edge y Safari | — | HT-09 |
| RNF-24 | Disponibilidad mensual ≥ 99 % en horario laboral (lunes a viernes, 08:00 a 18:00) | — | — |
| RNF-25 | Los correos se envían de forma asíncrona en un máximo de 2 minutos tras el evento | — | HT-12 |
| RNF-26 | Las pantallas principales cumplen contraste y navegación por teclado según WCAG 2.1 nivel AA | — | HT-13 |
| RNF-27 | La bitácora de auditoría se conserva al menos 1 año y no se modifica desde la aplicación | — | HU-45 |
| RNF-28 | La importación procesa 1 000 filas en un máximo de 60 segundos | — | HU-34 |
| RNF-29 | El enlace de recuperación de contraseña es de un solo uso y vence a los 30 minutos | — | HU-31 |
| RNF-32 | Ninguna dependencia de producción ni imagen de contenedor tiene vulnerabilidades conocidas de severidad alta o crítica | — | HT-14, HT-05 |
| RNF-33 | Ningún secreto se encuentra en el repositorio ni en su historial | EC-13 | HT-14 |
| RNF-34 | El código del API y de la SPA no presenta hallazgos de severidad alta en el análisis estático de seguridad | — | HT-14 |
| RNF-35 | El escaneo dinámico del sistema desplegado no reporta alertas de riesgo alto ni medio | — | HT-08 |
| RNF-36 | Un usuario solo accede a los recursos propios o permitidos por su rol, aunque altere los identificadores de la solicitud | EC-10, EC-12 | HU-29, HT-08 |
| RNF-37 | Los archivos que ingresan se validan por su contenido y tamaño, y los que se exportan no ejecutan fórmulas | — | HU-34, HU-17, HU-21 |
| RNF-38 | Los eventos de seguridad se registran sin datos personales ni secretos y generan alertas ante picos | — | HT-07 |
| RNF-39 | Los respaldos se cifran, se guardan fuera del servidor y su restauración se prueba | — | HT-06 |
| RNF-40 | Los contenedores corren sin privilegios y la base de datos usa usuarios de mínimo privilegio | — | HT-05 |
| RNF-41 | El rol ADMIN usa un segundo factor y las contraseñas del personal tienen al menos 12 caracteres y una puntuación zxcvbn de 3 o más | — | HU-52 |
| RNF-42 | La administración del contrato usa una cuenta distinta de la operadora y la rotación de claves está probada | EC-14 | HT-15 |
| RNF-43 | Las vulneraciones de datos personales se notifican a la Superintendencia en un máximo de 5 días y las solicitudes de los titulares se atienden en 10 días | — | HT-16, HU-53 |
