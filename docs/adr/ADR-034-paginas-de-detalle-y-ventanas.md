# ADR-034 · Páginas de detalle y ventanas

- **Estado**: aceptado (implementación en curso en el S6)
- **Fecha**: 2026-12
- **Sprint**: S6

## Contexto

El [ADR-031](ADR-031-diseno-final-claroscuro-v2.md) dejó el detalle de cliente y póliza en una
ventana modal centrada y el del pago en una hoja lateral (`DetallePagoSheet`). Al implementarlo se
vio que la entidad completa —datos, actividad, cuotas, pagos y recibos— no cabe en una ventana de
680 px sin un desplazamiento dentro del diálogo, y que una ventana no tiene URL: no se puede
enlazar, recargar ni compartir. Quien llega por un enlace directo o por el QR del recibo impreso
entra sin historial de la app y la ventana no le ofrece una salida. La hoja lateral del pago, además,
deja la lista a medias detrás del velo. Las acciones cortas, en cambio, sí aprovechan el contexto de
la fila y caben en una ventana.

## Decisión

El autor tomó esta decisión el 02/12/2026.

- **Página propia para cada entidad:** cliente (`/clientes/:id`), póliza (`/polizas/:id`), pago
  (`/pagos/:id`) y recibo (`/recibos/:id`). El pago deja de ser la hoja lateral `DetallePagoSheet` y
  la hoja se retira.
- **Ventana modal solo para:** acciones cortas (validar, rechazar, plan de cuotas, anular),
  formularios de alta y edición, y **vista rápida** dentro de un detalle: el resumen de un pago
  dentro de la póliza, con «Abrir pago →», o la verificación rápida de un recibo.
- **Migas y «Volver»:** toda página de detalle lleva `Migas` y un botón «Volver» en el `Encabezado`.
  Vuelve con `navigate(-1)` cuando se llegó desde la app; si se entró por enlace directo o QR, va a
  su lista. En el teléfono mide 44 × 44 px.

Los patrones de página de detalle, vista rápida y «Volver» están en
[`apps/web/DESIGN.md`](../../apps/web/DESIGN.md). El [ADR-031](ADR-031-diseno-final-claroscuro-v2.md)
sigue vigente en todo lo que no contradice este.

## Alternativas descartadas

- **Todo en ventanas (el ADR-031 tal cual):** el contenido completo no cabe, el enlace directo sigue
  roto y hay que resolver a mano el desplazamiento interno y el «atrás».
- **Todo en páginas, también las acciones cortas:** validar un pago desde la lista exigiría salir y
  volver por cada pago validado, que es la tarea de la jornada; un alta de cuatro campos dejaría el
  lienzo vacío alrededor.
- **Conservar la hoja del pago:** arrastra el mismo problema —sin URL y con la lista a medias— y
  ofrece menos espacio que una página.

## Consecuencias

- El [ADR-031](ADR-031-diseno-final-claroscuro-v2.md) sigue vigente en lo demás: color, tipografía,
  listas, navegación y portal; solo cambia dónde se lee cada entidad.
- Las rutas de detalle son compartibles y recargables, y quien entra por un enlace directo o por
  el QR del recibo, sin historial de la app, tiene «Volver» a su lista.
- «Volver» nunca deja al usuario sin salida: sin historial de la app cae a la lista de la entidad.
- [`apps/web/DESIGN.md`](../../apps/web/DESIGN.md) y [`docs/diseno/README.md`](../diseno/README.md)
  se alinean con esta decisión.
- Las pruebas de navegación y los e2e por pantalla se ajustan: la fila abre una página y las pruebas
  de la hoja lateral se sustituyen por las de `/pagos/:id`.
