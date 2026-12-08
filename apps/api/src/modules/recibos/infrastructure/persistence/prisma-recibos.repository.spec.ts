import { Prisma } from '../../../../generated/prisma/client';
import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { PrismaRecibosRepository } from './prisma-recibos.repository';

const FILA = {
  codigo: 'RC-ABC123ABC123',
  estado: 'ANCLADO' as const,
  creadoEn: new Date('2026-09-01T12:00:00.000Z'),
  ancladoEn: new Date('2026-09-01T12:00:20.000Z'),
  txHash: `0x${'aa'.repeat(32)}`,
  pago: {
    monto: new Prisma.Decimal('120.1'),
    fechaPago: new Date('2026-09-01T00:00:00.000Z'),
    referencia: 'TRF-1',
    metodoPago: { codigo: 'TRANSFERENCIA' },
    poliza: {
      numero: 'POL-1',
      clienteId: '44444444-4444-4444-4444-444444444444',
      ramo: { nombre: 'Vehículos' },
      aseguradora: { nombre: 'Aseguradora del Pacífico C.A.' },
      cliente: {
        identificacion: '1790012345001',
        nombres: null,
        apellidos: null,
        razonSocial: 'Comercial Andina S.A.',
      },
    },
  },
};

describe('PrismaRecibosRepository.listar (HU-10)', () => {
  it('filtra por el cliente de la póliza sin perder el filtro de estado (D7)', async () => {
    const findMany = jest.fn().mockReturnValue([]);
    const prisma = {
      recibo: { findMany, count: jest.fn().mockReturnValue(0) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repo = new PrismaRecibosRepository(prisma as unknown as PrismaService);

    await repo.listar({ estado: 'ANCLADO', clienteId: 'c1', pagina: 1, porPagina: 20 });

    const where = {
      estado: 'ANCLADO',
      pago: { poliza: { clienteId: 'c1' } },
    };
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(prisma.recibo.count).toHaveBeenCalledWith({ where });
  });

  it('sin clienteId no filtra por cliente', async () => {
    const findMany = jest.fn().mockReturnValue([]);
    const prisma = {
      recibo: { findMany, count: jest.fn().mockReturnValue(0) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repo = new PrismaRecibosRepository(prisma as unknown as PrismaService);

    await repo.listar({ pagina: 1, porPagina: 20 });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { estado: undefined } }),
    );
  });

  it('varios estados se aplican como `estado IN (...)` junto con los demás filtros (I-4)', async () => {
    const findMany = jest.fn().mockReturnValue([]);
    const prisma = {
      recibo: { findMany, count: jest.fn().mockReturnValue(0) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repo = new PrismaRecibosRepository(prisma as unknown as PrismaService);

    await repo.listar({
      estados: ['ENVIADO', 'PENDIENTE_ANCLAJE'],
      clienteId: 'c1',
      q: 'POL-1',
      pagina: 1,
      porPagina: 20,
    });

    const where = {
      estado: { in: ['ENVIADO', 'PENDIENTE_ANCLAJE'] },
      pago: { poliza: { clienteId: 'c1' } },
      OR: [
        { codigo: { contains: 'POL-1', mode: 'insensitive' } },
        { pago: { poliza: { numero: { contains: 'POL-1', mode: 'insensitive' } } } },
        {
          pago: {
            poliza: { cliente: { busqueda: { contains: 'pol-1', mode: 'insensitive' } } },
          },
        },
      ],
    };
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(prisma.recibo.count).toHaveBeenCalledWith({ where });
  });
});

describe('PrismaRecibosRepository.buscarImprimible (HU-25)', () => {
  it('lee pago, póliza, ramo, aseguradora y cliente en una sola consulta', async () => {
    const prisma = { recibo: { findUnique: jest.fn().mockResolvedValue(FILA) } };
    const repo = new PrismaRecibosRepository(prisma as unknown as PrismaService);

    const datos = await repo.buscarImprimible('id-1');

    expect(prisma.recibo.findUnique).toHaveBeenCalledTimes(1);
    expect(datos).toEqual({
      codigo: 'RC-ABC123ABC123',
      estado: 'ANCLADO',
      creadoEn: '2026-09-01T12:00:00.000Z',
      ancladoEn: '2026-09-01T12:00:20.000Z',
      txHash: FILA.txHash,
      pago: {
        monto: '120.10',
        fechaPago: '2026-09-01',
        metodo: 'TRANSFERENCIA',
        referencia: 'TRF-1',
      },
      poliza: {
        numero: 'POL-1',
        ramo: 'Vehículos',
        aseguradora: 'Aseguradora del Pacífico C.A.',
        clienteId: '44444444-4444-4444-4444-444444444444',
      },
      cliente: { nombre: 'Comercial Andina S.A.', identificacion: '1790012345001' },
    });
  });

  it('devuelve null si el recibo no existe', async () => {
    const prisma = { recibo: { findUnique: jest.fn().mockResolvedValue(null) } };
    const repo = new PrismaRecibosRepository(prisma as unknown as PrismaService);

    await expect(repo.buscarImprimible('id-1')).resolves.toBeNull();
  });
});

describe('PrismaRecibosRepository.anular (HU-27, D17)', () => {
  const RECIBO_ID = '11111111-1111-1111-1111-111111111111';
  const PAGO_ID = '22222222-2222-2222-2222-222222222222';
  const POLIZA_ID = '33333333-3333-3333-3333-333333333333';
  const ANULADO_EN = new Date('2026-12-02T15:00:00.000Z');

  const FILA_RECIBO = {
    id: RECIBO_ID,
    codigo: 'RC-ABC123ABC123',
    pagoId: PAGO_ID,
    idOnchain: `0x${'11'.repeat(32)}`,
    hashRecibo: `0x${'22'.repeat(32)}`,
    sal: `0x${'33'.repeat(32)}`,
    payloadCanonico: '{"codigo":"RC-ABC123ABC123"}',
    estado: 'ANULADO' as const,
    txHash: null,
    blockNumber: null,
    gasUsed: null,
    effectiveGasPrice: null,
    chainId: 80002,
    contractAddress: '0x0000000000000000000000000000000000000009',
    intentos: 0,
    ultimoError: null,
    creadoEn: new Date('2026-12-01T12:00:00.000Z'),
    enviadoEn: null,
    ancladoEn: new Date('2026-12-01T12:00:20.000Z'),
    motivoAnulacion: 'Pago duplicado',
    motivoHash: `0x${'66'.repeat(32)}`,
    anuladoPorId: 'u-1',
    anuladoEn: ANULADO_EN,
    anonimizadoEn: null,
    pago: { poliza: { numero: 'POL-1', clienteId: 'c-1' } },
  };

  function crear() {
    const updateManyRecibo = jest.fn().mockResolvedValue({ count: 1 });
    const updatePago = jest.fn().mockResolvedValue({ id: PAGO_ID });
    const updateManyAplicacion = jest.fn().mockResolvedValue({ count: 2 });
    const updateCuota = jest.fn().mockResolvedValue({ id: 'cuota-1' });
    const queryRaw = jest
      .fn()
      // Bloqueo de las cuotas de la póliza.
      .mockResolvedValueOnce([{ id: 'cuota-1' }])
      // Cuotas a recalcular.
      .mockResolvedValueOnce([
        {
          id: 'cuota-1',
          numero: 1,
          valor: new Prisma.Decimal('120.00'),
          fechaVencimiento: new Date('2026-10-01T00:00:00.000Z'),
        },
      ])
      // Aplicaciones no revertidas por cuota: la del pago anulado ya no cuenta.
      .mockResolvedValueOnce([]);
    const tx = {
      recibo: {
        updateMany: updateManyRecibo,
        findUniqueOrThrow: jest.fn().mockResolvedValue(FILA_RECIBO),
      },
      pago: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({ polizaId: POLIZA_ID }),
        update: updatePago,
      },
      aplicacionPago: { updateMany: updateManyAplicacion },
      cuota: { update: updateCuota },
      $queryRaw: queryRaw,
    };
    const prisma = {
      $transaction: jest.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) =>
        operacion(tx),
      ),
    };
    const repo = new PrismaRecibosRepository(prisma as unknown as PrismaService);
    return { repo, updateManyRecibo, updatePago, updateManyAplicacion, updateCuota, queryRaw };
  }

  const DATOS = {
    reciboId: RECIBO_ID,
    pagoId: PAGO_ID,
    motivo: 'Pago duplicado',
    motivoHash: `0x${'66'.repeat(32)}`,
    anuladoPorId: 'u-1',
    anuladoEn: ANULADO_EN,
  };

  it('anula el recibo, el pago y sus aplicaciones, y devuelve el valor a las cuotas', async () => {
    const { repo, updateManyRecibo, updatePago, updateManyAplicacion, updateCuota } = crear();

    const recibo = await repo.anular(DATOS);

    expect(updateManyRecibo).toHaveBeenCalledWith({
      where: { id: RECIBO_ID, estado: 'ANCLADO' },
      data: {
        estado: 'ANULADO',
        motivoAnulacion: 'Pago duplicado',
        motivoHash: `0x${'66'.repeat(32)}`,
        anuladoPorId: 'u-1',
        anuladoEn: ANULADO_EN,
      },
    });
    expect(updatePago).toHaveBeenCalledWith({
      where: { id: PAGO_ID },
      data: { estado: 'ANULADO' },
    });
    expect(updateManyAplicacion).toHaveBeenCalledWith({
      where: { pagoId: PAGO_ID, revertidaEn: null },
      data: { revertidaEn: ANULADO_EN },
    });
    // Sin aplicaciones vigentes la cuota vuelve a cero y, con su fecha pasada, queda VENCIDA.
    expect(updateCuota).toHaveBeenCalledWith({
      where: { id: 'cuota-1' },
      data: { valorPagado: '0.00', estado: 'VENCIDA' },
    });
    expect(recibo.estado).toBe('ANULADO');
    expect(recibo.motivoHash).toBe(`0x${'66'.repeat(32)}`);
  });

  it('recalcula con las aplicaciones no revertidas (invariante de ADR-020)', async () => {
    const { repo, updateCuota, queryRaw } = crear();

    await repo.anular(DATOS);

    const consulta = (queryRaw.mock.calls[2] as [TemplateStringsArray]).flat().join(' ');
    expect(consulta).toContain('revertida_en');
    expect(consulta).toContain('IS NULL');
    expect(updateCuota).toHaveBeenCalledTimes(1);
  });

  it('un recibo que dejó de estar ANCLADO responde 422 y no toca el pago', async () => {
    const { repo, updateManyRecibo, updatePago } = crear();
    updateManyRecibo.mockResolvedValue({ count: 0 });

    await expect(repo.anular(DATOS)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'RECIBO_NO_ANCLADO' },
    });
    expect(updatePago).not.toHaveBeenCalled();
  });
});

