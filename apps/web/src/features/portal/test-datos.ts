import type { MisPoliza, MiPolizaDetalle, MiRecibo } from '@oasis/shared';

const CLIENTE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

export function polizaPortal(cambios: Partial<MisPoliza> = {}): MisPoliza {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    numero: 'POL-0001',
    clienteId: CLIENTE_ID,
    aseguradoraId: '22222222-2222-4222-8222-222222222222',
    ramoId: '33333333-3333-4333-8333-333333333333',
    ramo: 'Vida',
    ramoCodigo: 'VIDA',
    primaTotal: '300.00',
    saldo: '150.00',
    cobertura: 'Cobertura de vida por $10.000,00.',
    condiciones: null,
    fechaInicio: '2026-01-01',
    fechaFin: '2027-01-01',
    estado: 'VIGENTE',
    tienePagosValidados: true,
    enMora: true,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
    proximaCuota: { numero: 3, valor: '100.00', fechaVencimiento: '2027-01-15' },
    cuotaVencida: { numero: 2, pendiente: '100.00', fechaVencimiento: '2026-11-15' },
    ...cambios,
  };
}

export function polizaPortalDetalle(cambios: Partial<MiPolizaDetalle> = {}): MiPolizaDetalle {
  return {
    ...polizaPortal(),
    cuotas: [
      {
        id: '44444444-4444-4444-8444-444444444444',
        numero: 1,
        valor: '100.00',
        valorPagado: '100.00',
        fechaVencimiento: '2026-02-15',
        estado: 'PAGADA',
        aplicaciones: [],
      },
      {
        id: '55555555-5555-4555-8555-555555555555',
        numero: 2,
        valor: '100.00',
        valorPagado: '0.00',
        fechaVencimiento: '2026-11-15',
        estado: 'VENCIDA',
        aplicaciones: [],
      },
      {
        id: '66666666-6666-4666-8666-666666666666',
        numero: 3,
        valor: '100.00',
        valorPagado: '0.00',
        fechaVencimiento: '2027-01-15',
        estado: 'PENDIENTE',
        aplicaciones: [],
      },
    ],
    ...cambios,
  };
}

export function reciboPortal(cambios: Partial<MiRecibo> = {}): MiRecibo {
  return {
    id: '77777777-7777-4777-8777-777777777777',
    codigo: 'RC-0123456789AB',
    estado: 'ANCLADO',
    idOnchain: `0x${'1'.repeat(64)}`,
    hashRecibo: `0x${'a'.repeat(64)}`,
    txHash: `0x${'b'.repeat(64)}`,
    creadoEn: '2026-11-05T12:00:00.000Z',
    enviadoEn: '2026-11-05T12:00:05.000Z',
    ancladoEn: '2026-11-05T12:00:12.000Z',
    numeroPoliza: 'POL-0001',
    monto: '100.00',
    fechaPago: '2026-11-04',
    ...cambios,
  };
}
