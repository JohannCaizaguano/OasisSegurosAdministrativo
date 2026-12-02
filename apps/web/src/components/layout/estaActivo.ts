export function estaActivo({ a }: { a: string }, ruta: string): boolean {
  if (a === '/') {
    return ruta === '/';
  }
  return ruta === a || ruta.startsWith(`${a}/`);
}

const HUB_ADMIN = ['/admin', '/aseguradoras', '/usuarios', '/bitacora'];

/** Recibos cede la verificación a su propio ítem y Admin. cubre todo su hub. */
export function destinoActivo(a: string, ruta: string): boolean {
  if (a === '/recibos') {
    return estaActivo({ a }, ruta) && !estaActivo({ a: '/recibos/verificar' }, ruta);
  }
  if (a === '/admin') {
    return HUB_ADMIN.some((base) => estaActivo({ a: base }, ruta));
  }
  return estaActivo({ a }, ruta);
}
