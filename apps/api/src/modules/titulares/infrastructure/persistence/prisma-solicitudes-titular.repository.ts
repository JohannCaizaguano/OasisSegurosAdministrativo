import type { MetodoPago } from '@oasis/shared';
import { normalizarBusqueda } from '@oasis/shared';
import { Injectable } from '@nestjs/common';

import { Prisma } from '../../../../generated/prisma/client';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type {
  ClienteDeSolicitud,
  DatosEliminacionTitular,
  DatosResolverSolicitud,
  ExportacionTitular,
  FiltrosSolicitudes,
  ResultadoEliminacion,
  SolicitudesTitularRepositoryPort,
} from '../../application/ports/solicitudes-titular.repository.port';
import { solicitudYaResuelta } from '../../domain/errores';
import { SolicitudTitular } from '../../domain/solicitud-titular';

/** El cliente viaja con la solicitud para pintar el listado sin otra consulta. */
const INCLUIR_CLIENTE = {
  cliente: { select: { nombres: true, apellidos: true, razonSocial: true } },
} as const;

const INCLUIR_EXPORTACION = {
  polizas: {
    include: {
      ramo: { select: { nombre: true } },
      aseguradora: { select: { nombre: true } },
      pagos: {
        include: {
          metodoPago: { select: { codigo: true } },
          // D13: código, estado y fechas; nunca la sal ni el payload canónico.
          recibo: {
            select: {
              codigo: true,
              estado: true,
              creadoEn: true,
              ancladoEn: true,
              anuladoEn: true,
            },
          },
        },
        orderBy: { fechaPago: 'asc' },
      },
    },
    orderBy: { numero: 'asc' },
  },
} as const;

type FilaSolicitud = {
  id: string;
  clienteId: string;
  tipo: SolicitudTitular['tipo'];
  estado: SolicitudTitular['estado'];
  recibidaEn: Date;
  venceEn: Date;
  resueltaEn: Date | null;
  resueltaPorId: string | null;
  detalleCliente: string | null;
  nota: string | null;
  cliente: { nombres: string | null; apellidos: string | null; razonSocial: string | null };
};

function nombreCliente(cliente: FilaSolicitud['cliente']): string {
  return (
    cliente.razonSocial ?? [cliente.nombres, cliente.apellidos].filter(Boolean).join(' ').trim()
  );
}

function mapear(fila: FilaSolicitud): SolicitudTitular {
  return SolicitudTitular.reconstituir({
    id: fila.id,
    clienteId: fila.clienteId,
    clienteNombre: nombreCliente(fila.cliente),
    tipo: fila.tipo,
    estado: fila.estado,
    recibidaEn: fila.recibidaEn.toISOString(),
    venceEn: fila.venceEn.toISOString(),
    resueltaEn: fila.resueltaEn === null ? null : fila.resueltaEn.toISOString(),
    resueltaPorId: fila.resueltaPorId,
    detalleCliente: fila.detalleCliente,
    nota: fila.nota,
  });
}

