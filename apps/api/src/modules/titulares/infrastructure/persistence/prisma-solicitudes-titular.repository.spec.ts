import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { PrismaSolicitudesTitularRepository } from './prisma-solicitudes-titular.repository';

const CLIENTE = '22222222-2222-2222-2222-222222222222';
const SOLICITUD = '11111111-1111-1111-1111-111111111111';
const CUENTA = '44444444-4444-4444-4444-444444444444';
const USUARIO = '33333333-3333-3333-3333-333333333333';
const AHORA = new Date('2026-11-20T10:00:00.000Z');

const FILA_SOLICITUD = {
  id: SOLICITUD,
  clienteId: CLIENTE,
  tipo: 'ELIMINACION',
  estado: 'RESUELTA',
  recibidaEn: new Date('2026-11-16T15:00:00.000Z'),
  venceEn: new Date('2026-11-26T15:00:00.000Z'),
  resueltaEn: AHORA,
  resueltaPorId: USUARIO,
  nota: 'Solicitud del titular',
  cliente: { nombres: 'Titular', apellidos: 'anonimizado', razonSocial: null },
};

const DATOS_ELIMINACION = {
  solicitudId: SOLICITUD,
  resueltaPorId: USUARIO,
  resueltaEn: AHORA,
  nota: 'Solicitud del titular',
  cliente: {
    tipoPersona: 'NATURAL' as const,
    nombres: 'Titular',
    apellidos: 'anonimizado',
    razonSocial: null,
    identificacion: 'ANON-9f8e7d6c',
    email: `anonimizado+${CLIENTE}@invalid.local`,
    telefono: null,
    busqueda: null,
    activo: false as const,
  },
  usuario: {
    email: `anonimizado+${CLIENTE}@invalid.local`,
    nombre: 'Titular anonimizado',
    activo: false as const,
  },
};

function crearPrisma(usuarioId: string | null = CUENTA) {
  const updateManySolicitud = jest.fn().mockResolvedValue({ count: 1 });
  const updateManyRecibo = jest.fn().mockResolvedValue({ count: 2 });
  const updateCliente = jest.fn().mockResolvedValue({ id: CLIENTE });
  const updateUsuario = jest.fn().mockResolvedValue({ id: usuarioId });
  const tx = {
    solicitudTitular: {
      updateMany: updateManySolicitud,
      findUniqueOrThrow: jest.fn().mockResolvedValue(FILA_SOLICITUD),
    },
    cliente: { update: updateCliente },
    recibo: { updateMany: updateManyRecibo },
    usuario: {
      findUnique: jest.fn().mockResolvedValue(usuarioId ? { id: usuarioId } : null),
      update: updateUsuario,
    },
  };
  const prisma = {
    $transaction: jest.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) =>
      operacion(tx),
    ),
  };
  return {
    prisma: prisma as unknown as PrismaService,
    tx,
    updateManySolicitud,
    updateManyRecibo,
    updateCliente,
    updateUsuario,
  };
}

