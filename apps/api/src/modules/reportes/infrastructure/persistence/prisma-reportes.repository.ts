import type { FilaConciliacionAseguradora } from '@oasis/shared';
import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type {
  AseguradoraResumenReporte,
  CuotaVencidaCruda,
  ReportesRepositoryPort,
} from '../../application/ports/reportes.repository.port';

function nombreCliente(cliente: {
  nombres: string | null;
  apellidos: string | null;
  razonSocial: string | null;
}): string {
  return (
    cliente.razonSocial ?? [cliente.nombres, cliente.apellidos].filter(Boolean).join(' ').trim()
  );
}

@Injectable()
export class PrismaReportesRepository implements ReportesRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async buscarAseguradoraResumen(id: string): Promise<AseguradoraResumenReporte | null> {
    return this.prisma.aseguradora.findUnique({
      where: { id },
      select: { id: true, nombre: true, ruc: true },
    });
  }

  async listarPagosConciliacion(filtros: {
    aseguradoraId: string;
    desde: string;
    hasta: string;
  }): Promise<FilaConciliacionAseguradora[]> {
    const filas = await this.prisma.pago.findMany({
      where: {
        estado: 'VALIDADO',
        poliza: { aseguradoraId: filtros.aseguradoraId },
        fechaPago: {
          gte: new Date(`${filtros.desde}T00:00:00.000Z`),
          lte: new Date(`${filtros.hasta}T00:00:00.000Z`),
        },
      },
      include: {
        metodoPago: { select: { codigo: true } },
        recibo: { select: { codigo: true } },
        poliza: {
          select: {
            numero: true,
            cliente: { select: { nombres: true, apellidos: true, razonSocial: true } },
          },
        },
      },
      orderBy: [{ fechaPago: 'asc' }, { createdAt: 'asc' }],
    });

    return filas.map((fila) => ({
      pagoId: fila.id,
      fechaPago: fila.fechaPago.toISOString().slice(0, 10),
      numeroPoliza: fila.poliza.numero,
      clienteNombre: nombreCliente(fila.poliza.cliente),
      monto: fila.monto.toFixed(2),
      metodo: fila.metodoPago.codigo,
      referencia: fila.referencia,
      codigoRecibo: fila.recibo?.codigo ?? null,
    }));
  }

  async listarCuotasVencidas(filtros: {
    aseguradoraId?: string;
    clienteId?: string;
    hoy: string;
  }): Promise<CuotaVencidaCruda[]> {
    const filas = await this.prisma.cuota.findMany({
      where: {
        estado: { not: 'PAGADA' },
        fechaVencimiento: { lt: new Date(`${filtros.hoy}T00:00:00.000Z`) },
        poliza: {
          estado: 'VIGENTE',
          ...(filtros.aseguradoraId ? { aseguradoraId: filtros.aseguradoraId } : {}),
          ...(filtros.clienteId ? { clienteId: filtros.clienteId } : {}),
        },
      },
      include: {
        poliza: {
          select: {
            id: true,
            numero: true,
            aseguradora: { select: { id: true, nombre: true } },
            cliente: { select: { id: true, nombres: true, apellidos: true, razonSocial: true } },
          },
        },
      },
      orderBy: [{ fechaVencimiento: 'asc' }, { numero: 'asc' }],
    });

    return filas.map((fila) => ({
      cuotaId: fila.id,
      polizaId: fila.poliza.id,
      numeroPoliza: fila.poliza.numero,
      aseguradoraId: fila.poliza.aseguradora.id,
      aseguradoraNombre: fila.poliza.aseguradora.nombre,
      clienteId: fila.poliza.cliente.id,
      clienteNombre: nombreCliente(fila.poliza.cliente),
      numeroCuota: fila.numero,
      fechaVencimiento: fila.fechaVencimiento.toISOString().slice(0, 10),
      valor: fila.valor.toFixed(2),
      valorPagado: fila.valorPagado.toFixed(2),
    }));
  }
}
