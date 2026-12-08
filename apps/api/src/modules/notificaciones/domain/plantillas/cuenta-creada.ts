import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { boton, layout, parrafo, tablaDatos } from './layout';

/** HU-05 (D1): la cuenta del cliente y su contraseña temporal, que solo se ve en este correo. */
export function cuentaCreada(
  datos: DatosPlantilla<'cuenta-creada'> & { cargo?: string | null },
  appPublicUrl: string,
): Correo {
  const cargo = datos.cargo?.trim();
  const saludo = cargo
    ? `Hola ${datos.nombre} (${cargo}): su cuenta de Oasis Seguros ya está activa.`
    : `Hola ${datos.nombre}: su cuenta de cliente ya está activa.`;

  return {
    asunto: 'Su cuenta de Oasis Seguros está lista',
    html: layout({
      appPublicUrl,
      titulo: 'Bienvenido a Oasis Seguros',
      cuerpo: [
        parrafo(saludo),
        tablaDatos([
          ['Correo', datos.email],
          ['Contraseña temporal', datos.contrasenaTemporal],
        ]),
        parrafo(
          'Al ingresar, el sistema le pedirá cambiar la contraseña temporal y aceptar la política de tratamiento de datos.',
        ),
        boton(datos.enlaceInicioSesion, 'Iniciar sesión'),
      ].join(''),
    }),
    texto: [
      'Bienvenido a Oasis Seguros',
      '',
      saludo,
      `Correo: ${datos.email}`,
      `Contraseña temporal: ${datos.contrasenaTemporal}`,
      '',
      'Al ingresar, el sistema le pedirá cambiar la contraseña temporal y aceptar la política de tratamiento de datos.',
      `Inicie sesión en ${datos.enlaceInicioSesion}`,
      '',
      'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
      'Este mensaje se envió automáticamente; no responda a este correo.',
    ].join('\n'),
  };
}
