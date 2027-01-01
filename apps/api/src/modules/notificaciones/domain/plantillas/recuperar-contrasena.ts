import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { boton, layout, parrafo } from './layout';

/** HU-31 (D4): enlace de un solo uso para restablecer contraseña (token en el fragmento). */
export function recuperarContrasena(
  datos: DatosPlantilla<'recuperar-contrasena'>,
  appPublicUrl: string,
): Correo {
  return {
    asunto: 'Restablezca su contraseña de Oasis Seguros',
    html: layout({
      appPublicUrl,
      titulo: 'Restablecer contraseña',
      cuerpo: [
        parrafo(
          `Hola ${datos.nombre}: recibimos una solicitud para restablecer la contraseña de su cuenta en Oasis Seguros.`,
        ),
        parrafo(
          `Use el siguiente enlace dentro de los próximos ${datos.expiraEnMinutos} minutos. El enlace solo puede utilizarse una vez.`,
        ),
        boton(datos.enlaceRecuperacion, 'Restablecer contraseña'),
        parrafo(
          'Si usted no solicitó este cambio, puede ignorar este mensaje; su contraseña actual seguirá siendo válida.',
        ),
      ].join(''),
    }),
    texto: [
      'Restablecer contraseña',
      '',
      `Hola ${datos.nombre}: recibimos una solicitud para restablecer la contraseña de su cuenta en Oasis Seguros.`,
      `Use el siguiente enlace dentro de los próximos ${datos.expiraEnMinutos} minutos (solo sirve una vez):`,
      datos.enlaceRecuperacion,
      '',
      'Si usted no solicitó este cambio, puede ignorar este mensaje; su contraseña actual seguirá siendo válida.',
      '',
      'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
      'Este mensaje se envió automáticamente; no responda a este correo.',
    ].join('\n'),
  };
}
