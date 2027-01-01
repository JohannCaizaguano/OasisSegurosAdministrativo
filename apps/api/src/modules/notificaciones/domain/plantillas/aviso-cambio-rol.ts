import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { layout, parrafo, tablaDatos } from './layout';

/** HU-52: aviso de seguridad al cambiar el rol de una cuenta del personal. */
export function avisoCambioRol(
  datos: DatosPlantilla<'aviso-cambio-rol'>,
  appPublicUrl: string,
): Correo {
  return {
    asunto: 'Aviso de seguridad: su rol en Oasis Seguros fue actualizado',
    html: layout({
      appPublicUrl,
      titulo: 'Cambio de rol en su cuenta',
      cuerpo: [
        parrafo(
          `Hola ${datos.nombre}: un administrador actualizó el rol asignado a su cuenta en Oasis Seguros y cerró sus sesiones activas.`,
        ),
        tablaDatos([
          ['Rol anterior', datos.rolAnterior],
          ['Rol nuevo', datos.rolNuevo],
          ['Fecha y hora', datos.fechaHora],
        ]),
        parrafo(
          'Si no reconoce este cambio, comuníquese de inmediato con un administrador de Oasis Seguros.',
        ),
      ].join(''),
    }),
    texto: [
      'Cambio de rol en su cuenta',
      '',
      `Hola ${datos.nombre}: un administrador actualizó el rol asignado a su cuenta en Oasis Seguros y cerró sus sesiones activas.`,
      `Rol anterior: ${datos.rolAnterior}`,
      `Rol nuevo: ${datos.rolNuevo}`,
      `Fecha y hora: ${datos.fechaHora}`,
      '',
      'Si no reconoce este cambio, comuníquese de inmediato con un administrador de Oasis Seguros.',
      '',
      'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
      'Este mensaje se envió automáticamente; no responda a este correo.',
    ].join('\n'),
  };
}
