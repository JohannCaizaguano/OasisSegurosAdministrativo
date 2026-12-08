import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { SolicitudTitular } from '../../domain/solicitud-titular';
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
  detalleCliente: 'Quiero una copia de mis datos',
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
    direccion: null,
    contactoAlterno: null,
    representanteLegal: null,
    busqueda: null,
    activo: false as const,
  },
  usuario: {
    email: `anonimizado+${CLIENTE}@invalid.local`,
    nombre: 'Titular anonimizado',
    activo: false as const,
  },
};

const FILA_ELIMINACION_ORIGINAL = {
  ...FILA_SOLICITUD,
  detalleCliente: 'Quiero una copia de mis datos',
  nota: 'Nota previa del personal',
  cliente: { nombres: 'Ana', apellidos: 'Pérez', razonSocial: null },
};

const FILA_ELIMINACION_ANONIMIZADA = {
  ...FILA_SOLICITUD,
  detalleCliente: '[Detalle anonimizado]',
  nota: DATOS_ELIMINACION.nota,
  cliente: { nombres: 'Titular', apellidos: 'anonimizado', razonSocial: null },
};

function crearPrisma(usuarioId: string | null = CUENTA) {
  const updateManySolicitud = jest.fn().mockResolvedValue({ count: 1 });
  const updateManyRecibo = jest.fn().mockResolvedValue({ count: 2 });
  const updateManyNota = jest.fn().mockResolvedValue({ count: 1 });
  // Simula la transacción: tras anonimizar, la relectura devuelve la fila ya limpia.
  let anonimizado = false;
  const updateCliente = jest.fn(async () => {
    anonimizado = true;
    return { id: CLIENTE };
  });
  const updateUsuario = jest.fn().mockResolvedValue({ id: usuarioId });
  const findUniqueOrThrow = jest.fn(async (argumento: { select?: unknown }) =>
    argumento.select
      ? { clienteId: CLIENTE }
      : anonimizado
        ? FILA_ELIMINACION_ANONIMIZADA
        : FILA_ELIMINACION_ORIGINAL,
  );
  const tx = {
    solicitudTitular: {
      updateMany: updateManySolicitud,
      findUniqueOrThrow,
    },
    cliente: { update: updateCliente },
    notaCliente: { updateMany: updateManyNota },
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
    updateManyNota,
    updateCliente,
    updateUsuario,
    findUniqueOrThrow,
  };
}

