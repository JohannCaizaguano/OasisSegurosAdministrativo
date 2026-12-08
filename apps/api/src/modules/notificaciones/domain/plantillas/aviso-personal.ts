import type { DatosPlantilla } from '@oasis/shared';

import type { Correo } from '../correo';
import { boton, layout, parrafo } from './layout';

/** HU-79: aviso operativo interno para administradores activos. */
export function avisoPersonal(
  datos: DatosPlantilla<'aviso-personal'>,
  appPublicUrl: string,
): Correo {
  const cuerpo = [parrafo(datos.mensaje)];
  if (datos.enlace) {
    cuerpo.push(boton(datos.enlace, 'Revisar en el sistema'));
  }

  const texto = [datos.titulo, '', datos.mensaje];
  if (datos.enlace) {
    texto.push('', `Revisar en: ${datos.enlace}`);
  }
  texto.push(
    '',
    'Oasis Seguros · Quito, Ecuador · no-responder@oasis.local',
    'Este mensaje se envió automáticamente; no responda a este correo.',
  );

  return {
    asunto: datos.asunto,
    html: layout({
      appPublicUrl,
      titulo: datos.titulo,
      cuerpo: cuerpo.join(''),
    }),
    texto: texto.join('\n'),
  };
}
