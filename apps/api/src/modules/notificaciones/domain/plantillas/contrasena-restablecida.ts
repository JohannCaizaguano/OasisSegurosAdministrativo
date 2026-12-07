import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { boton, layout, parrafo, tablaDatos } from './layout';

/** HU-60: contraseña temporal tras restablecer la cuenta de un cliente. */
export function contrasenaRestablecida(
  datos: DatosPlantilla<'contrasena-restablecida'>,
  appPublicUrl: string,
): Correo {
  return {
    asunto: 'Su contraseña de Oasis Seguros fue restablecida',
    html: layout({
      appPublicUrl,
      titulo: 'Contraseña restablecida',
      cuerpo: [
        parrafo(
          `Hola ${datos.nombre}: un administrador restableció la contraseña de su cuenta de cliente.`,
        ),
        tablaDatos([
          ['Correo', datos.email],
          ['Contraseña temporal', datos.contrasenaTemporal],
        ]),
        parrafo(
          'Al ingresar, el sistema le pedirá cambiar esta contraseña temporal por una nueva.',
        ),
        boton(datos.enlaceInicioSesion, 'Iniciar sesión'),
      ].join(''),
    }),
    texto: [
      'Contraseña restablecida',
      '',
      `Hola ${datos.nombre}: un administrador restableció la contraseña de su cuenta de cliente.`,
      `Correo: ${datos.email}`,
      `Contraseña temporal: ${datos.contrasenaTemporal}`,
      '',
      'Al ingresar, el sistema le pedirá cambiar esta contraseña temporal por una nueva.',
      `Inicie sesión en ${datos.enlaceInicioSesion}`,
      '',
      'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
      'Este mensaje se envió automáticamente; no responda a este correo.',
    ].join('\n'),
  };
}
