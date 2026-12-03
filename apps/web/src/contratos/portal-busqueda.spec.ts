import { describe, expect, it } from 'vitest';

import {
  clienteDetalleSchema,
  listarRecibosQuerySchema,
  miPagoDetalleSchema,
  miPolizaDetalleSchema,
  miReciboSchema,
  misPolizaSchema,
  normalizarBusqueda,
  polizaSchema,
} from '@oasis/shared';

/**
 * HU-10 (ficha), HU-15 (saldo), HU-29 (portal) y D8 de S6 (búsqueda sin tildes). Estos esquemas
 * son el contrato de `/clientes/:id`, `/polizas`, `/mis-*` y de la columna `Cliente.busqueda`.
 */

const ID = '7b1e3c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d';
const HEX32 = `0x${'ab'.repeat(32)}`;

const POLIZA = {
  id: ID,
  numero: 'POL-2026-001',
  clienteId: ID,
  aseguradoraId: ID,
  ramoId: ID,
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '518.40',
  saldo: '398.40',
  fechaInicio: '2026-10-05',
  fechaFin: '2027-10-04',
  cobertura: null,
  condiciones: null,
  estado: 'VIGENTE',
  clienteNombre: 'Ana Pérez',
  aseguradoraNombre: 'Aseguradora X',
  tienePagosValidados: true,
  enMora: false,
  createdAt: '2026-10-05T12:00:00.000Z',
  updatedAt: '2026-10-05T12:00:00.000Z',
};

describe('normalizarBusqueda (D8 de S6)', () => {
  it('quita los diacríticos, pasa a minúsculas y colapsa los espacios', () => {
    expect(normalizarBusqueda('José Pérez ÑUÑO')).toBe('jose perez nuno');
    expect(normalizarBusqueda('  Ana   María  ')).toBe('ana maria');
  });

  it('devuelve una cadena vacía con null, undefined o vacío', () => {
    expect(normalizarBusqueda(null)).toBe('');
    expect(normalizarBusqueda(undefined)).toBe('');
    expect(normalizarBusqueda('')).toBe('');
    expect(normalizarBusqueda('   ')).toBe('');
  });

  it('es estable: normalizar dos veces da el mismo resultado', () => {
    const unaVez = normalizarBusqueda('  Bróker   Oasis Seguros ');
    expect(normalizarBusqueda(unaVez)).toBe(unaVez);
  });
});

describe('polizaSchema suma saldo (HU-15, D6)', () => {
  it('exige el saldo con el formato de monto del resto de esquemas', () => {
    expect(polizaSchema.safeParse(POLIZA).success).toBe(true);
    expect(polizaSchema.safeParse({ ...POLIZA, saldo: undefined }).success).toBe(false);
    expect(polizaSchema.safeParse({ ...POLIZA, saldo: 398.4 }).success).toBe(false);
    expect(polizaSchema.safeParse({ ...POLIZA, saldo: '398,40' }).success).toBe(false);
  });

  it('admite el saldo en cero de una póliza pagada', () => {
    expect(polizaSchema.safeParse({ ...POLIZA, saldo: '0.00' }).success).toBe(true);
  });
});

describe('clienteDetalleSchema (HU-10, D7)', () => {
  const cliente = {
    id: ID,
    tipoIdentificacion: 'CEDULA',
    identificacion: '1710034065',
    nombres: 'Ana',
    apellidos: 'Pérez',
    email: 'ana@oasis.com',
    activo: true,
    tienePolizas: true,
    createdAt: '2026-10-05T12:00:00.000Z',
    updatedAt: '2026-10-05T12:00:00.000Z',
  };

  it('suma la cuenta del cliente o null si no tiene', () => {
    const conCuenta = clienteDetalleSchema.safeParse({
      ...cliente,
      cuenta: { estado: 'ACTIVA', email: 'ana@oasis.com' },
    });
    expect(conCuenta.success).toBe(true);
    expect(clienteDetalleSchema.safeParse({ ...cliente, cuenta: null }).success).toBe(true);
    expect(clienteDetalleSchema.safeParse(cliente).success).toBe(false);
  });

  it('el estado de la cuenta es uno de ESTADOS_CUENTA', () => {
    expect(
      clienteDetalleSchema.safeParse({
        ...cliente,
        cuenta: { estado: 'PENDIENTE_PRIMER_INGRESO', email: 'ana@oasis.com' },
      }).success,
    ).toBe(true);
    expect(
      clienteDetalleSchema.safeParse({
        ...cliente,
        cuenta: { estado: 'BLOQUEADA', email: 'a@b.c' },
      }).success,
    ).toBe(false);
  });
});

