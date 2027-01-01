import { Prisma } from '../../../../generated/prisma/client';
import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { PrismaPolizasRepository } from './prisma-polizas.repository';

/** Reloj fijo: el avance de D25 no depende del día en que corran las pruebas. */
const RELOJ: ClockPort = { ahora: () => new Date('2026-12-03T15:00:00.000Z') };
const crearRepositorio = (prisma: Record<string, unknown>) =>
  new PrismaPolizasRepository(prisma as unknown as PrismaService, RELOJ);

const DATOS = {
  clienteId: '22222222-2222-2222-2222-222222222222',
  aseguradoraId: '33333333-3333-3333-3333-333333333333',
  ramoId: '44444444-4444-4444-4444-444444444444',
  primaTotal: '1500.50',
  fechaInicio: '2026-01-01',
  fechaFin: '2026-12-31',
};

function pagoSinValidados() {
  return { aggregate: jest.fn().mockResolvedValue({ _sum: { monto: null } }) };
}

/** Prisma mínimo para los métodos que corren dentro de `$transaction`. */
function enTransaccion(tx: Record<string, unknown>) {
  return {
    ...tx,
    $transaction: jest.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) =>
      operacion(tx),
    ),
  };
}

describe('PrismaPolizasRepository', () => {
  it('genera el número POL-AAAA-NNNNN atómicamente desde secuencia_poliza al crear (HU-65)', async () => {
    const create = jest.fn().mockResolvedValue({ ...FILA, numero: 'POL-2026-00007' });
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ ultimoNumero: 7 }]),
      poliza: { create },
    };
    const prisma = enTransaccion(tx);
    const repositorio = crearRepositorio(prisma);

    const poliza = await repositorio.crear(DATOS);

    expect(poliza.numero).toBe('POL-2026-00007');
    const [plantilla, ...valores] = tx.$queryRaw.mock.calls[0] as [TemplateStringsArray, unknown[]];
    expect(plantilla.join('?')).toMatch(/INSERT INTO "secuencia_poliza"/);
    expect(valores).toEqual([2026]);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ numero: 'POL-2026-00007' }),
      }),
    );
  });

  it('409 POLIZA_MODIFICADA si la póliza dejó de estar vigente antes de escribir', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 0 });
    const prisma = enTransaccion({
      poliza: { updateMany },
      pago: { count: jest.fn().mockResolvedValue(0) },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'cuota-1' }]),
    });
    const repositorio = crearRepositorio(prisma);

    await expect(repositorio.cambiarEstado('1', 'CANCELADA')).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { motivo: 'POLIZA_MODIFICADA' },
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: '1', estado: 'VIGENTE' },
      data: { estado: 'CANCELADA' },
    });
  });

  it('al cambiar de estado bloquea las cuotas y recuenta los pagos VALIDADOS (arrastre de S5)', async () => {
    const conteos = [1, 2];
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx = {
      pago: { count: jest.fn(async () => conteos.shift() ?? 2) },
      poliza: { updateMany },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'cuota-1' }]),
    };
    const prisma = enTransaccion(tx);
    const repositorio = crearRepositorio(prisma);

    await expect(repositorio.cambiarEstado('1', 'VENCIDA')).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { motivo: 'POLIZA_MODIFICADA' },
    });
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('al cambiar la prima exige que no haya pagos validados en la misma escritura', async () => {
    const prisma = { poliza: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) } };
    const repositorio = crearRepositorio(prisma);

    await expect(repositorio.actualizar('1', { primaTotal: '10.00' })).rejects.toMatchObject({
      detalles: { motivo: 'POLIZA_MODIFICADA' },
    });
    expect(prisma.poliza.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: '1', estado: 'VIGENTE', pagos: { none: { estado: 'VALIDADO' } } },
      }),
    );
  });

  it('crea la póliza con su cuota única por la prima, en la misma escritura (D11)', async () => {
    const create = jest.fn().mockResolvedValue(FILA);
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ ultimoNumero: 1 }]),
      poliza: { create },
    };
    const prisma = enTransaccion(tx);
    const repositorio = crearRepositorio(prisma);

    await repositorio.crear(DATOS);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          numero: 'POL-2026-00001',
          cuotas: {
            create: {
              numero: 1,
              valor: '1500.50',
              fechaVencimiento: new Date('2026-01-01T00:00:00.000Z'),
            },
          },
        }),
      }),
    );
  });

  it('enMora sale del _count de cuotas VENCIDAS de la misma consulta (D15)', async () => {
    const prisma = {
      poliza: {
        findUnique: jest.fn().mockResolvedValue({ ...FILA, _count: { pagos: 0, cuotas: 1 } }),
      },
      pago: pagoSinValidados(),
    };
    const repositorio = crearRepositorio(prisma);

    const poliza = await repositorio.buscarPorId('1');

    expect(poliza?.enMora).toBe(true);
    expect(prisma.poliza.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          _count: {
            select: {
              pagos: { where: { estado: { in: ['VALIDADO', 'ANULADO'] } } },
              cuotas: { where: { estado: 'VENCIDA' } },
            },
          },
        }),
      }),
    );
  });

  it('expone el código del ramo desde el include existente, sin otra consulta (D1)', async () => {
    const prisma = {
      poliza: { findUnique: jest.fn().mockResolvedValue(FILA) },
      pago: pagoSinValidados(),
    };
    const repositorio = crearRepositorio(prisma);

    const poliza = await repositorio.buscarPorId('1');

    expect(poliza?.ramoCodigo).toBe('VIDA');
    expect(prisma.poliza.findUnique).toHaveBeenCalledTimes(1);
  });

  it('marca VENCIDA toda cuota PENDIENTE o PARCIAL vencida antes de hoy, en un updateMany (D14)', async () => {
    const prisma = { cuota: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) } };
    const repositorio = crearRepositorio(prisma);

    await expect(repositorio.marcarCuotasVencidas('2026-10-24')).resolves.toBe(2);
    expect(prisma.cuota.updateMany).toHaveBeenCalledWith({
      where: {
        estado: { in: ['PENDIENTE', 'PARCIAL'] },
        fechaVencimiento: { lt: new Date('2026-10-24T00:00:00.000Z') },
      },
      data: { estado: 'VENCIDA' },
    });
  });

  it('reemplaza el plan dentro de una transacción que vuelve a exigir cero pagos validados', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      pago: { count: jest.fn().mockResolvedValue(0) },
      poliza: { count: jest.fn().mockResolvedValue(1) },
      cuota: { deleteMany: jest.fn(), createMany: jest.fn() },
    };
    const prisma = {
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
      cuota: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const repositorio = crearRepositorio(prisma);
    const cuotas = [{ numero: 1, valor: '1500.50', fechaVencimiento: '2026-01-01' }];

    await repositorio.reemplazarCuotas('1', cuotas);

    // Un pago ANULADO deja aplicaciones revertidas que la FK Restrict no deja borrar.
    expect(tx.pago.count).toHaveBeenCalledWith({
      where: { polizaId: '1', estado: { in: ['VALIDADO', 'ANULADO'] } },
    });
    expect(tx.poliza.count).toHaveBeenCalledWith({ where: { id: '1', estado: 'VIGENTE' } });
    expect(tx.cuota.deleteMany).toHaveBeenCalledWith({ where: { polizaId: '1' } });
    expect(tx.cuota.createMany).toHaveBeenCalledWith({
      data: [
        {
          polizaId: '1',
          numero: 1,
          valor: '1500.50',
          fechaVencimiento: new Date('2026-01-01T00:00:00.000Z'),
        },
      ],
    });
  });

  it('cada cuota trae sus aplicaciones { pagoId, monto, fecha } en la misma consulta (D14)', async () => {
    const prisma = {
      cuota: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'c1',
            numero: 1,
            valor: new Prisma.Decimal('100'),
            valorPagado: new Prisma.Decimal('40'),
            fechaVencimiento: new Date('2026-11-01T00:00:00.000Z'),
            estado: 'PARCIAL',
            aplicaciones: [
              {
                pagoId: 'p1',
                monto: new Prisma.Decimal('40'),
                creadoEn: new Date('2026-10-02T15:00:00.000Z'),
              },
            ],
          },
        ]),
      },
    };
    const repositorio = crearRepositorio(prisma);

    const cuotas = await repositorio.listarCuotas('1');

    expect(cuotas[0]?.aplicaciones).toEqual([
      { pagoId: 'p1', monto: '40.00', fecha: '2026-10-02T15:00:00.000Z' },
    ]);
    expect(cuotas[0]?.valorPagado).toBe('40.00');
    expect(prisma.cuota.findMany).toHaveBeenCalledTimes(1);
  });

  it('al ajustar el plan por la vigencia actualiza las cuotas en sitio y no borra las que tienen aplicaciones (HU-36)', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      pago: { count: jest.fn().mockResolvedValue(0) },
      poliza: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      cuota: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ numero: 1, valorPagado: new Prisma.Decimal('0') }]),
        update: jest.fn(),
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
    };
    const prisma = {
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
      poliza: { findUniqueOrThrow: jest.fn().mockResolvedValue(FILA) },
      pago: pagoSinValidados(),
    };
    const repositorio = crearRepositorio(prisma);

    await repositorio.actualizar('1', { fechaInicio: '2099-02-01' }, [
      { numero: 1, valor: '1500.50', fechaVencimiento: '2099-02-01' },
    ]);

    expect(tx.cuota.deleteMany).not.toHaveBeenCalled();
    expect(tx.cuota.update).toHaveBeenCalledWith({
      where: { polizaId_numero: { polizaId: '1', numero: 1 } },
      data: {
        valor: '1500.50',
        fechaVencimiento: new Date('2099-02-01T00:00:00.000Z'),
        estado: 'PENDIENTE',
      },
    });
  });

  it('una cuota VENCIDA cuyo vencimiento se mueve al futuro deja de estarlo: PARCIAL si tiene abonos (revisión T20)', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      pago: { count: jest.fn().mockResolvedValue(0) },
      poliza: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      cuota: {
        findMany: jest.fn().mockResolvedValue([
          { numero: 1, valorPagado: new Prisma.Decimal('40') },
          { numero: 2, valorPagado: new Prisma.Decimal('0') },
        ]),
        update: jest.fn(),
      },
    };
    const prisma = {
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
      poliza: { findUniqueOrThrow: jest.fn().mockResolvedValue(FILA) },
      pago: pagoSinValidados(),
    };
    const repositorio = crearRepositorio(prisma);

    await repositorio.actualizar('1', { fechaInicio: '2000-01-01' }, [
      { numero: 1, valor: '100.00', fechaVencimiento: '2099-01-01' },
      { numero: 2, valor: '100.00', fechaVencimiento: '2000-01-01' },
    ]);

    const estados = tx.cuota.update.mock.calls.map(
      ([argumento]) => (argumento as { data: { estado: string } }).data.estado,
    );
    expect(estados).toEqual(['PARCIAL', 'VENCIDA']);
  });

  it('cobertura y condiciones en null borran la columna y ausentes no la tocan (D17)', async () => {
    const prisma = {
      poliza: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(FILA),
      },
      pago: pagoSinValidados(),
    };
    const repositorio = crearRepositorio(prisma);

    await repositorio.actualizar('1', { cobertura: null, condiciones: 'Nuevas' });

    const { data } = prisma.poliza.updateMany.mock.calls[0][0] as { data: object };
    expect(data).toEqual({ cobertura: null, condiciones: 'Nuevas' });
  });

  it('expone cobertura y condiciones guardadas (HU-51)', async () => {
    const prisma = {
      poliza: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ ...FILA, cobertura: 'Todo riesgo', condiciones: null }),
      },
      pago: pagoSinValidados(),
    };
    const repositorio = crearRepositorio(prisma);

    const poliza = await repositorio.buscarPorId('1');

    expect(poliza?.cobertura).toBe('Todo riesgo');
    expect(poliza?.condiciones).toBeNull();
  });

  it('cartera: excluye PAGADA, filtra por vencimiento, cliente y aseguradora, y ordena por vencimiento (D16)', async () => {
    const prisma = {
      cuota: {
        findMany: jest.fn().mockReturnValue([
          {
            id: 'c1',
            numero: 2,
            valor: new Prisma.Decimal('100'),
            valorPagado: new Prisma.Decimal('40.5'),
            fechaVencimiento: new Date('2026-10-22T00:00:00.000Z'),
            estado: 'PARCIAL',
            poliza: {
              id: 'p1',
              numero: 'POL-1',
              ramo: { nombre: 'Vehículos', codigo: 'VEHICULOS' },
              aseguradora: { nombre: 'Aseguradora del Pacífico C.A.' },
              cliente: {
                id: 'cl1',
                nombres: 'María',
                apellidos: 'Cabrera',
                razonSocial: null,
              },
            },
          },
        ]),
        count: jest.fn().mockReturnValue(1),
      },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = crearRepositorio(prisma);

    const { items, total } = await repositorio.listarCartera({
      vencimientoHasta: '2026-11-01',
      clienteId: 'cl1',
      aseguradoraId: 'as1',
      pagina: 2,
      porPagina: 10,
    });

    const where = {
      estado: { not: 'PAGADA' },
      fechaVencimiento: { lte: new Date('2026-11-01T00:00:00.000Z') },
      poliza: { estado: 'VIGENTE', clienteId: 'cl1', aseguradoraId: 'as1' },
    };
    expect(prisma.cuota.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where,
        orderBy: [{ fechaVencimiento: 'asc' }, { numero: 'asc' }, { id: 'asc' }],
        skip: 10,
        take: 10,
      }),
    );
    expect(prisma.cuota.count).toHaveBeenCalledWith({ where });
    expect(total).toBe(1);
    expect(items).toEqual([
      {
        cuotaId: 'c1',
        numero: 2,
        valor: '100.00',
        valorPagado: '40.50',
        fechaVencimiento: '2026-10-22',
        estado: 'PARCIAL',
        poliza: {
          id: 'p1',
          numero: 'POL-1',
          ramo: 'Vehículos',
          ramoCodigo: 'VEHICULOS',
          aseguradora: 'Aseguradora del Pacífico C.A.',
        },
        cliente: { id: 'cl1', nombre: 'María Cabrera' },
      },
    ]);
  });

  it('la cartera excluye las pólizas no VIGENTES aunque tengan cuotas impagas (Q18)', async () => {
    const prisma = {
      cuota: {
        findMany: jest.fn().mockReturnValue([]),
        count: jest.fn().mockReturnValue(0),
      },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = crearRepositorio(prisma);

    await repositorio.listarCartera({ pagina: 1, porPagina: 10 });

    const where = { estado: { not: 'PAGADA' }, poliza: { estado: 'VIGENTE' } };
    expect(prisma.cuota.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(prisma.cuota.count).toHaveBeenCalledWith({ where });
  });

  it('la página de 20 pólizas calcula todos los saldos con un solo groupBy (D6)', async () => {
    const filas = Array.from({ length: 20 }, (_, indice) => ({
      ...FILA,
      id: `p${indice}`,
      primaTotal: new Prisma.Decimal('100.00'),
    }));
    const groupBy = jest
      .fn()
      .mockResolvedValue([{ polizaId: 'p0', _sum: { monto: new Prisma.Decimal('40.00') } }]);
    const prisma = {
      poliza: {
        findMany: jest.fn().mockReturnValue(filas),
        count: jest.fn().mockReturnValue(filas.length),
      },
      pago: { groupBy },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = crearRepositorio(prisma);

    const pagina = await repositorio.listar({ orden: 'recientes', pagina: 1, porPagina: 20 });

    expect(groupBy).toHaveBeenCalledTimes(1);
    expect(groupBy).toHaveBeenCalledWith({
      by: ['polizaId'],
      where: { polizaId: { in: filas.map((fila) => fila.id) }, estado: 'VALIDADO' },
      _sum: { monto: true },
    });
    expect(pagina.items[0]?.saldo).toBe('60.00');
    expect(pagina.items[1]?.saldo).toBe('100.00');
  });

  it('el detalle calcula el saldo con aggregate y lo expone (D6)', async () => {
    const prisma = {
      poliza: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ ...FILA, primaTotal: new Prisma.Decimal('1500.50') }),
      },
      pago: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { monto: new Prisma.Decimal('500.50') } }),
      },
    };
    const repositorio = crearRepositorio(prisma);

    const poliza = await repositorio.buscarPorId('1');

    expect(poliza?.saldo).toBe('1000.00');
    expect(prisma.pago.aggregate).toHaveBeenCalledWith({
      where: { polizaId: '1', estado: 'VALIDADO' },
      _sum: { monto: true },
    });
  });

  it('reemplazar el plan bloquea las cuotas con FOR UPDATE antes de contar los pagos validados (Q16)', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'c1' }]),
      pago: { count: jest.fn().mockResolvedValue(1) },
      poliza: { count: jest.fn().mockResolvedValue(1) },
      cuota: { deleteMany: jest.fn(), createMany: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
    const repositorio = crearRepositorio(prisma);

    await expect(
      repositorio.reemplazarCuotas('1', [
        { numero: 1, valor: '1500.50', fechaVencimiento: '2026-01-01' },
      ]),
    ).rejects.toMatchObject({ codigo: 'CONFLICTO', detalles: { motivo: 'POLIZA_MODIFICADA' } });

    const [plantilla, ...valores] = tx.$queryRaw.mock.calls[0] as [TemplateStringsArray, unknown];
    expect(plantilla.join('?')).toMatch(/FROM "cuota"[\s\S]*FOR UPDATE/);
    expect(valores).toContain('1');
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.pago.count.mock.invocationCallOrder[0],
    );
    expect(tx.cuota.deleteMany).not.toHaveBeenCalled();
  });

  it('editar prima o vigencia bloquea las cuotas antes de la escritura condicional; si cambió, 409 POLIZA_MODIFICADA (Q16)', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'c1' }]),
      pago: { count: jest.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(1) },
      poliza: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      cuota: { findMany: jest.fn().mockResolvedValue([]), update: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
    const repositorio = crearRepositorio(prisma);

    await expect(
      repositorio.actualizar('1', { fechaInicio: '2099-02-01' }, [
        { numero: 1, valor: '1500.50', fechaVencimiento: '2099-02-01' },
      ]),
    ).rejects.toMatchObject({ codigo: 'CONFLICTO', detalles: { motivo: 'POLIZA_MODIFICADA' } });

    const [plantilla] = tx.$queryRaw.mock.calls[0] as [TemplateStringsArray];
    expect(plantilla.join('?')).toMatch(/FROM "cuota"[\s\S]*FOR UPDATE/);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.pago.count.mock.invocationCallOrder[1],
    );
    expect(tx.poliza.updateMany).not.toHaveBeenCalled();
    expect(tx.cuota.update).not.toHaveBeenCalled();
  });

  it('editar la vigencia con pagos validados previos conserva el plan y no responde 409 (Q16)', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'c1' }]),
      pago: { count: jest.fn().mockResolvedValue(1) },
      poliza: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      cuota: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ numero: 1, valorPagado: new Prisma.Decimal('0') }]),
        update: jest.fn(),
      },
    };
    const prisma = {
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
      poliza: { findUniqueOrThrow: jest.fn().mockResolvedValue(FILA) },
      pago: pagoSinValidados(),
    };
    const repositorio = crearRepositorio(prisma);

    await repositorio.actualizar('1', { fechaInicio: '2099-02-01' }, [
      { numero: 1, valor: '1500.50', fechaVencimiento: '2099-02-01' },
    ]);

    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.poliza.updateMany.mock.invocationCallOrder[0],
    );
    expect(tx.cuota.update).toHaveBeenCalled();
  });

  it('409 POLIZA_MODIFICADA si un pago se validó tras la comprobación del caso de uso (Q16)', async () => {
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      pago: { count: jest.fn().mockResolvedValue(1) },
      poliza: { count: jest.fn() },
      cuota: { deleteMany: jest.fn(), createMany: jest.fn() },
    };
    const prisma = { $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)) };
    const repositorio = crearRepositorio(prisma);

    await expect(
      repositorio.reemplazarCuotas('1', [
        { numero: 1, valor: '1.00', fechaVencimiento: '2026-01-01' },
      ]),
    ).rejects.toMatchObject({ codigo: 'CONFLICTO', detalles: { motivo: 'POLIZA_MODIFICADA' } });
    expect(tx.cuota.deleteMany).not.toHaveBeenCalled();
  });
});

