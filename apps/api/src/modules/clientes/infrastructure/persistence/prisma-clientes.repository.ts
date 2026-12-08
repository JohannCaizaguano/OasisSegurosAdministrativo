import { normalizarBusqueda, type NotaCliente } from '@oasis/shared';
import { Injectable } from '@nestjs/common';

import { esConflictoUnico } from '../../../../infrastructure/prisma/errores-prisma';
import { ConflictoError } from '../../../../shared-kernel/domain-error';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { textoDeBusqueda } from '../../domain/busqueda-cliente';
import { Cliente } from '../../domain/cliente';
import type {
  ClientesRepositoryPort,
  DatosActualizarCliente,
  DatosCrearCliente,
  DatosCrearNotaCliente,
  FiltrosClientes,
  PaginaClientes,
} from '../../application/ports/clientes.repository.port';

interface FilaCliente {
  id: string;
  tipoIdentificacion: 'CEDULA' | 'RUC' | 'PASAPORTE';
  identificacion: string;
  nombres: string | null;
  apellidos: string | null;
  razonSocial: string | null;
  email: string;
  telefono: string | null;
  direccion?: string | null;
  contactoAlterno?: string | null;
  representanteLegal?: string | null;
  activo: boolean;
  _count?: { polizas: number };
  createdAt: Date;
  updatedAt: Date;
}

/** D7: `tienePolizas` sale del `_count` de la misma consulta, sin N+1. */
const INCLUIR_POLIZAS = { _count: { select: { polizas: true } } } as const;

