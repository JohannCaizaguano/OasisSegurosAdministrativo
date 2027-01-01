import { Injectable } from '@nestjs/common';
import {
  normalizarBusqueda,
  ROLES_PERSONAL,
  type CuentaClienteItem,
  type DireccionOrden,
  type OrdenarUsuariosPor,
  type Rol,
} from '@oasis/shared';

import type { Prisma } from '../../../../generated/prisma/client';
import {
  conflictoUnicoEn,
  esConflictoUnico,
} from '../../../../infrastructure/prisma/errores-prisma';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { ConflictoError } from '../../../../shared-kernel/domain-error';
import { Usuario } from '../../domain/usuario';
import type {
  DatosActualizarUsuario,
  DatosCrearUsuario,
  DatosCuentaCliente,
  FiltrosCuentasCliente,
  FiltrosUsuarios,
  PaginaCuentasCliente,
  PaginaUsuarios,
  UsuariosRepositoryPort,
} from '../../application/ports/usuarios.repository.port';

interface FilaUsuario {
  id: string;
  email: string;
  nombre: string;
  cargo?: string | null;
  rol: Rol;
  activo: boolean;
  clienteId: string | null;
  debeCambiarContrasena: boolean;
  ultimoIngresoEn?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface FilaCuentaCliente {
  id: string;
  email: string;
  nombre: string;
  activo: boolean;
  debeCambiarContrasena: boolean;
  ultimoIngresoEn?: Date | null;
  createdAt: Date;
  cliente: {
    id: string;
    nombres: string | null;
    apellidos: string | null;
    razonSocial: string | null;
    identificacion: string;
    activo: boolean;
  } | null;
}

const SELECCION_CLIENTE = {
  id: true,
  nombres: true,
  apellidos: true,
  razonSocial: true,
  identificacion: true,
  activo: true,
} as const;

@Injectable()
export class PrismaUsuariosRepository implements UsuariosRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async listar(filtros: FiltrosUsuarios): Promise<PaginaUsuarios> {
    // Solo personal: las cuentas CLIENTE no se gestionan aquí (D6).
    const where = { rol: { in: [...ROLES_PERSONAL] } };

    const [filas, total] = await this.prisma.$transaction([
      this.prisma.usuario.findMany({
        where,
        orderBy: this.ordenarPor(filtros.ordenarPor, filtros.direccion),
        skip: (filtros.pagina - 1) * filtros.porPagina,
        take: filtros.porPagina,
      }),
      this.prisma.usuario.count({ where }),
    ]);

    return { items: filas.map((fila) => this.mapear(fila)), total };
  }

  async listarCuentasCliente(filtros: FiltrosCuentasCliente): Promise<PaginaCuentasCliente> {
    const palabras = normalizarBusqueda(filtros.q).split(' ').filter(Boolean);
    const where: Prisma.UsuarioWhereInput = {
      rol: 'CLIENTE',
      clienteId: { not: null },
      ...(filtros.activo === undefined ? {} : { activo: filtros.activo }),
      ...(palabras.length > 0
        ? {
            AND: palabras.map((palabra) => ({
              OR: [
                { email: { contains: palabra, mode: 'insensitive' } },
                { nombre: { contains: palabra, mode: 'insensitive' } },
                { cliente: { is: { identificacion: { contains: palabra, mode: 'insensitive' } } } },
                { cliente: { is: { busqueda: { contains: palabra } } } },
              ],
            })),
          }
        : {}),
    };

    const [filas, total] = await this.prisma.$transaction([
      this.prisma.usuario.findMany({
        where,
        include: { cliente: { select: SELECCION_CLIENTE } },
        orderBy: this.ordenarPor(filtros.ordenarPor, filtros.direccion),
        skip: (filtros.pagina - 1) * filtros.porPagina,
        take: filtros.porPagina,
      }),
      this.prisma.usuario.count({ where }),
    ]);

    return {
      items: filas
        .map((fila) => this.mapearCuentaCliente(fila))
        .filter((item): item is CuentaClienteItem => item !== null),
      total,
    };
  }

  async buscarCuentaClientePorId(id: string): Promise<CuentaClienteItem | null> {
    const fila = await this.prisma.usuario.findFirst({
      where: { id, rol: 'CLIENTE', clienteId: { not: null } },
      include: { cliente: { select: SELECCION_CLIENTE } },
    });
    return fila ? this.mapearCuentaCliente(fila) : null;
  }

  async crear(datos: DatosCrearUsuario): Promise<Usuario> {
    try {
      const fila = await this.prisma.usuario.create({ data: datos });
      return this.mapear(fila);
    } catch (error: unknown) {
      if (esConflictoUnico(error)) {
        throw new ConflictoError('Ya existe un usuario con ese correo', {
          campo: 'email',
          motivo: 'CORREO_DUPLICADO',
        });
      }
      throw error;
    }
  }

  async crearCuentaCliente(datos: DatosCuentaCliente): Promise<Usuario> {
    try {
      const fila = await this.prisma.usuario.create({
        data: { ...datos, rol: 'CLIENTE', debeCambiarContrasena: true },
      });
      return this.mapear(fila);
    } catch (error: unknown) {
      const campos = conflictoUnicoEn(error);
      // Dos carreras posibles: la cuenta del cliente o el correo ya usado por otra cuenta.
      if (campos.some((campo) => campo.includes('cliente'))) {
        throw new ConflictoError('El cliente ya tiene una cuenta', {
          campo: 'clienteId',
          motivo: 'CUENTA_EXISTENTE',
        });
      }
      if (campos.some((campo) => campo.includes('email'))) {
        throw new ConflictoError('Ya existe un usuario con ese correo', {
          campo: 'email',
          motivo: 'EMAIL_DUPLICADO',
        });
      }
      // P2002 sin índice identificable: sigue siendo un conflicto, nunca un 500.
      if (esConflictoUnico(error)) {
        throw new ConflictoError('La cuenta ya existe');
      }
      throw error;
    }
  }

