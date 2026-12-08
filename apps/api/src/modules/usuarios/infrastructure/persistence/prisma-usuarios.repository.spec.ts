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
});