@Injectable()
export class PrismaClientesRepository implements ClientesRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async crear(datos: DatosCrearCliente): Promise<Cliente> {
    try {
      const fila = await this.prisma.cliente.create({
        data: {
          // Discriminante de la especialización (ADR-032): el formulario exige razón social a
          // la persona jurídica y nombres y apellidos a la natural (@oasis/shared).
          tipoPersona: datos.razonSocial ? 'JURIDICA' : 'NATURAL',
          tipoIdentificacion: datos.tipoIdentificacion,
          identificacion: datos.identificacion,
          nombres: datos.nombres,
          apellidos: datos.apellidos,
          razonSocial: datos.razonSocial,
          email: datos.email,
          telefono: datos.telefono,
          direccion: datos.direccion ?? null,
          contactoAlterno: datos.contactoAlterno ?? null,
          representanteLegal: datos.representanteLegal ?? null,
          busqueda: textoDeBusqueda({
            nombres: datos.nombres ?? null,
            apellidos: datos.apellidos ?? null,
            razonSocial: datos.razonSocial ?? null,
            identificacion: datos.identificacion,
            email: datos.email,
          }),
        },
      });
      return this.mapear(fila);
    } catch (error: unknown) {
      if (esConflictoUnico(error)) {
        throw this.conflictoIdentificacion();
      }
      throw error;
    }
  }

  async listar(filtros: FiltrosClientes): Promise<PaginaClientes> {
    const palabras = normalizarBusqueda(filtros.q).split(' ').filter(Boolean);
    const where = {
      tipoIdentificacion: filtros.tipoIdentificacion,
      activo: filtros.activo,
      // D8: `busqueda` ya está en minúsculas y sin diacríticos; cada palabra debe aparecer.
      ...(palabras.length > 0
        ? { AND: palabras.map((palabra) => ({ busqueda: { contains: palabra } })) }
        : {}),
    };

    const [filas, total] = await this.prisma.$transaction([
      this.prisma.cliente.findMany({
        where,
        include: INCLUIR_POLIZAS,
        orderBy: { createdAt: 'desc' },
        skip: (filtros.pagina - 1) * filtros.porPagina,
        take: filtros.porPagina,
      }),
      this.prisma.cliente.count({ where }),
    ]);

    return { items: filas.map((fila) => this.mapear(fila)), total };
  }

  async buscarPorId(id: string): Promise<Cliente | null> {
    const fila = await this.prisma.cliente.findUnique({ where: { id }, include: INCLUIR_POLIZAS });
    return fila ? this.mapear(fila) : null;
  }

  async actualizar(id: string, datos: DatosActualizarCliente): Promise<Cliente> {
    try {
      const busqueda = await this.busquedaActualizada(id, datos);
      const fila = await this.prisma.cliente.update({
        where: { id },
        // Con razón social el cliente pasa a persona jurídica (ADR-032); sin ella se conserva
        // el discriminante y ck_cliente_especializacion rechaza una combinación incoherente.
        data: {
          ...(datos.razonSocial ? { ...datos, tipoPersona: 'JURIDICA' } : datos),
          ...(busqueda === undefined ? {} : { busqueda }),
        },
        include: INCLUIR_POLIZAS,
      });
      return this.mapear(fila);
    } catch (error: unknown) {
      if (esConflictoUnico(error)) {
        throw this.conflictoIdentificacion();
      }
      throw error;
    }
  }

  async existeIdentificacion(identificacion: string, exceptoId?: string): Promise<boolean> {
    const fila = await this.prisma.cliente.findUnique({ where: { identificacion } });
    return fila !== null && fila.id !== exceptoId;
  }

  async listarNotas(clienteId: string): Promise<NotaCliente[]> {
    const filas = await this.prisma.notaCliente.findMany({
      where: { clienteId },
      include: { creadoPor: { select: { nombre: true } } },
      orderBy: { creadoEn: 'desc' },
    });
    return filas.map((fila) => ({
      id: fila.id,
      clienteId: fila.clienteId,
      autorId: fila.creadoPorId,
      autorNombre: fila.creadoPor.nombre,
      contenido: fila.contenido,
      creadoEn: fila.creadoEn.toISOString(),
    }));
  }

  async crearNota(datos: DatosCrearNotaCliente): Promise<NotaCliente> {
    const fila = await this.prisma.notaCliente.create({
      data: {
        clienteId: datos.clienteId,
        creadoPorId: datos.creadoPorId,
        contenido: datos.contenido,
      },
      include: { creadoPor: { select: { nombre: true } } },
    });
    return {
      id: fila.id,
      clienteId: fila.clienteId,
      autorId: fila.creadoPorId,
      autorNombre: fila.creadoPor.nombre,
      contenido: fila.contenido,
      creadoEn: fila.creadoEn.toISOString(),
    };
  }

  /** D8: `undefined` si el cambio no toca ningún campo buscable (p. ej. solo `activo`). */
  private async busquedaActualizada(
    id: string,
    datos: DatosActualizarCliente,
  ): Promise<string | undefined> {
    const campos: (keyof DatosActualizarCliente)[] = [
      'nombres',
      'apellidos',
      'razonSocial',
      'identificacion',
      'email',
    ];
    if (!campos.some((campo) => datos[campo] !== undefined)) {
      return undefined;
    }
    const actual = await this.prisma.cliente.findUniqueOrThrow({ where: { id } });
    return textoDeBusqueda({
      nombres: datos.nombres ?? actual.nombres,
      apellidos: datos.apellidos ?? actual.apellidos,
      razonSocial: datos.razonSocial ?? actual.razonSocial,
      identificacion: datos.identificacion ?? actual.identificacion,
      email: datos.email ?? actual.email,
    });
  }

  private conflictoIdentificacion(): ConflictoError {
    return new ConflictoError('Ya existe un cliente con esa identificación', {
      campo: 'identificacion',
      motivo: 'IDENTIFICACION_DUPLICADA',
    });
  }

  private mapear(fila: FilaCliente): Cliente {
    return Cliente.reconstituir({
      id: fila.id,
      tipoIdentificacion: fila.tipoIdentificacion,
      identificacion: fila.identificacion,
      nombres: fila.nombres,
      apellidos: fila.apellidos,
      razonSocial: fila.razonSocial,
      email: fila.email,
      telefono: fila.telefono,
      direccion: fila.direccion ?? null,
      contactoAlterno: fila.contactoAlterno ?? null,
      representanteLegal: fila.representanteLegal ?? null,
      activo: fila.activo,
      tienePolizas: (fila._count?.polizas ?? 0) > 0,
      createdAt: fila.createdAt.toISOString(),
      updatedAt: fila.updatedAt.toISOString(),
    });
  }
}
