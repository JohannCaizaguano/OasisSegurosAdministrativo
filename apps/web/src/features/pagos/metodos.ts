import type { MetodoPago } from '@oasis/shared';
import {
  ArrowLeftRight,
  Banknote,
  CreditCard,
  HandCoins,
  Landmark,
  type LucideIcon,
} from 'lucide-react';

/** Icono de cada método de pago; acompaña siempre a su nombre, que es el dato accesible. */
export const ICONOS_METODO: Record<MetodoPago, LucideIcon> = {
  DEBITO_BANCARIO: Landmark,
  TRANSFERENCIA: ArrowLeftRight,
  DEPOSITO: HandCoins,
  EFECTIVO: Banknote,
  TARJETA: CreditCard,
};
