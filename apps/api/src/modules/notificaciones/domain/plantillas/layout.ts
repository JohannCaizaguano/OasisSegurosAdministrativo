import { escapar } from '../correo';

/**
 * Layout común de los correos (D15): lienzo arena, encabezado de noche con el isologo, cuerpo en
 * papel y pie con el aviso legal. Estilos en línea: los clientes de correo no cargan CSS externo.
 */
export interface OpcionesLayout {
  appPublicUrl: string;
  titulo: string;
  /** HTML del cuerpo; cada plantilla escapa sus propios valores. */
  cuerpo: string;
}

const TINTA = '#1e1e1e';
const PAPEL = '#ffffff';
const ARENA = '#f0efed';
const HILO = '#dedcd8';
const TINTA_SUAVE = '#57514a';
const DORADO = '#e2bf7d';
const TINTA_DORADA = '#1a140c';
const FUENTE = "Outfit, Figtree, 'Helvetica Neue', Helvetica, Arial, sans-serif";

export function parrafo(texto: string): string {
  return `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${TINTA};">${escapar(texto)}</p>`;
}

/** Filas etiqueta/valor de una tabla con estilos en línea. */
export function tablaDatos(filas: [string, string][]): string {
  const cuerpo = filas
    .map(
      ([etiqueta, valor]) =>
        `<tr><td style="padding:9px 0;font-size:14px;color:${TINTA_SUAVE};border-bottom:1px solid ${HILO};">${escapar(
          etiqueta,
        )}</td><td style="padding:9px 0;font-size:14px;font-weight:600;color:${TINTA};text-align:right;border-bottom:1px solid ${HILO};">${escapar(
          valor,
        )}</td></tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 18px;">${cuerpo}</table>`;
}

/** Botón dorado con texto en tinta: la acción principal de cada correo. */
export function boton(url: string, texto: string): string {
  return `<p style="margin:0 0 18px;"><a href="${escapar(
    url,
  )}" style="display:inline-block;background-color:${DORADO};color:${TINTA_DORADA};font-size:15px;font-weight:600;text-decoration:none;padding:12px 24px;border-radius:10px;">${escapar(
    texto,
  )}</a></p><p style="margin:0 0 18px;font-size:12px;line-height:1.5;color:${TINTA_SUAVE};word-break:break-all;">Si el botón no funciona, copie este enlace: ${escapar(
    url,
  )}</p>`;
}

export function layout({ appPublicUrl, titulo, cuerpo }: OpcionesLayout): string {
  const isologo = `${appPublicUrl}/isologo-oasis.png`;
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapar(titulo)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:${ARENA};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${ARENA};padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:${PAPEL};border:1px solid ${HILO};border-radius:16px;overflow:hidden;font-family:${FUENTE};">
            <tr>
              <td style="background-color:${TINTA};padding:18px 28px;">
                <img src="${escapar(
                  isologo,
                )}" alt="Oasis Seguros" width="36" height="36" style="display:inline-block;vertical-align:middle;border:0;" />
                <span style="display:inline-block;vertical-align:middle;margin-left:12px;color:${ARENA};font-size:15px;font-weight:600;font-family:${FUENTE};">Oasis Seguros</span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:${TINTA};font-family:${FUENTE};">${escapar(
                  titulo,
                )}</h1>
                ${cuerpo}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;border-top:1px solid ${HILO};background-color:${ARENA};">
                <p style="margin:0 0 6px;font-size:12px;line-height:1.5;color:${TINTA_SUAVE};font-family:${FUENTE};">Oasis Seguros · Quito, Ecuador · no-responder@oasis.local</p>
                <p style="margin:0;font-size:12px;line-height:1.5;color:${TINTA_SUAVE};font-family:${FUENTE};">Este mensaje se envió automáticamente; no responda a este correo. Sus datos personales se tratan según la política de tratamiento de datos de Oasis Seguros.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
