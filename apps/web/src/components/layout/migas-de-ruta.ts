interface Migas {
  anterior: { a: string; texto: string };
  actual: string;
}

const RECIBOS = { a: '/recibos', texto: 'Recibos' };
const INICIO = { a: '/', texto: 'Inicio' };

/** Rutas de subpágina → su sección. Una página principal no repite su título encima (DESIGN.md). */
const SUBPAGINAS: [RegExp, Migas][] = [
  [
    /^\/polizas\/[^/]+$/,
    { anterior: { a: '/polizas', texto: 'Pólizas' }, actual: 'Detalle de póliza' },
  ],
  [/^\/pagos\/[^/]+$/, { anterior: { a: '/pagos', texto: 'Pagos' }, actual: 'Detalle de pago' }],
  [
    /^\/clientes\/[^/]+$/,
    { anterior: { a: '/clientes', texto: 'Clientes' }, actual: 'Detalle de cliente' },
  ],
  [
    /^\/aseguradoras\/[^/]+$/,
    {
      anterior: { a: '/admin?pestana=aseguradoras', texto: 'Aseguradoras' },
      actual: 'Detalle de aseguradora',
    },
  ],
  [/^\/recibos\/verificar\/[^/]+$/, { anterior: RECIBOS, actual: 'Resultado de la verificación' }],
  [/^\/recibos\/[^/]+\/imprimir$/, { anterior: RECIBOS, actual: 'Recibo imprimible' }],
  [/^\/recibos\/(?!verificar$)[^/]+$/, { anterior: RECIBOS, actual: 'Detalle de recibo' }],
  [/^\/cuenta$/, { anterior: INICIO, actual: 'Mi cuenta' }],
  [
    /^\/portal\/pagos\/[^/]+$/,
    { anterior: { a: '/portal/pagos', texto: 'Mis pagos' }, actual: 'Detalle de pago' },
  ],
];

export function migasDeRuta(ruta: string): Migas | null {
  return SUBPAGINAS.find(([patron]) => patron.test(ruta))?.[1] ?? null;
}
