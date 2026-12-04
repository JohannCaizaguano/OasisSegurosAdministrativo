import { setTimeout as esperar } from 'node:timers/promises';

/**
 * Lectura de Mailpit por su API (D21): las e2e comprueban el correo que el worker envía de verdad
 * a `127.0.0.1:1025`, no un doble del adaptador SMTP.
 */
const BASE = process.env.MAILPIT_URL ?? 'http://localhost:8025';

export interface MensajeMailpit {
  ID: string;
  Subject: string;
  Created: string;
  To: Array<{ Address: string; Name?: string }>;
  Snippet: string;
}

export interface DetalleMailpit {
  ID: string;
  Subject: string;
  Created: string;
  Text: string;
  HTML: string;
}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  const respuesta = await fetch(`${BASE}/api/v1${ruta}`, init);
  if (!respuesta.ok) {
    throw new Error(`Mailpit respondió ${respuesta.status} en ${ruta}`);
  }
  return (await respuesta.json()) as T;
}

/** Borra la bandeja para que cada caso vea solo sus correos. */
export async function limpiarMailpit(): Promise<void> {
  await fetch(`${BASE}/api/v1/messages`, { method: 'DELETE' });
}

export async function mensajes(): Promise<MensajeMailpit[]> {
  const cuerpo = await pedir<{ messages?: MensajeMailpit[] }>('/messages?limit=200');
  return cuerpo.messages ?? [];
}

export async function detalle(id: string): Promise<DetalleMailpit> {
  return pedir<DetalleMailpit>(`/message/${id}`);
}

/** Espera a que llegue un correo que cumpla la condición; devuelve el mensaje y su cuerpo. */
export async function esperarCorreo(
  condicion: (mensaje: MensajeMailpit) => boolean,
  tiempoMaximoMs = 30_000,
): Promise<{ mensaje: MensajeMailpit; cuerpo: DetalleMailpit }> {
  const limite = Date.now() + tiempoMaximoMs;
  while (Date.now() < limite) {
    const encontrado = (await mensajes()).find(condicion);
    if (encontrado) {
      return { mensaje: encontrado, cuerpo: await detalle(encontrado.ID) };
    }
    await esperar(300);
  }
  throw new Error('No llegó el correo esperado a Mailpit');
}

/** Filtro habitual: destinatario exacto y asunto parcial. */
export function paraConAsunto(para: string, asunto: string) {
  return (mensaje: MensajeMailpit) =>
    mensaje.To.some((destino) => destino.Address === para) && mensaje.Subject.includes(asunto);
}