describe('PrismaRecibosRepository: recibos del portal (D19)', () => {
  const FILA_CLIENTE = {
    id: '11111111-1111-4111-8111-111111111111',
    codigo: 'RC-ABC123ABC123',
    estado: 'ANCLADO' as const,
    idOnchain: `0x${'11'.repeat(32)}`,
    hashRecibo: `0x${'22'.repeat(32)}`,
    txHash: `0x${'aa'.repeat(32)}`,
    creadoEn: new Date('2026-11-01T12:00:00.000Z'),
    enviadoEn: null,
    ancladoEn: new Date('2026-11-01T12:00:20.000Z'),
    pago: {
      monto: new Prisma.Decimal('120.00'),
      fechaPago: new Date('2026-11-01T00:00:00.000Z'),
      poliza: { numero: 'POL-1' },
    },
  };

  it('lista con el cliente en el where y sin leer la sal ni el payload', async () => {
    const findMany = jest.fn().mockResolvedValue([FILA_CLIENTE]);
    const prisma = {
      recibo: { findMany, count: jest.fn().mockResolvedValue(1) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repo = new PrismaRecibosRepository(prisma as unknown as PrismaService);

    const pagina = await repo.listarDelCliente({
      clienteId: 'c-1',
      estado: 'ANCLADO',
      pagina: 1,
      porPagina: 20,
    });

    const consulta = findMany.mock.calls[0][0] as {
      where: { pago: { poliza: { clienteId: string } } };
      select: Record<string, unknown>;
    };
    expect(consulta.where).toEqual({
      estado: 'ANCLADO',
      pago: { poliza: { clienteId: 'c-1' } },
    });
    expect(consulta.select).not.toHaveProperty('sal');
    expect(consulta.select).not.toHaveProperty('payloadCanonico');
    expect(pagina.items[0]).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      codigo: 'RC-ABC123ABC123',
      estado: 'ANCLADO',
      idOnchain: `0x${'11'.repeat(32)}`,
      hashRecibo: `0x${'22'.repeat(32)}`,
      txHash: `0x${'aa'.repeat(32)}`,
      creadoEn: '2026-11-01T12:00:00.000Z',
      enviadoEn: null,
      ancladoEn: '2026-11-01T12:00:20.000Z',
      numeroPoliza: 'POL-1',
      monto: '120.00',
      fechaPago: '2026-11-01',
    });
  });

  it('el recibo de otro cliente no se encuentra: el cliente va en el where', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const repo = new PrismaRecibosRepository({
      recibo: { findFirst },
    } as unknown as PrismaService);

    expect(await repo.buscarDelCliente('r-1', 'c-1')).toBeNull();
    expect(findFirst.mock.calls[0][0]).toMatchObject({
      where: { id: 'r-1', pago: { poliza: { clienteId: 'c-1' } } },
    });
  });
});