  async buscarPorId(id: string): Promise<Usuario | null> {
    const fila = await this.prisma.usuario.findFirst({
      where: { id, rol: { in: [...ROLES_PERSONAL] } },
    });
    return fila ? this.mapear(fila) : null;
  }

  async buscarPorClienteId(clienteId: string): Promise<Usuario | null> {
    const fila = await this.prisma.usuario.findUnique({ where: { clienteId } });
    return fila ? this.mapear(fila) : null;
  }

  async existeCorreo(email: string): Promise<boolean> {
    return (await this.prisma.usuario.count({ where: { email } })) > 0;
  }

  async actualizar(id: string, datos: DatosActualizarUsuario): Promise<Usuario> {
    try {
      const fila = await this.prisma.usuario.update({ where: { id }, data: datos });
      return this.mapear(fila);
    } catch (error: unknown) {
      if (esConflictoUnico(error)) {
        throw new ConflictoError('Ya existe un usuario con ese correo', {
          campo: 'email',
          motivo: 'EMAIL_DUPLICADO',
        });
      }
      throw error;
    }
  }

  async cambiarActivo(id: string, activo: boolean): Promise<Usuario> {
    const fila = await this.prisma.usuario.update({ where: { id }, data: { activo } });
    return this.mapear(fila);
  }

  async cambiarHash(
    id: string,
    passwordHash: string,
    debeCambiarContrasena?: boolean,
  ): Promise<Usuario> {
    const fila = await this.prisma.usuario.update({
      where: { id },
      data: {
        passwordHash,
        ...(debeCambiarContrasena === undefined ? {} : { debeCambiarContrasena }),
      },
    });
    return this.mapear(fila);
  }

  async cambiarActivoDeCliente(clienteId: string, activo: boolean): Promise<string | null> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { clienteId },
      select: { id: true },
    });
    if (!usuario) {
      return null;
    }
    await this.prisma.usuario.update({ where: { id: usuario.id }, data: { activo } });
    return usuario.id;
  }

  async actualizarSiNoEsUltimoAdmin(
    id: string,
    datos: DatosActualizarUsuario & { activo?: boolean },
  ): Promise<'ok' | 'ultimo-admin'> {
    // D7(a): bloqueamos los ADMIN activos con FOR UPDATE para serializar desactivaciones o
    // degradaciones concurrentes y garantizar que siempre quede al menos un ADMIN activo.
    return this.prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findUniqueOrThrow({ where: { id } });
      const saleDeAdminActivo =
        usuario.rol === 'ADMIN' &&
        usuario.activo &&
        (datos.rol === 'OPERADOR' || datos.activo === false);
      if (saleDeAdminActivo) {
        const adminsActivos = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "usuario" WHERE "rol" = 'ADMIN' AND "activo" = true FOR UPDATE`;
        if (adminsActivos.length <= 1) {
          return 'ultimo-admin';
        }
      }
      try {
        await tx.usuario.update({ where: { id }, data: datos });
      } catch (error: unknown) {
        if (esConflictoUnico(error)) {
          throw new ConflictoError('Ya existe un usuario con ese correo', {
            campo: 'email',
            motivo: 'EMAIL_DUPLICADO',
          });
        }
        throw error;
      }
      return 'ok';
    });
  }

  private ordenarPor(
    ordenarPor?: OrdenarUsuariosPor,
    direccion?: DireccionOrden,
  ): Prisma.UsuarioOrderByWithRelationInput {
    if (ordenarPor === 'ultimoIngresoEn') {
      return { ultimoIngresoEn: { sort: direccion ?? 'desc', nulls: 'last' } };
    }
    if (ordenarPor === 'nombre') {
      return { nombre: direccion ?? 'asc' };
    }
    return { createdAt: direccion ?? 'desc' };
  }

  private mapear(fila: FilaUsuario): Usuario {
    return Usuario.reconstituir({
      id: fila.id,
      email: fila.email,
      nombre: fila.nombre,
      cargo: fila.cargo ?? null,
      rol: fila.rol,
      activo: fila.activo,
      clienteId: fila.clienteId,
      debeCambiarContrasena: fila.debeCambiarContrasena,
      ultimoIngresoEn: fila.ultimoIngresoEn ? fila.ultimoIngresoEn.toISOString() : null,
      createdAt: fila.createdAt.toISOString(),
      updatedAt: fila.updatedAt.toISOString(),
    });
  }

  private mapearCuentaCliente(fila: FilaCuentaCliente): CuentaClienteItem | null {
    if (!fila.cliente) {
      return null;
    }
    const clienteNombre =
      fila.cliente.razonSocial ??
      [fila.cliente.nombres, fila.cliente.apellidos].filter(Boolean).join(' ').trim();
    return {
      id: fila.id,
      email: fila.email,
      nombre: fila.nombre,
      activo: fila.activo,
      debeCambiarContrasena: fila.debeCambiarContrasena,
      clienteId: fila.cliente.id,
      clienteNombre: clienteNombre || fila.nombre,
      clienteIdentificacion: fila.cliente.identificacion,
      clienteActivo: fila.cliente.activo,
      ultimoIngresoEn: fila.ultimoIngresoEn ? fila.ultimoIngresoEn.toISOString() : null,
      createdAt: fila.createdAt.toISOString(),
    };
  }
}
