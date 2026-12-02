interface Migas {
  anterior: { a: string; texto: string };
  actual: string;
}

const RECIBOS = { a: '/recibos', texto: 'Recibos' };
const ADMIN = { a: '/admin', texto: 'Admin.' };

/** Rutas de subpágina → su sección. Una página principal no repite su título encima (DESIGN.md). */
const SUBPAGINAS: [RegExp, Migas][] = [
  [
    /^\/polizas\/[^/]+$/,
    { anterior: { a: '/polizas', texto: 'Pólizas' }, actual: 'Detalle de póliza' },
  ],
  [
    /^\/clientes\/[^/]+$/,
    { anterior: { a: '/clientes', texto: 'Clientes' }, actual: 'Detalle de cliente' },
  ],
  [
    /^\/recibos\/verificar\/[^/]+$/,
    { anterior: { a: '/recibos/verificar', texto: 'Verificar recibo' }, actual: 'Resultado' },
  ],
  [/^\/recibos\/[^/]+\/imprimir$/, { anterior: RECIBOS, actual: 'Recibo imprimible' }],
  [/^\/recibos\/(?!verificar$)[^/]+$/, { anterior: RECIBOS, actual: 'Detalle de recibo' }],
  [/^\/aseguradoras(\/|$)/, { anterior: ADMIN, actual: 'Aseguradoras' }],
  [/^\/usuarios(\/|$)/, { anterior: ADMIN, actual: 'Usuarios' }],
  [/^\/bitacora(\/|$)/, { anterior: ADMIN, actual: 'Bitácora' }],
  [
    /^\/cuenta\/contrasena$/,
    { anterior: { a: '/', texto: 'Inicio' }, actual: 'Cambiar contraseña' },
  ],
];

export function migasDeRuta(ruta: string): Migas | null {
  return SUBPAGINAS.find(([patron]) => patron.test(ruta))?.[1] ?? null;
}