describe('PrismaSolicitudesTitularRepository (D13)', () => {
  it('resuelve la solicitud, anonimiza cliente y cuenta, y vacía la sal de los recibos en una transacción', async () => {
    const {
      prisma,
      updateManySolicitud,
      updateManyRecibo,
      updateManyNota,
      updateCliente,
      updateUsuario,
    } = crearPrisma();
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
    expect(updateManySolicitud).toHaveBeenCalledWith({
      where: { clienteId: CLIENTE },
      data: { detalleCliente: '[Detalle anonimizado]' },
    });
    expect(updateCliente).toHaveBeenCalledWith({
      where: { id: CLIENTE },
      data: DATOS_ELIMINACION.cliente,
    });
    expect(updateManyRecibo).toHaveBeenCalledWith({
      where: { pago: { poliza: { clienteId: CLIENTE } } },
      data: { sal: '', payloadCanonico: '', anonimizadoEn: AHORA },
    });
    expect(updateManyNota).toHaveBeenCalledWith({
      where: { clienteId: CLIENTE },
      data: { contenido: '[Nota anonimizada]' },
    });
    expect(updateUsuario).toHaveBeenCalledWith({
      where: { id: CUENTA },
      data: DATOS_ELIMINACION.usuario,
    });
    expect(resultado.usuarioId).toBe(CUENTA);
    expect(resultado.solicitud.estado).toBe('RESUELTA');
  });

  it('la respuesta de la eliminación no expone el detalle ni los datos originales del titular (LOPDP)', async () => {
    const { prisma } = crearPrisma();
    const repo = new PrismaSolicitudesTitularRepository(prisma);

    const resultado = await repo.eliminarTitular(DATOS_ELIMINACION);

    expect(resultado.solicitud.detalleCliente).toBe('[Detalle anonimizado]');
    expect(resultado.solicitud.nota).toBe(DATOS_ELIMINACION.nota);
    expect(resultado.solicitud.clienteNombre).toBe('Titular anonimizado');
    const respuesta = JSON.stringify(resultado);
    expect(respuesta).not.toContain('copia de mis datos');
    expect(respuesta).not.toContain('Nota previa del personal');
    expect(respuesta).not.toContain('Ana Pérez');
  });

  it('al eliminar, el detalle del cliente no sobrevive en sus solicitudes (LOPDP, I-2)', async () => {
    const { prisma, updateManySolicitud } = crearPrisma();
    const repo = new PrismaSolicitudesTitularRepository(prisma);

    await repo.eliminarTitular(DATOS_ELIMINACION);

    const anonimizacion = updateManySolicitud.mock.calls
      .map(
        ([argumento]) =>
          argumento as { where?: { clienteId?: string }; data?: Record<string, unknown> },
      )
      .find((argumento) => argumento.where?.clienteId === CLIENTE);
    expect(anonimizacion?.data?.detalleCliente).toBe('[Detalle anonimizado]');
    expect(anonimizacion?.data?.detalleCliente).not.toContain('copia de mis datos');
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

  it('devuelve null para un cliente inexistente', async () => {
    const repo = new PrismaSolicitudesTitularRepository({
      cliente: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService);

    expect(await repo.datosDelTitular(CLIENTE)).toBeNull();
  });

  it('pagina y filtra por tipo, estado y texto sin tildes, ordenando por vencimiento', async () => {
    const findMany = jest.fn().mockResolvedValue([FILA_SOLICITUD]);
    const count = jest.fn().mockResolvedValue(1);
    const repo = new PrismaSolicitudesTitularRepository({
      solicitudTitular: { findMany, count },
      $transaction: jest.fn(async (operaciones: Promise<unknown>[]) => Promise.all(operaciones)),
    } as unknown as PrismaService);

    const pagina = await repo.listar({
      tipo: 'ELIMINACION',
      estado: 'RESUELTA',
      q: 'Pérez',
      pagina: 2,
      porPagina: 10,
    });

    const consulta = findMany.mock.calls[0][0] as {
      where: Record<string, unknown>;
      skip: number;
      take: number;
      orderBy: unknown;
    };
    expect(consulta.where).toMatchObject({ tipo: 'ELIMINACION', estado: 'RESUELTA' });
    expect(JSON.stringify(consulta.where)).toContain('perez');
    expect(consulta).toMatchObject({
      skip: 10,
      take: 10,
      orderBy: [{ venceEn: 'asc' }, { id: 'asc' }],
    });
    expect(pagina).toMatchObject({ total: 1 });
    expect(pagina.items[0]?.clienteNombre).toBe('Titular anonimizado');
  });
});

describe('PrismaSolicitudesTitularRepository (detalle del cliente)', () => {
  it('guarda el detalle del cliente y deja la nota vacía al crear', async () => {
    const create = jest.fn().mockResolvedValue(FILA_SOLICITUD);
    const repo = new PrismaSolicitudesTitularRepository({
      solicitudTitular: { create },
    } as unknown as PrismaService);
    const solicitud = SolicitudTitular.nueva({
      id: SOLICITUD,
      clienteId: CLIENTE,
      clienteNombre: 'Titular anonimizado',
      tipo: 'ACCESO',
      recibidaEn: new Date('2026-11-16T15:00:00.000Z'),
      detalleCliente: 'Quiero una copia de mis datos',
    });

    await repo.crear(solicitud);

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          detalleCliente: 'Quiero una copia de mis datos',
          nota: null,
        }),
      }),
    );
  });

  it('al resolver escribe la nota y no toca el detalle del cliente', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const findUniqueOrThrow = jest.fn().mockResolvedValue(FILA_SOLICITUD);
    const tx = { solicitudTitular: { updateMany, findUniqueOrThrow } };
    const repo = new PrismaSolicitudesTitularRepository({
      $transaction: jest.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) =>
        operacion(tx),
      ),
    } as unknown as PrismaService);

    const resultado = await repo.resolver(SOLICITUD, {
      resueltaPorId: USUARIO,
      resueltaEn: AHORA,
      nota: 'Se entregó el archivo',
    });

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: SOLICITUD, estado: 'PENDIENTE' },
      data: {
        estado: 'RESUELTA',
        resueltaEn: AHORA,
        resueltaPorId: USUARIO,
        nota: 'Se entregó el archivo',
      },
    });
    expect(resultado.detalleCliente).toBe('Quiero una copia de mis datos');
    expect(resultado.nota).toBe('Solicitud del titular');
  });
});