const FILA = {
  id: '1',
  numero: 'POL-001',
  clienteId: DATOS.clienteId,
  aseguradoraId: DATOS.aseguradoraId,
  ramoId: DATOS.ramoId,
  ramo: { nombre: 'Vida', codigo: 'VIDA' },
  primaTotal: '1500.50',
  fechaInicio: new Date('2026-01-01T00:00:00.000Z'),
  fechaFin: new Date('2026-12-31T00:00:00.000Z'),
  estado: 'VIGENTE' as const,
  createdAt: new Date('2026-10-01T00:00:00.000Z'),
  updatedAt: new Date('2026-10-01T00:00:00.000Z'),
  cobertura: null,
  condiciones: null,
  _count: { pagos: 0, cuotas: 0 },
};

describe('PrismaPolizasRepository y el avance del portal (D19 y D25)', () => {
  /** Cuota 1 pagada, cuota 2 vencida y cuota 3 por vencer. */
  const CUOTAS = [
    {
      numero: 2,
      valor: new Prisma.Decimal('172.80'),
      valorPagado: new Prisma.Decimal('52.80'),
      fechaVencimiento: new Date('2020-11-01T00:00:00.000Z'),
      estado: 'VENCIDA' as const,
    },
    {
      numero: 3,
      valor: new Prisma.Decimal('172.80'),
      valorPagado: new Prisma.Decimal('0.00'),
      fechaVencimiento: new Date('2099-12-15T00:00:00.000Z'),
      estado: 'PENDIENTE' as const,
    },
  ];

  it('la lista del portal trae las cuotas no PAGADAS en la misma consulta y calcula el avance', async () => {
    const findMany = jest.fn().mockResolvedValue([{ ...FILA, cuotas: CUOTAS }]);
    const prisma = {
      poliza: { findMany, count: jest.fn().mockResolvedValue(1) },
      pago: { groupBy: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = crearRepositorio(prisma);

    const pagina = await repositorio.listar({
      clienteId: DATOS.clienteId,
      orden: 'recientes',
      pagina: 1,
      porPagina: 20,
      conCuotas: true,
    });

    const consulta = findMany.mock.calls[0][0] as {
      where: { clienteId?: string };
      include: { cuotas?: { where: { estado: { not: string } } } };
    };
    expect(consulta.where.clienteId).toBe(DATOS.clienteId);
    expect(consulta.include.cuotas?.where).toEqual({ estado: { not: 'PAGADA' } });
    expect(pagina.items[0].proximaCuota).toEqual({
      numero: 3,
      valor: '172.80',
      fechaVencimiento: '2099-12-15',
    });
    expect(pagina.items[0].cuotaVencida).toEqual({
      numero: 2,
      pendiente: '120.00',
      fechaVencimiento: '2020-11-01',
    });
  });

  it('sin cuotas cargadas el avance es null (listado del personal)', async () => {
    const prisma = {
      poliza: {
        findMany: jest.fn().mockResolvedValue([FILA]),
        count: jest.fn().mockResolvedValue(1),
      },
      pago: { groupBy: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = crearRepositorio(prisma);

    const pagina = await repositorio.listar({ orden: 'recientes', pagina: 1, porPagina: 20 });

    expect(pagina.items[0].proximaCuota).toBeNull();
    expect(pagina.items[0].cuotaVencida).toBeNull();
  });

  it('el detalle del portal filtra por cliente en el where y trae sus cuotas', async () => {
    const findFirst = jest.fn().mockResolvedValue({ ...FILA, cuotas: CUOTAS });
    const prisma = {
      poliza: { findFirst },
      pago: { aggregate: jest.fn().mockResolvedValue({ _sum: { monto: null } }) },
    };
    const repositorio = crearRepositorio(prisma);

    const poliza = await repositorio.buscarPorId('1', {
      clienteId: DATOS.clienteId,
      conCuotas: true,
    });

    const consulta = findFirst.mock.calls[0][0] as {
      where: { id: string; clienteId?: string };
      include: { cuotas?: unknown };
    };
    expect(consulta.where).toEqual({ id: '1', clienteId: DATOS.clienteId });
    expect(consulta.include.cuotas).toBeDefined();
    expect(poliza?.cuotaVencida?.numero).toBe(2);
  });

  it('una póliza ajena no aparece: el where no encuentra nada', async () => {
    const prisma = {
      poliza: { findFirst: jest.fn().mockResolvedValue(null) },
      pago: { aggregate: jest.fn().mockResolvedValue({ _sum: { monto: null } }) },
    };
    const repositorio = crearRepositorio(prisma);

    expect(await repositorio.buscarPorId('1', { clienteId: 'otro' })).toBeNull();
  });
});

describe('PrismaPolizasRepository y el reloj del avance (D25)', () => {
  it('decide la próxima cuota y la vencida con el ClockPort, no con la fecha del sistema', async () => {
    const cuotas = [
      {
        numero: 1,
        valor: new Prisma.Decimal('100.00'),
        valorPagado: new Prisma.Decimal('0.00'),
        fechaVencimiento: new Date('2000-06-01T00:00:00.000Z'),
        estado: 'PENDIENTE' as const,
      },
    ];
    const prisma = {
      poliza: {
        findMany: jest.fn().mockResolvedValue([{ ...FILA, cuotas }]),
        count: jest.fn().mockResolvedValue(1),
      },
      pago: { groupBy: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = new PrismaPolizasRepository(prisma as unknown as PrismaService, {
      ahora: () => new Date('2000-01-01T00:00:00.000Z'),
    });

    const pagina = await repositorio.listar({
      orden: 'recientes',
      pagina: 1,
      porPagina: 20,
      conCuotas: true,
    });

    expect(pagina.items[0].proximaCuota).toEqual({
      numero: 1,
      valor: '100.00',
      fechaVencimiento: '2000-06-01',
    });
    expect(pagina.items[0].cuotaVencida).toBeNull();
  });
});

describe('PrismaPolizasRepository: vencimiento automático (HU-66) y por vencer (HU-67)', () => {
  it('marcarPolizasVencidas marca VENCIDA y registra bitacora_auditoria con usuarioId null', async () => {
    const updateManyAndReturn = jest.fn().mockResolvedValue([{ id: 'p-1' }, { id: 'p-2' }]);
    const createMany = jest.fn().mockResolvedValue({ count: 2 });
    const tx = {
      poliza: { updateManyAndReturn },
      bitacoraAuditoria: { createMany },
    };
    const prisma = enTransaccion(tx);
    const repositorio = crearRepositorio(prisma);

    await expect(repositorio.marcarPolizasVencidas('2026-12-06')).resolves.toBe(2);
    expect(updateManyAndReturn).toHaveBeenCalledWith({
      where: { estado: 'VIGENTE', fechaFin: { lt: new Date('2026-12-06T00:00:00.000Z') } },
      data: { estado: 'VENCIDA' },
      select: { id: true },
    });
    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          usuarioId: null,
          accion: 'CAMBIAR_ESTADO',
          entidad: 'Poliza',
          entidadId: 'p-1',
          detalle: { estadoAnterior: 'VIGENTE', estadoNuevo: 'VENCIDA', origen: 'SISTEMA' },
        },
        {
          usuarioId: null,
          accion: 'CAMBIAR_ESTADO',
          entidad: 'Poliza',
          entidadId: 'p-2',
          detalle: { estadoAnterior: 'VIGENTE', estadoNuevo: 'VENCIDA', origen: 'SISTEMA' },
        },
      ],
    });
  });

  it('marcarPolizasVencidas es idempotente: con 0 vencidas no escribe en bitacora_auditoria', async () => {
    const createMany = jest.fn();
    const tx = {
      poliza: { updateManyAndReturn: jest.fn().mockResolvedValue([]) },
      bitacoraAuditoria: { createMany },
    };
    const prisma = enTransaccion(tx);
    const repositorio = crearRepositorio(prisma);

    await expect(repositorio.marcarPolizasVencidas('2026-12-06')).resolves.toBe(0);
    expect(createMany).not.toHaveBeenCalled();
  });

  it('listar con venceEnDias=30 fuerza estado VIGENTE, filtra [hoy, hoy+30] y ordena por fechaFin asc', async () => {
    const findMany = jest.fn().mockReturnValue([FILA]);
    const count = jest.fn().mockReturnValue(1);
    const prisma = {
      poliza: { findMany, count },
      pago: { groupBy: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = crearRepositorio(prisma);

    const pagina = await repositorio.listar({
      venceEnDias: 30,
      orden: 'recientes',
      pagina: 1,
      porPagina: 20,
    });

    const consulta = findMany.mock.calls[0][0] as {
      where: { estado?: string; fechaFin?: { gte?: Date; lte?: Date } };
      orderBy: unknown[];
    };
    expect(consulta.where.estado).toBe('VIGENTE');
    expect(consulta.where.fechaFin).toEqual({
      gte: new Date('2026-12-03T00:00:00.000Z'),
      lte: new Date('2027-01-02T00:00:00.000Z'),
    });
    expect(consulta.orderBy).toEqual([{ fechaFin: 'asc' }, { numero: 'asc' }]);
    // RELOJ es 2026-12-03, FILA.fechaFin es 2026-12-31 → 28 días
    expect(pagina.items[0].diasParaVencer).toBe(28);
  });

  it('diasParaVencer es null cuando la póliza no está VIGENTE', async () => {
    const prisma = {
      poliza: {
        findUnique: jest.fn().mockResolvedValue({ ...FILA, estado: 'VENCIDA' }),
      },
      pago: pagoSinValidados(),
    };
    const repositorio = crearRepositorio(prisma);

    const poliza = await repositorio.buscarPorId('1');

    expect(poliza?.diasParaVencer).toBeNull();
  });

  it('listar con filtro de vencimiento fuerza estado VIGENTE incluso si se envió otro estado (HU-67)', async () => {
    const findMany = jest.fn().mockReturnValue([]);
    const count = jest.fn().mockReturnValue(0);
    const prisma = {
      poliza: { findMany, count },
      pago: { groupBy: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = crearRepositorio(prisma);

    await repositorio.listar({
      venceEnDias: 30,
      estado: 'VENCIDA',
      orden: 'recientes',
      pagina: 1,
      porPagina: 20,
    });

    const consulta = findMany.mock.calls[0][0] as { where: { estado?: string } };
    expect(consulta.where.estado).toBe('VIGENTE');
  });

  it('listar filtra por ramo junto con el cliente, el estado y la búsqueda', async () => {
    const findMany = jest.fn().mockReturnValue([FILA]);
    const count = jest.fn().mockReturnValue(1);
    const prisma = {
      poliza: { findMany, count },
      pago: { groupBy: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = crearRepositorio(prisma);

    await repositorio.listar({
      ramoId: DATOS.ramoId,
      clienteId: DATOS.clienteId,
      estado: 'VIGENTE',
      q: 'POL-001',
      orden: 'recientes',
      pagina: 1,
      porPagina: 20,
    });

    const consulta = findMany.mock.calls[0][0] as {
      where: {
        ramoId?: string;
        clienteId?: string;
        estado?: string;
        numero?: { contains: string };
      };
    };
    expect(consulta.where.ramoId).toBe(DATOS.ramoId);
    expect(consulta.where.clienteId).toBe(DATOS.clienteId);
    expect(consulta.where.estado).toBe('VIGENTE');
    expect(consulta.where.numero).toEqual({ contains: 'POL-001', mode: 'insensitive' });
    expect(count).toHaveBeenCalledWith({ where: consulta.where });
  });

  it('sin ramoId el where no restringe por ramo', async () => {
    const findMany = jest.fn().mockReturnValue([FILA]);
    const count = jest.fn().mockReturnValue(1);
    const prisma = {
      poliza: { findMany, count },
      pago: { groupBy: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
    };
    const repositorio = crearRepositorio(prisma);

    await repositorio.listar({
      clienteId: DATOS.clienteId,
      orden: 'recientes',
      pagina: 1,
      porPagina: 20,
    });

    const consulta = findMany.mock.calls[0][0] as { where: { ramoId?: string } };
    expect(consulta.where.ramoId).toBeUndefined();
  });

  it('enMora es false cuando la póliza está CANCELADA aunque tenga cuotas vencidas (deuda S8)', async () => {
    const prisma = {
      poliza: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ ...FILA, estado: 'CANCELADA', _count: { pagos: 0, cuotas: 2 } }),
      },
      pago: pagoSinValidados(),
    };
    const repositorio = crearRepositorio(prisma);

    const poliza = await repositorio.buscarPorId('1');

    expect(poliza?.enMora).toBe(false);
  });

  it('crear con polizaAnteriorId enlaza la renovación y traduce P2002 a 409 POLIZA_YA_RENOVADA (HU-68)', async () => {
    const create = jest.fn().mockResolvedValue({
      ...FILA,
      id: '2',
      numero: 'POL-2026-00008',
      polizaAnterior: { id: '1', numero: 'POL-001' },
      renovacion: null,
    });
    const tx = {
      $queryRaw: jest.fn().mockResolvedValue([{ ultimoNumero: 8 }]),
      poliza: { create },
    };
    const prisma = enTransaccion(tx);
    const repositorio = crearRepositorio(prisma);

    const poliza = await repositorio.crear({ ...DATOS, polizaAnteriorId: '1' });
    expect(poliza.polizaAnterior).toEqual({ id: '1', numero: 'POL-001' });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ polizaAnteriorId: '1' }),
      }),
    );

    const p2002 = new Prisma.PrismaClientKnownRequestError('único', {
      code: 'P2002',
      clientVersion: 'test',
    });
    tx.poliza.create.mockRejectedValueOnce(p2002);
    await expect(repositorio.crear({ ...DATOS, polizaAnteriorId: '1' })).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { campo: 'polizaId', motivo: 'POLIZA_YA_RENOVADA' },
    });
  });
});
