import type { ConfiguracionCorreo } from '../../../../config/env.schema';

/** Token con la configuración SMTP del worker (D14): el API no la conoce (ADR-023). */
export const CONFIG_CORREO = Symbol('ConfiguracionCorreo');

export type { ConfiguracionCorreo };
