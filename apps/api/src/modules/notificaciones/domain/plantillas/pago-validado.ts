import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { boton, layout, parrafo, tablaDatos } from './layout';

/** HU-39 (D16): pago validado con el enlace de verificación del recibo emitido. */
export function pagoValidado(datos: DatosPlantilla<'pago-validado'>, appPublicUrl: string): Correo {
  return {
    asunto: `Su pago de la póliza ${datos.numeroPoliza} fue validado`,
    html: layout({
      appPublicUrl,
      titulo: 'Pago validado',
      cuerpo: [
        parrafo(`Hola ${datos.nombre}: confirmamos la recepción de su pago.`),
        tablaDatos([
          ['Póliza', datos.numeroPoliza],
          ['Monto', `USD ${datos.monto}`],
          ['Fecha de pago', datos.fechaPago],
          ['Recibo', datos.codigoRecibo],
        ]),
        parrafo(
          'Ya puede verificar la autenticidad de su recibo digital en cualquier momento; el código es único.',
        ),
        boton(datos.enlaceVerificacion, 'Verificar recibo'),
      ].join(''),
    }),
    texto: [
      'Pago validado',
      '',
      `Hola ${datos.nombre}: confirmamos la recepción de su pago.`,
      `Póliza: ${datos.numeroPoliza}`,
      `Monto: USD ${datos.monto}`,
      `Fecha de pago: ${datos.fechaPago}`,
      `Recibo: ${datos.codigoRecibo}`,
      '',
      `Verifique su recibo en ${datos.enlaceVerificacion}`,
      '',
      'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
      'Este mensaje se envió automáticamente; no responda a este correo.',
    ].join('\n'),
  };
}
