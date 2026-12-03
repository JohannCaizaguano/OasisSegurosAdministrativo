import type { EstadoCuenta } from '@oasis/shared';

/** D7 de S6: estado de la cuenta del cliente en su ficha; `SIN_CUENTA` cuando no tiene. */
export interface CuentaDelCliente {
  activo: boolean;
  debeCambiarContrasena: boolean;
}

export function estadoDeCuenta(cuenta: CuentaDelCliente | null): EstadoCuenta {
  if (!cuenta) return 'SIN_CUENTA';
  if (!cuenta.activo) return 'DESACTIVADA';
  return cuenta.debeCambiarContrasena ? 'PENDIENTE_PRIMER_INGRESO' : 'ACTIVA';
}