describe('PrismaSolicitudesTitularRepository (D13)', () => {
  it('resuelve la solicitud, anonimiza cliente y cuenta, y vacía la sal de los recibos en una transacción', async () => {
    const { prisma, updateManySolicitud, updateManyRecibo, updateCliente, updateUsuario } =
      crearPrisma();
    const repo = new PrismaSolicitudesTitularRepository(prisma);

    const resultado = await repo.eliminarTitular(DATOS_ELIMINACION);

    expect(updateManySolicitud).toHaveBeenCalledWith({
      where: { id: SOLICITUD, estado: 'PENDIENTE' },
      data: {
        estado: 'RESUELTA',
        resueltaEn: AHORA,
        resueltaPorId: USUARIO,
        nota: 'Solicitud del titular',
      },
    });
    expect(updateCliente).toHaveBeenCalledWith({
      where: { id: CLIENTE },
      data: DATOS_ELIMINACION.cliente,
    });
    expect(updateManyRecibo).toHaveBeenCalledWith({
      where: { pago: { poliza: { clienteId: CLIENTE } } },
      data: { sal: '', payloadCanonico: '', anonimizadoEn: AHORA },
    });
    expect(updateUsuario).toHaveBeenCalledWith({
      where: { id: CUENTA },
      data: DATOS_ELIMINACION.usuario,
    });
    expect(resultado.usuarioId).toBe(CUENTA);
    expect(resultado.solicitud.estado).toBe('RESUELTA');
  });

  it('no anonimiza si la solicitud ya no está pendiente (422)', async () => {
    const { prisma, updateManySolicitud, updateCliente } = crearPrisma();
    updateManySolicitud.mockResolvedValue({ count: 0 });
    const repo = new PrismaSolicitudesTitularRepository(prisma);

    await expect(repo.eliminarTitular(DATOS_ELIMINACION)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'SOLICITUD_YA_RESUELTA' },
    });
    expect(updateCliente).not.toHaveBeenCalled();
  });

  it('exporta los datos personales con la cobertura de las pólizas y sin sal ni payload', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      id: CLIENTE,
      tipoIdentificacion: 'CEDULA',
      identificacion: '1710034065',
      nombres: 'Ana',
      apellidos: 'Pérez',
      razonSocial: null,
      email: 'ana@example.com',
      telefono: null,
      activo: true,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      polizas: [
        {
          numero: 'POL-1',
          primaTotal: { toFixed: () => '518.40' },
          cobertura: 'Muerte accidental',
          condiciones: null,
          fechaInicio: new Date('2026-01-01T00:00:00.000Z'),
          fechaFin: new Date('2027-01-01T00:00:00.000Z'),
          estado: 'VIGENTE',
          ramo: { nombre: 'Vida' },
          aseguradora: { nombre: 'Aseguradora Uno' },
          pagos: [
            {
              monto: { toFixed: () => '120.00' },
              fechaPago: new Date('2026-02-01T00:00:00.000Z'),
              referencia: 'TRF-1',
              estado: 'VALIDADO',
              validadoEn: new Date('2026-02-02T00:00:00.000Z'),
              rechazadoEn: null,
              metodoPago: { codigo: 'TRANSFERENCIA' },
              recibo: {
                codigo: 'RC-ABC123ABC123',
                estado: 'ANCLADO',
                creadoEn: new Date('2026-02-02T00:00:00.000Z'),
                ancladoEn: new Date('2026-02-02T00:01:00.000Z'),
                anuladoEn: null,
              },
            },
          ],
        },
      ],
    });
    const repo = new PrismaSolicitudesTitularRepository({
      cliente: { findUnique },
    } as unknown as PrismaService);

    const datos = await repo.datosDelTitular(CLIENTE);

    expect(datos?.cliente.identificacion).toBe('1710034065');
    expect(datos?.polizas[0]).toMatchObject({ numero: 'POL-1', cobertura: 'Muerte accidental' });
    expect(datos?.pagos[0]).toEqual({
      numeroPoliza: 'POL-1',
      monto: '120.00',
      fechaPago: '2026-02-01',
      metodo: 'TRANSFERENCIA',
      referencia: 'TRF-1',
      estado: 'VALIDADO',
      validadoEn: '2026-02-02T00:00:00.000Z',
      rechazadoEn: null,
    });
    expect(datos?.recibos[0]).toEqual({
      codigo: 'RC-ABC123ABC123',
      estado: 'ANCLADO',
      creadoEn: '2026-02-02T00:00:00.000Z',
      ancladoEn: '2026-02-02T00:01:00.000Z',
      anuladoEn: null,
    });
    const seleccion = findUnique.mock.calls[0][0] as {
      include: { polizas: { include: { pagos: { include: { recibo: { select: object } } } } } };
    };
    expect(Object.keys(seleccion.include.polizas.include.pagos.include.recibo.select)).toEqual([
      'codigo',
      'estado',
      'creadoEn',
      'ancladoEn',
      'anuladoEn',
    ]);
  });

  it('devuelve null para un cliente inexistente y ordena el listado por vencimiento', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const repo = new PrismaSolicitudesTitularRepository({
      cliente: { findUnique: jest.fn().mockResolvedValue(null) },
      solicitudTitular: { findMany },
    } as unknown as PrismaService);

    expect(await repo.datosDelTitular(CLIENTE)).toBeNull();
    expect(await repo.listar()).toEqual([]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ orderBy: { venceEn: 'asc' } }));
  });
});
