import { Prisma } from '../../../../generated/prisma/client';
import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { PrismaUsuariosRepository } from './prisma-usuarios.repository';

describe('PrismaUsuariosRepository', () => {
  it('traduce el P2002 al crear en un 409 en el campo email', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('único', {
      code: 'P2002',
      clientVersion: 'test',
    });
    const prisma = { usuario: { create: jest.fn().mockRejectedValue(p2002) } };
    const repositorio = new PrismaUsuariosRepository(prisma as unknown as PrismaService);

    await expect(
      repositorio.crear({
        email: 'carrera@oasis.com',
        nombre: 'Carrera',
        rol: 'OPERADOR',
        passwordHash: 'hash',
      }),
    ).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { campo: 'email', motivo: 'CORREO_DUPLICADO' },
    });
  });

  describe('crearCuentaCliente con el P2002 de @prisma/adapter-pg (sin meta.target)', () => {
    const datos = { email: 'a@oasis.com', nombre: 'A', clienteId: 'c1', passwordHash: 'hash' };

    function crearConMeta(meta?: Record<string, unknown>) {
      const p2002 = new Prisma.PrismaClientKnownRequestError('único', {
        code: 'P2002',
        clientVersion: 'test',
        meta,
      });
      const prisma = { usuario: { create: jest.fn().mockRejectedValue(p2002) } };
      return new PrismaUsuariosRepository(prisma as unknown as PrismaService);
    }
    const restriccion = (constraint: unknown) => ({
      driverAdapterError: { cause: { constraint } },
    });

    it('el índice de la cuenta del cliente es 409 CUENTA_EXISTENTE', async () => {
      const repo = crearConMeta(restriccion({ index: 'uq_usuario_cliente' }));
      await expect(repo.crearCuentaCliente(datos)).rejects.toMatchObject({
        codigo: 'CONFLICTO',
        detalles: { motivo: 'CUENTA_EXISTENTE' },
      });
    });

    it('los campos del correo son 409 EMAIL_DUPLICADO', async () => {
      const repo = crearConMeta(restriccion({ fields: ['email'] }));
      await expect(repo.crearCuentaCliente(datos)).rejects.toMatchObject({
        codigo: 'CONFLICTO',
        detalles: { motivo: 'EMAIL_DUPLICADO' },
      });
    });

    it('un P2002 sin índice identificable es un 409 genérico, no un 500', async () => {
      const repo = crearConMeta();
      await expect(repo.crearCuentaCliente(datos)).rejects.toMatchObject({ codigo: 'CONFLICTO' });
    });
  });

  it('traduce el P2002 al actualizar correo en 409 EMAIL_DUPLICADO', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('único', {
      code: 'P2002',
      clientVersion: 'test',
    });
    const prisma = { usuario: { update: jest.fn().mockRejectedValue(p2002) } };
    const repositorio = new PrismaUsuariosRepository(prisma as unknown as PrismaService);

    await expect(repositorio.actualizar('u-1', { email: 'dup@oasis.com' })).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { campo: 'email', motivo: 'EMAIL_DUPLICADO' },
    });
  });

  describe('HU-62: ultimoIngresoEn y ordenamiento', () => {
    it('ordena el personal por ultimoIngresoEn con nulls al final y expone ultimoIngresoEn ISO o null', async () => {
      const fecha = new Date('2027-01-01T10:00:00.000Z');
      const filas = [
        {
          id: 'u-1',
          email: 'a@oasis.com',
          nombre: 'Ana',
          cargo: null,
          rol: 'ADMIN',
          activo: true,
          clienteId: null,
          debeCambiarContrasena: false,
          ultimoIngresoEn: fecha,
          createdAt: fecha,
          updatedAt: fecha,
        },
        {
          id: 'u-2',
          email: 'b@oasis.com',
          nombre: 'Beto',
          cargo: null,
          rol: 'OPERADOR',
          activo: true,
          clienteId: null,
          debeCambiarContrasena: false,
          ultimoIngresoEn: null,
          createdAt: fecha,
          updatedAt: fecha,
        },
      ];
      const findMany = jest.fn().mockReturnValue(filas);
      const prisma = {
        usuario: { findMany, count: jest.fn().mockReturnValue(2) },
        $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
      };
      const repo = new PrismaUsuariosRepository(prisma as unknown as PrismaService);

      const res = await repo.listar({
        pagina: 1,
        porPagina: 20,
        ordenarPor: 'ultimoIngresoEn',
        direccion: 'desc',
      });

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { ultimoIngresoEn: { sort: 'desc', nulls: 'last' } },
        }),
      );
      expect(res.items[0].ultimoIngresoEn).toBe('2027-01-01T10:00:00.000Z');
      expect(res.items[1].ultimoIngresoEn).toBeNull();
    });

    it('ordena cuentas de clientes por ultimoIngresoEn con nulls al final y expone ultimoIngresoEn', async () => {
      const fecha = new Date('2027-01-01T12:00:00.000Z');
      const findMany = jest.fn().mockReturnValue([
        {
          id: 'u-c1',
          email: 'cli@oasis.com',
          nombre: 'Cliente 1',
          activo: true,
          debeCambiarContrasena: false,
          ultimoIngresoEn: fecha,
          createdAt: fecha,
          cliente: {
            id: 'c-1',
            nombres: 'Cliente',
            apellidos: 'Uno',
            razonSocial: null,
            identificacion: '1710034065',
            activo: true,
          },
        },
      ]);
      const prisma = {
        usuario: { findMany, count: jest.fn().mockReturnValue(1) },
        $transaction: jest.fn((consultas: unknown[]) => Promise.all(consultas)),
      };
      const repo = new PrismaUsuariosRepository(prisma as unknown as PrismaService);

      const res = await repo.listarCuentasCliente({
        pagina: 1,
        porPagina: 20,
        ordenarPor: 'ultimoIngresoEn',
        direccion: 'asc',
      });

      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: { ultimoIngresoEn: { sort: 'asc', nulls: 'last' } },
        }),
      );
      expect(res.items[0].ultimoIngresoEn).toBe('2027-01-01T12:00:00.000Z');
    });
  });

  describe('D7(a): actualizarSiNoEsUltimoAdmin con FOR UPDATE', () => {
    it('bloquea los ADMIN activos con FOR UPDATE y rechaza si solo queda uno', async () => {
      const tx = {
        usuario: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'a-1', rol: 'ADMIN', activo: true }),
          update: jest.fn(),
        },
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'a-1' }]),
      };
      const prisma = {
        $transaction: jest.fn((fn: (cliente: typeof tx) => unknown) => fn(tx)),
      };
      const repo = new PrismaUsuariosRepository(prisma as unknown as PrismaService);

      await expect(repo.actualizarSiNoEsUltimoAdmin('a-1', { activo: false })).resolves.toBe(
        'ultimo-admin',
      );
      const [plantilla] = tx.$queryRaw.mock.calls[0] as [TemplateStringsArray];
      expect(plantilla.join('?')).toMatch(
        /SELECT "id" FROM "usuario" WHERE "rol" = 'ADMIN' AND "activo" = true FOR UPDATE/,
      );
      expect(tx.usuario.update).not.toHaveBeenCalled();
    });

    it('permite desactivar un ADMIN si existen dos o más ADMIN activos bloqueados', async () => {
      const tx = {
        usuario: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'a-1', rol: 'ADMIN', activo: true }),
          update: jest.fn().mockResolvedValue({}),
        },
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'a-1' }, { id: 'a-2' }]),
      };
      const prisma = {
        $transaction: jest.fn((fn: (cliente: typeof tx) => unknown) => fn(tx)),
      };
      const repo = new PrismaUsuariosRepository(prisma as unknown as PrismaService);

      await expect(repo.actualizarSiNoEsUltimoAdmin('a-1', { activo: false })).resolves.toBe('ok');
      expect(tx.usuario.update).toHaveBeenCalledWith({
        where: { id: 'a-1' },
        data: { activo: false },
      });
    });
  });
});
