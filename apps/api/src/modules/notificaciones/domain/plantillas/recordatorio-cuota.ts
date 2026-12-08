import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { boton, layout, parrafo, tablaDatos } from './layout';

/** HU-40: recordatorio enviado 5 días antes del vencimiento de una cuota pendiente o parcial. */
export function recordatorioCuota(
  datos: DatosPlantilla<'recordatorio-cuota'>,
  appPublicUrl: string,
): Correo {
  return {
    asunto: `Recordatorio: cuota ${datos.numeroCuota} de la póliza ${datos.numeroPoliza} vence el ${datos.fechaVencimiento}`,
    html: layout({
      appPublicUrl,
      titulo: 'Recordatorio de vencimiento de cuota',
      cuerpo: [
        parrafo(`Hola ${datos.nombre}: le recordamos que una cuota de su póliza vence pronto.`),
        tablaDatos([
          ['Póliza', datos.numeroPoliza],
          ['Cuota', String(datos.numeroCuota)],
          ['Valor pendiente', `USD ${datos.montoPendiente}`],
          ['Vencimiento', datos.fechaVencimiento],
        ]),
        parrafo('Puede consultar el estado de sus cuotas y reportar su pago desde el portal.'),
        boton(datos.enlacePortal, 'Ir a mis pólizas'),
      ].join(''),
    }),
    texto: [
      'Recordatorio de vencimiento de cuota',
      '',
      `Hola ${datos.nombre}: le recordamos que una cuota de su póliza vence pronto.`,
      `Póliza: ${datos.numeroPoliza}`,
      `Cuota: ${datos.numeroCuota}`,
      `Valor pendiente: USD ${datos.montoPendiente}`,
      `Vencimiento: ${datos.fechaVencimiento}`,
      '',
      `Consulte sus pólizas en ${datos.enlacePortal}`,
      '',
      'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
      'Este mensaje se envió automáticamente; no responda a este correo.',
    ].join('\n'),
  };
}
