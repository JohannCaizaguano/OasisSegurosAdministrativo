import type { Tono } from '@/components/estados';

/** Color de texto de cada tono, para el estado escrito junto a su punto. */
export const TEXTO_TONO: Record<Tono, string> = {
  exito: 'text-estado-exito',
  proceso: 'text-estado-proceso',
  aviso: 'text-estado-aviso',
  error: 'text-estado-error',
  neutro: 'text-estado-neutro',
};
