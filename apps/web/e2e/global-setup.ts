import { limpiarColas } from './limpiar-colas';

/** Arranque de la suite: el worker del API parte sin el atraso de corridas anteriores. */
export default async function globalSetup(): Promise<void> {
  await limpiarColas();
}
