import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { layout, parrafo, tablaDatos } from './layout';

/** HU-39 (D16): pago rechazado con el motivo que escribió el operador. */
export function pagoRechazado(
  datos: DatosPlantilla<'pago-rechazado'>,
  appPublicUrl: string,
): Correo {
  return {
    asunto: `Su pago de la póliza ${datos.numeroPoliza} fue rechazado`,
    html: layout({
      appPublicUrl,
      titulo: 'Pago rechazado',
      cuerpo: [
        parrafo(`Hola ${datos.nombre}: el pago que registramos no pudo ser validado.`),
        tablaDatos([
          ['Póliza', datos.numeroPoliza],
          ['Monto', `USD ${datos.monto}`],
          ['Fecha de pago', datos.fechaPago],
          ['Motivo', datos.motivo],
        ]),
        parrafo(
          'Si cree que se trata de un error, comuníquese con su asesor de Oasis Seguros con el comprobante del pago.',
        ),
      ].join(''),
    }),
    texto: [
      'Pago rechazado',
      '',
      `Hola ${datos.nombre}: el pago que registramos no pudo ser validado.`,
      `Póliza: ${datos.numeroPoliza}`,
      `Monto: USD ${datos.monto}`,
      `Fecha de pago: ${datos.fechaPago}`,
      `Motivo: ${datos.motivo}`,
      '',
      'Si cree que se trata de un error, comuníquese con su asesor de Oasis Seguros con el comprobante del pago.',
      '',
      'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
      'Este mensaje se envió automáticamente; no responda a este correo.',
    ].join('\n'),
  };
}
