import type { BusquedaGlobalRespuesta } from '@oasis/shared';
import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type {
  BusquedaRepositoryPort,
  OpcionesBusqueda,
} from '../../application/ports/busqueda.repository.port';

/** HU-57: máximo de resultados por grupo en el buscador global. */
const MAXIMO_POR_GRUPO = 4;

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
export class PrismaBusquedaRepository implements BusquedaRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async buscar(termino: string, opciones: OpcionesBusqueda): Promise<BusquedaGlobalRespuesta> {
    const clienteId = opciones.clienteId;
    const [clientes, polizas, recibos] = await Promise.all([
      this.prisma.cliente.findMany({
        // `busqueda` ya está normalizada; el CLIENTE solo encuentra su propia ficha.
        where: { busqueda: { contains: termino }, ...(clienteId ? { id: clienteId } : {}) },
        take: MAXIMO_POR_GRUPO,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          identificacion: true,
          nombres: true,
          apellidos: true,
          razonSocial: true,
        },
      }),
      this.prisma.poliza.findMany({
        where: {
          ...(clienteId ? { clienteId } : {}),
          OR: [
            { numero: { contains: termino, mode: 'insensitive' } },
            { cliente: { busqueda: { contains: termino } } },
          ],
        },
        take: MAXIMO_POR_GRUPO,
        orderBy: { fechaInicio: 'desc' },
        select: {
          id: true,
          numero: true,
          cliente: { select: { nombres: true, apellidos: true, razonSocial: true } },
          ramo: { select: { nombre: true } },
        },
      }),
      this.prisma.recibo.findMany({
        where: {
          ...(clienteId ? { pago: { poliza: { clienteId } } } : {}),
          OR: [
            { codigo: { contains: termino, mode: 'insensitive' } },
            { pago: { poliza: { numero: { contains: termino, mode: 'insensitive' } } } },
            { pago: { poliza: { cliente: { busqueda: { contains: termino } } } } },
          ],
        },
        take: MAXIMO_POR_GRUPO,
        orderBy: { creadoEn: 'desc' },
        select: {
          id: true,
          codigo: true,
          pago: { select: { monto: true, poliza: { select: { numero: true } } } },
        },
      }),
    ]);

    return {
      clientes: clientes.map((cliente) => ({
        id: cliente.id,
        titulo: nombreCliente(cliente),
        subtitulo: cliente.identificacion,
        ruta: `/clientes/${cliente.id}`,
      })),
      polizas: polizas.map((poliza) => ({
        id: poliza.id,
        titulo: poliza.numero,
        subtitulo: `${nombreCliente(poliza.cliente)} · ${poliza.ramo.nombre}`,
        ruta: `/polizas/${poliza.id}`,
      })),
      recibos: recibos.map((recibo) => ({
        id: recibo.id,
        titulo: recibo.codigo,
        subtitulo: `${recibo.pago.poliza.numero} · $${recibo.pago.monto.toFixed(2)}`,
        ruta: `/recibos/${recibo.id}`,
      })),
    };
  }
}
