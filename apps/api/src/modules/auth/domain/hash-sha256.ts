import { createHash } from 'node:crypto';

/** SHA-256 en hexadecimal; evita guardar o indexar secretos de un solo uso en claro. */
export function hashSha256(valor: string): string {
  return createHash('sha256').update(valor).digest('hex');
}

/** Formato legible `dd/mm/aaaa HH:mm UTC` para los avisos de seguridad por correo (HU-52). */
export function formatearFechaHoraCorreo(fecha: Date): string {
  const iso = fecha.toISOString();
  const [anio, mes, dia] = iso.slice(0, 10).split('-');
  const hora = iso.slice(11, 16);
  return `${dia}/${mes}/${anio} ${hora} UTC`;
}
