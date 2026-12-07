import { isIPv4, isIPv6 } from 'node:net';

export const TIPO_EVENTO_SEGURIDAD = [
  'LOGIN_FALLIDO',
  'NO_AUTENTICADO',
  'PROHIBIDO',
  'LIMITE',
  'CAMBIO_CONTRASENA',
  'CAMBIO_ROL',
] as const;

export type TipoEventoSeguridad = (typeof TIPO_EVENTO_SEGURIDAD)[number];

export interface ContextoEventoSeguridad {
  tipo: TipoEventoSeguridad;
  requestId?: string | null;
  ruta: string;
  metodo: string;
  usuarioId?: string | null;
  ip?: string | null;
}

export interface EventoSeguridad {
  evento: 'seguridad';
  tipo: TipoEventoSeguridad;
  requestId: string;
  ruta: string;
  metodo: string;
  usuarioId?: string;
  ipRed: string;
}

/**
 * HT-07: trunca la IP a red (`/24` para IPv4 o IPv4 mapeada en IPv6, `/48` para IPv6) para
 * registrar eventos de seguridad sin almacenar direcciones completas (PII).
 */
export function truncarIp(ip?: string): string {
  if (!ip) {
    return 'desconocida';
  }
  const limpia = ip.trim().split('%')[0] ?? '';
  if (!limpia) {
    return 'desconocida';
  }

  const sinPrefijoMapeado = /^::ffff:/i.test(limpia) ? limpia.slice(7) : limpia;
  if (isIPv4(sinPrefijoMapeado)) {
    const octetos = sinPrefijoMapeado.split('.');
    return `${octetos[0]}.${octetos[1]}.${octetos[2]}.0/24`;
  }

  if (isIPv6(limpia)) {
    const grupos = expandirIpv6(limpia);
    if (grupos) {
      return `${grupos[0]}:${grupos[1]}:${grupos[2]}::/48`;
    }
  }

  return 'desconocida';
}

function expandirIpv6(ip: string): string[] | null {
  const partes = ip.split('::');
  if (partes.length > 2) {
    return null;
  }
  const izquierda = partes[0] ? partes[0].split(':') : [];
  const derecha = partes.length === 2 && partes[1] ? partes[1].split(':') : [];
  const faltantes = 8 - (izquierda.length + derecha.length);
  if (faltantes < 0) {
    return null;
  }
  const completos =
    partes.length === 2
      ? [...izquierda, ...Array<string>(faltantes).fill('0'), ...derecha]
      : izquierda;
  return completos.length === 8 ? completos : null;
}

export function construirEventoSeguridad(ctx: ContextoEventoSeguridad): EventoSeguridad {
  // HT-07: retira la query string para evitar fugas de PII (p. ej. `?q=<identificacion>`).
  const rutaSinQuery = ctx.ruta.split('?')[0] ?? ctx.ruta;
  const base: EventoSeguridad = {
    evento: 'seguridad',
    tipo: ctx.tipo,
    requestId: ctx.requestId ?? 'sin-request-id',
    ruta: rutaSinQuery,
    metodo: ctx.metodo,
    ipRed: truncarIp(ctx.ip ?? undefined),
  };
  if (ctx.usuarioId) {
    base.usuarioId = ctx.usuarioId;
  }
  return base;
}