describe('listarRecibosQuerySchema (HU-10, D7)', () => {
  it('filtra por cliente', () => {
    expect(listarRecibosQuerySchema.safeParse({ clienteId: ID }).success).toBe(true);
    expect(listarRecibosQuerySchema.safeParse({ clienteId: 'no-es-uuid' }).success).toBe(false);
  });
});

describe('misPolizaSchema (HU-29, D25)', () => {
  it('suma la próxima cuota y la cuota vencida, o null si no hay', () => {
    const conCuotas = misPolizaSchema.safeParse({
      ...POLIZA,
      proximaCuota: { numero: 3, valor: '120.00', fechaVencimiento: '2026-12-05' },
      cuotaVencida: { numero: 2, pendiente: '120.00', fechaVencimiento: '2026-10-05' },
    });
    expect(conCuotas.success).toBe(true);
    expect(
      misPolizaSchema.safeParse({ ...POLIZA, proximaCuota: null, cuotaVencida: null }).success,
    ).toBe(true);
  });

  it('exige ambos campos y los montos con formato decimal', () => {
    expect(
      misPolizaSchema.safeParse({
        ...POLIZA,
        proximaCuota: { numero: 3, valor: 120, fechaVencimiento: '2026-12-05' },
        cuotaVencida: null,
      }).success,
    ).toBe(false);
    expect(misPolizaSchema.safeParse({ ...POLIZA, proximaCuota: null }).success).toBe(false);
  });
});

describe('miPolizaDetalleSchema (HU-29, D19)', () => {
  it('suma las cuotas del plan a la póliza del portal', () => {
    const resultado = miPolizaDetalleSchema.safeParse({
      ...POLIZA,
      proximaCuota: null,
      cuotaVencida: null,
      cuotas: [
        {
          id: ID,
          numero: 1,
          valor: '120.00',
          valorPagado: '120.00',
          fechaVencimiento: '2026-10-05',
          estado: 'PAGADA',
          aplicaciones: [],
        },
      ],
    });
    expect(resultado.success).toBe(true);
    expect(
      miPolizaDetalleSchema.safeParse({ ...POLIZA, proximaCuota: null, cuotaVencida: null })
        .success,
    ).toBe(false);
  });
});

describe('miPagoDetalleSchema (HU-29, D19)', () => {
  const pago = {
    id: ID,
    polizaId: ID,
    numeroPoliza: 'POL-2026-001',
    monto: '120.00',
    fechaPago: '2026-11-03',
    metodo: 'TRANSFERENCIA',
    referencia: 'T-1',
    estado: 'VALIDADO',
    createdAt: '2026-11-03T10:00:00.000Z',
    updatedAt: '2026-11-03T10:00:00.000Z',
    recibo: { id: ID, codigo: 'RC-0123456789AB', estado: 'ANCLADO' },
    aplicaciones: [{ cuotaNumero: 2, monto: '120.00' }],
  };

  it('lleva las aplicaciones y el estado del recibo', () => {
    expect(miPagoDetalleSchema.safeParse(pago).success).toBe(true);
  });

  it('exige las aplicaciones y el estado del recibo', () => {
    expect(miPagoDetalleSchema.safeParse({ ...pago, aplicaciones: undefined }).success).toBe(false);
    expect(
      miPagoDetalleSchema.safeParse({ ...pago, recibo: { id: ID, codigo: 'RC-0123456789AB' } })
        .success,
    ).toBe(false);
  });
});

describe('miReciboSchema (HU-29, D19)', () => {
  const recibo = {
    id: ID,
    codigo: 'RC-0123456789AB',
    estado: 'ANCLADO',
    idOnchain: HEX32,
    hashRecibo: HEX32,
    txHash: null,
    creadoEn: '2026-11-03T10:00:00.000Z',
    enviadoEn: null,
    ancladoEn: '2026-11-03T10:00:10.000Z',
    numeroPoliza: 'POL-2026-001',
    monto: '120.00',
    fechaPago: '2026-11-03',
  };

  it('suma la póliza y el pago que el cliente reconoce', () => {
    expect(miReciboSchema.safeParse(recibo).success).toBe(true);
    expect(miReciboSchema.safeParse({ ...recibo, numeroPoliza: undefined }).success).toBe(false);
  });

  it('no filtra la sal, el payload ni el motivo de anulación', () => {
    expect(miReciboSchema.safeParse({ ...recibo, sal: HEX32 }).success).toBe(false);
    expect(
      miReciboSchema.safeParse({ ...recibo, motivoAnulacion: 'Error de captura' }).success,
    ).toBe(false);
  });
});
