import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { layout, parrafo, tablaDatos } from './layout';

const DESCRIPCION_ACCION: Record<DatosPlantilla<'aviso-cambio-totp'>['accion'], string> = {
  ACTIVADO: 'Verificación en dos pasos (TOTP) activada',
  DESACTIVADO: 'Verificación en dos pasos (TOTP) desactivada',
  CODIGOS_REGENERADOS: 'Códigos de recuperación TOTP regenerados',
};

/** HU-52: aviso de seguridad ante cambios en el segundo factor TOTP de una cuenta ADMIN. */
export function avisoCambioTotp(
  datos: DatosPlantilla<'aviso-cambio-totp'>,
  appPublicUrl: string,
): Correo {
  const descripcion = DESCRIPCION_ACCION[datos.accion];
  return {
    asunto: `Aviso de seguridad: ${descripcion.toLowerCase()}`,
    html: layout({
      appPublicUrl,
      titulo: 'Cambio en la verificación en dos pasos',
      cuerpo: [
        parrafo(
          `Hola ${datos.nombre}: se registró un cambio en la configuración del segundo factor de autenticación (TOTP) de su cuenta.`,
        ),
        tablaDatos([
          ['Acción', descripcion],
          ['Fecha y hora', datos.fechaHora],
        ]),
        parrafo(
          'Si usted no realizó esta acción, cambie su contraseña y comuníquese de inmediato con otro administrador de Oasis Seguros.',
        ),
      ].join(''),
    }),
    texto: [
      'Cambio en la verificación en dos pasos',
      '',
      `Hola ${datos.nombre}: se registró un cambio en la configuración del segundo factor de autenticación (TOTP) de su cuenta.`,
      `Acción: ${descripcion}`,
      `Fecha y hora: ${datos.fechaHora}`,
      '',
      'Si usted no realizó esta acción, cambie su contraseña y comuníquese de inmediato con otro administrador de Oasis Seguros.',
      '',
      'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
      'Este mensaje se envió automáticamente; no responda a este correo.',
    ].join('\n'),
  };
}