@Injectable()
export class PrismaSolicitudesTitularRepository implements SolicitudesTitularRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async crear(solicitud: SolicitudTitular): Promise<SolicitudTitular> {
    const fila = await this.prisma.solicitudTitular.create({
      data: {
        id: solicitud.id,
        clienteId: solicitud.clienteId,
        tipo: solicitud.tipo,
        estado: solicitud.estado,
        recibidaEn: new Date(solicitud.recibidaEn),
        venceEn: new Date(solicitud.venceEn),
        detalleCliente: solicitud.detalleCliente,
        nota: solicitud.nota,
      },
      include: INCLUIR_CLIENTE,
    });
    return mapear(fila);
  }

  async listar(filtros: FiltrosSolicitudes): Promise<{ items: SolicitudTitular[]; total: number }> {
    const palabras = normalizarBusqueda(filtros.q).split(' ').filter(Boolean);
    const q = filtros.q?.trim();
    const where: Prisma.SolicitudTitularWhereInput = {
      clienteId: filtros.clienteId,
      tipo: filtros.tipo,
      estado: filtros.estado,
      ...(palabras.length > 0
        ? {
            OR: [
              // `busqueda` ya está en minúsculas y sin diacríticos; cada palabra debe aparecer.
              {
                AND: palabras.map((palabra) => ({ cliente: { busqueda: { contains: palabra } } })),
              },
              ...(q ? [{ nota: { contains: q, mode: 'insensitive' as const } }] : []),
            ],
          }
        : {}),
    };

    const [filas, total] = await this.prisma.$transaction([
      this.prisma.solicitudTitular.findMany({
        where,
        include: INCLUIR_CLIENTE,
        orderBy: [{ venceEn: 'asc' }, { id: 'asc' }],
        skip: (filtros.pagina - 1) * filtros.porPagina,
        take: filtros.porPagina,
      }),
      this.prisma.solicitudTitular.count({ where }),
    ]);
    return { items: filas.map((fila) => mapear(fila)), total };
  }

  async buscarPorId(id: string): Promise<SolicitudTitular | null> {
    const fila = await this.prisma.solicitudTitular.findUnique({
      where: { id },
      include: INCLUIR_CLIENTE,
    });
    return fila ? mapear(fila) : null;
  }

  async buscarCliente(clienteId: string): Promise<ClienteDeSolicitud | null> {
    const fila = await this.prisma.cliente.findUnique({
      where: { id: clienteId },
      select: { id: true, nombres: true, apellidos: true, razonSocial: true },
    });
    return fila ? { id: fila.id, nombre: nombreCliente(fila) } : null;
  }

  async resolver(id: string, datos: DatosResolverSolicitud): Promise<SolicitudTitular> {
    const fila = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.solicitudTitular.updateMany({
        where: { id, estado: 'PENDIENTE' },
        data: {
          estado: 'RESUELTA',
          resueltaEn: datos.resueltaEn,
          resueltaPorId: datos.resueltaPorId,
          nota: datos.nota,
        },
      });
      if (count === 0) {
        throw solicitudYaResuelta();
      }
      return tx.solicitudTitular.findUniqueOrThrow({ where: { id }, include: INCLUIR_CLIENTE });
    });
    return mapear(fila);
  }

  /**
   * D13: una sola transacción. La solicitud se marca primero, así que dos eliminaciones
   * simultáneas no anonimizan dos veces (la segunda no encuentra la solicitud pendiente).
   */
  async eliminarTitular(datos: DatosEliminacionTitular): Promise<ResultadoEliminacion> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.solicitudTitular.updateMany({
        where: { id: datos.solicitudId, estado: 'PENDIENTE' },
        data: {
          estado: 'RESUELTA',
          resueltaEn: datos.resueltaEn,
          resueltaPorId: datos.resueltaPorId,
          nota: datos.nota,
        },
      });
      if (count === 0) {
        throw solicitudYaResuelta();
      }
      const { clienteId } = await tx.solicitudTitular.findUniqueOrThrow({
        where: { id: datos.solicitudId },
        select: { clienteId: true },
      });

      await tx.cliente.update({ where: { id: clienteId }, data: datos.cliente });
      await tx.notaCliente.updateMany({
        where: { clienteId },
        data: { contenido: '[Nota anonimizada]' },
      });
      // LOPDP: el texto que escribió el cliente tampoco puede sobrevivir a la eliminación.
      await tx.solicitudTitular.updateMany({
        where: { clienteId },
        data: { detalleCliente: '[Detalle anonimizado]' },
      });
      // Sin sal ni payload el hash de la cadena ya no se puede recalcular desde la base.
      await tx.recibo.updateMany({
        where: { pago: { poliza: { clienteId } } },
        data: { sal: '', payloadCanonico: '', anonimizadoEn: datos.resueltaEn },
      });

      const usuario = await tx.usuario.findUnique({
        where: { clienteId },
        select: { id: true },
      });
      if (usuario) {
        await tx.usuario.update({ where: { id: usuario.id }, data: datos.usuario });
      }

      // La respuesta se lee ya anonimizada: el 200 no puede devolver lo que se acaba de borrar.
      const fila = await tx.solicitudTitular.findUniqueOrThrow({
        where: { id: datos.solicitudId },
        include: INCLUIR_CLIENTE,
      });

      return { solicitud: mapear(fila), usuarioId: usuario?.id ?? null };
    });
  }

  async datosDelTitular(clienteId: string): Promise<ExportacionTitular | null> {
    const fila = await this.prisma.cliente.findUnique({
      where: { id: clienteId },
      include: INCLUIR_EXPORTACION,
    });
    if (!fila) return null;

    const pagos = fila.polizas.flatMap((poliza) =>
      poliza.pagos.map((pago) => ({
        numeroPoliza: poliza.numero,
        monto: pago.monto.toFixed(2),
        fechaPago: pago.fechaPago.toISOString().slice(0, 10),
        // El catálogo solo contiene códigos de `METODOS_PAGO`.
        metodo: pago.metodoPago.codigo as MetodoPago,
        referencia: pago.referencia,
        estado: pago.estado,
        validadoEn: pago.validadoEn?.toISOString() ?? null,
        rechazadoEn: pago.rechazadoEn?.toISOString() ?? null,
      })),
    );
    const recibos = fila.polizas.flatMap((poliza) =>
      poliza.pagos.flatMap((pago) =>
        pago.recibo
          ? [
              {
                codigo: pago.recibo.codigo,
                estado: pago.recibo.estado,
                creadoEn: pago.recibo.creadoEn.toISOString(),
                ancladoEn: pago.recibo.ancladoEn?.toISOString() ?? null,
                anuladoEn: pago.recibo.anuladoEn?.toISOString() ?? null,
              },
            ]
          : [],
      ),
    );

    return {
      cliente: {
        id: fila.id,
        tipoIdentificacion: fila.tipoIdentificacion,
        identificacion: fila.identificacion,
        nombres: fila.nombres,
        apellidos: fila.apellidos,
        razonSocial: fila.razonSocial,
        email: fila.email,
        telefono: fila.telefono,
        activo: fila.activo,
        creadoEn: fila.createdAt.toISOString(),
        actualizadoEn: fila.updatedAt.toISOString(),
      },
      polizas: fila.polizas.map((poliza) => ({
        numero: poliza.numero,
        ramo: poliza.ramo.nombre,
        aseguradora: poliza.aseguradora.nombre,
        primaTotal: poliza.primaTotal.toFixed(2),
        cobertura: poliza.cobertura,
        condiciones: poliza.condiciones,
        fechaInicio: poliza.fechaInicio.toISOString().slice(0, 10),
        fechaFin: poliza.fechaFin.toISOString().slice(0, 10),
        estado: poliza.estado,
      })),
      pagos,
      recibos,
    };
  }
}
