import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { layout, parrafo, tablaDatos } from './layout';

/** HU-52: aviso de seguridad al cambiar o restablecer la contraseña. */
export function avisoCambioContrasena(
  datos: DatosPlantilla<'aviso-cambio-contrasena'>,
  appPublicUrl: string,
): Correo {
  const filas: [string, string][] = [['Fecha y hora', datos.fechaHora]];
  if (datos.origen) {
    filas.push(['Origen', datos.origen]);
  }
  return {
    asunto: 'Aviso de seguridad: su contraseña de Oasis Seguros fue modificada',
    html: layout({
      appPublicUrl,
      titulo: 'Contraseña modificada',
      cuerpo: [
        parrafo(
          `Hola ${datos.nombre}: le informamos que la contraseña de su cuenta en Oasis Seguros fue actualizada.`,
        ),
        tablaDatos(filas),
        parrafo(
          'Si usted no realizó esta acción, comuníquese de inmediato con un administrador de Oasis Seguros.',
        ),
      ].join(''),
    }),
    texto: [
      'Contraseña modificada',
      '',
      `Hola ${datos.nombre}: le informamos que la contraseña de su cuenta en Oasis Seguros fue actualizada.`,
      `Fecha y hora: ${datos.fechaHora}`,
      ...(datos.origen ? [`Origen: ${datos.origen}`] : []),
      '',
      'Si usted no realizó esta acción, comuníquese de inmediato con un administrador de Oasis Seguros.',
      '',
      'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
      'Este mensaje se envió automáticamente; no responda a este correo.',
    ].join('\n'),
  };
}
