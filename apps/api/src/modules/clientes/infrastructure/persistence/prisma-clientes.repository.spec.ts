import { Prisma } from '../../../../generated/prisma/client';
import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { PrismaClientesRepository } from './prisma-clientes.repository';

describe('PrismaClientesRepository', () => {
  it('busca cada palabra normalizada contra la columna busqueda (D8)', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      cliente: { findMany, count: jest.fn().mockResolvedValue(0) },
      $transaction: jest.fn((operaciones: Promise<unknown>[]) => Promise.all(operaciones)),
    };
    const repositorio = new PrismaClientesRepository(prisma as unknown as PrismaService);

    await repositorio.listar({ q: ' José  PÉREZ ', activo: true, pagina: 1, porPagina: 20 });

    const consulta = findMany.mock.calls[0][0] as {
      where: { activo?: boolean; AND?: object[] };
    };
    expect(consulta.where.activo).toBe(true);
    expect(consulta.where.AND).toEqual([
      { busqueda: { contains: 'jose' } },
      { busqueda: { contains: 'perez' } },
    ]);
  });

  it('escribe la copia normalizada al crear (D8)', async () => {
    const create = jest.fn().mockResolvedValue({
      id: 'c1',
      tipoPersona: 'NATURAL',
      tipoIdentificacion: 'CEDULA',
      identificacion: '1710034065',
      nombres: 'Ana',
      apellidos: 'Pérez',
      razonSocial: null,
      email: 'ana@example.com',
      telefono: null,
      activo: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const repositorio = new PrismaClientesRepository({
      cliente: { create },
    } as unknown as PrismaService);

    await repositorio.crear({
      tipoIdentificacion: 'CEDULA',
      identificacion: '1710034065',
      nombres: 'Ana',
      apellidos: 'Pérez',
      email: 'ana@example.com',
    });

    expect(create.mock.calls[0][0].data.busqueda).toBe('ana perez 1710034065 ana@example.com');
  });

  it('editar el nombre actualiza busqueda (D8)', async () => {
    const update = jest.fn().mockResolvedValue({
      id: 'c1',
      tipoPersona: 'NATURAL',
      tipoIdentificacion: 'CEDULA',
      identificacion: '1710034065',
      nombres: 'Ana María',
      apellidos: 'Pérez',
      razonSocial: null,
      email: 'ana@example.com',
      telefono: null,
      activo: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const findUniqueOrThrow = jest.fn().mockResolvedValue({
      nombres: 'Ana',
      apellidos: 'Pérez',
      razonSocial: null,
      identificacion: '1710034065',
      email: 'ana@example.com',
    });
    const repositorio = new PrismaClientesRepository({
      cliente: { update, findUniqueOrThrow },
    } as unknown as PrismaService);

    await repositorio.actualizar('c1', { nombres: 'Ana María' });

    expect(update.mock.calls[0][0].data.busqueda).toBe(
      'ana maria perez 1710034065 ana@example.com',
    );
  });

  it('traduce el P2002 al crear en un 409 en el campo identificacion', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('único', {
      code: 'P2002',
      clientVersion: 'test',
    });
    const prisma = { cliente: { create: jest.fn().mockRejectedValue(p2002) } };
    const repositorio = new PrismaClientesRepository(prisma as unknown as PrismaService);

    await expect(
      repositorio.crear({
        tipoIdentificacion: 'CEDULA',
        identificacion: '1710034065',
        nombres: 'Ana',
        apellidos: 'Pérez',
        email: 'ana@example.com',
      }),
    ).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { campo: 'identificacion', motivo: 'IDENTIFICACION_DUPLICADA' },
    });
  });

  it('guarda el discriminante tipoPersona según la razón social (ADR-032)', async () => {
    const fila = {
      id: 'c1',
      tipoPersona: 'JURIDICA',
      tipoIdentificacion: 'RUC',
      identificacion: '1792345678001',
      nombres: null,
      apellidos: null,
      razonSocial: 'Andes S.A.',
      email: 'andes@example.com',
      telefono: null,
      activo: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const create = jest.fn().mockResolvedValue(fila);
    const repositorio = new PrismaClientesRepository({
      cliente: { create },
    } as unknown as PrismaService);

    await repositorio.crear({
      tipoIdentificacion: 'RUC',
      identificacion: '1792345678001',
      razonSocial: 'Andes S.A.',
      email: 'andes@example.com',
    });
    await repositorio
      .crear({
        tipoIdentificacion: 'CEDULA',
        identificacion: '1710034065',
        nombres: 'Ana',
        apellidos: 'Pérez',
        email: 'ana@example.com',
      })
      .catch(() => undefined);

    expect(create.mock.calls[0][0].data.tipoPersona).toBe('JURIDICA');
    expect(create.mock.calls[1][0].data.tipoPersona).toBe('NATURAL');
  });
});
