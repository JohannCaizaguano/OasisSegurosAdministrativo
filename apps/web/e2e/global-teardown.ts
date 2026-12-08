import { limpiarColas } from './limpiar-colas';

/** Cierre de la suite: no deja jobs de la prueba para la siguiente corrida. */
export default async function globalTeardown(): Promise<void> {
  await limpiarColas();
}
