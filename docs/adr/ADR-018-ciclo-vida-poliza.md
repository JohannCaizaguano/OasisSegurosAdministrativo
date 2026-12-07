# ADR-018 · Ciclo de vida de la póliza

- **Estado**: aceptado
- **Fecha**: 2026-10
- **Sprint**: S3; ampliada en S7 y S8

## Contexto

HU-12 a HU-14 cambian el ciclo de vida de la póliza: el registro deja de aceptar un `estado`
entrante y un ramo por texto libre, la renovación no estaba definida y `DELETE /polizas/:id` deja
de tener sentido con RN-09. S4–S5 (cuotas, pagos y saldo) heredan estas reglas, así que deben
quedar escritas antes de tocar el API.

## Decisión

- **Registro (HU-12).** `POST /polizas` no acepta `estado`: toda póliza nace **VIGENTE**. El ramo
  llega como `ramoId` del catálogo (`GET /ramos`), no como texto libre. `fechaFin` debe ser
  estrictamente posterior a `fechaInicio` y `primaTotal` mayor que cero con hasta dos decimales
  (RN-10). Desde HU-65 el número lo asigna el sistema con formato `POL-AAAA-NNNNN` y no se acepta en
  la creación ni en la edición; las pólizas existentes conservan el suyo. Cliente inactivo → 422
  `CLIENTE_INACTIVO`; ramo inexistente o inactivo → 422 `RAMO_INVALIDO` (errores con `details:
{ campo, motivo }`).
- **Edición (HU-13).** `PATCH /polizas/:id` solo sobre una póliza VIGENTE (si no → 422
  `POLIZA_NO_VIGENTE`), y solo de `aseguradoraId`, `ramoId`, `primaTotal`, `fechaInicio` y `fechaFin`; el número
  generado por HU-65 no es editable. El esquema rechaza `clienteId` y `estado`: mover una póliza con pagos o recibos a
  otro cliente rompe la trazabilidad. La prima no cambia si hay pagos VALIDADOS → 422
  `PRIMA_CON_PAGOS_VALIDADOS`; si llega una sola fecha, se compara con la guardada.
- **Estados (HU-13).** `POST /polizas/:id/estado` con `{ estado: 'VENCIDA' | 'CANCELADA' }`: solo
  desde VIGENTE y ambos destinos son **terminales**, sin vuelta atrás. Se audita como
  `CAMBIAR_ESTADO`, con el estado nuevo en el detalle. HU-66 añade el vencimiento automático diario
  por `fechaFin`, en zona horaria de Guayaquil e idempotente.
- **Sin borrado.** Se retira `DELETE /polizas/:id` (caso de uso y método del repositorio): una
  póliza no se elimina, se CANCELA (RN-09).
- **RN-01.** Una póliza que no está VIGENTE o cuya `fechaFin` ya pasó no admite registrar ni validar
  pagos, aunque la tarea de vencimiento todavía no haya corrido: el caso de uso responde 422
  `POLIZA_NO_VIGENTE` (404 si no existe) antes de resolver el método de pago.
- **Renovación (HU-68).** Renovar registra una póliza nueva con número asignado por el sistema y datos
  copiados de la anterior; guarda `polizaAnteriorId` y el enlace recíproco en el detalle. La vencida no
  se reactiva.

## Alternativas descartadas

- **VENCIDA → VIGENTE para renovar:** reescribiría el historial de una póliza cuyos pagos y
  recibos ya están anclados; una póliza nueva deja la trazabilidad intacta.
- **Borrar pólizas sin pagos:** RN-09 prohíbe el borrado; CANCELADA cubre el error de registro y
  conserva el número consumido.
- **Un cliente editable:** permitir `clienteId` en el `PATCH` reasignaría pagos y recibos a otro
  cliente, contra la trazabilidad del recibo.

## Consecuencias

- Positivas: el estado y la vigencia tienen una única vía de cambio, auditada; el esquema estricto
  evita que la SPA ofrezca acciones que el API rechaza; S4–S5 pueden asumir estados terminales.
- Negativas: corregir un cliente mal elegido exige cancelar la póliza y crear otra; una póliza
  vencida por error no se reabre.
