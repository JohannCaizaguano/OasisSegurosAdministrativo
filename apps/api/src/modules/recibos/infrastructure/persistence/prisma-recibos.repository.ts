import type { MetodoPago } from '@oasis/shared';
import { aCentavos, aMonto, fechaEnGuayaquil, normalizarBusqueda } from '@oasis/shared';
import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import { estadoDeCuota } from '../../../polizas/domain/estado-cuota';
import type { Recibo } from '../../domain/recibo';
import { reciboNoAnclado } from '../../domain/errores';
import type {
  DatosAnulacionRecibo,
  DatosCorreoRecibo,
  DatosReciboImprimible,
  FiltrosRecibos,
  FiltrosRecibosCliente,
  PaginaRecibos,
  ReciboDelCliente,
  RecibosRepositoryPort,
} from '../../application/ports/recibos.repository.port';
import { mapearRecibo } from './recibo.mapper';

const INCLUDE = { pago: { include: { poliza: true } } } as const;

const SELECT_IMPRIMIBLE = {
  codigo: true,
  estado: true,
  creadoEn: true,
  ancladoEn: true,
  txHash: true,
  pago: {
    select: {
      monto: true,
      fechaPago: true,
      referencia: true,
      metodoPago: { select: { codigo: true } },
      poliza: {
        select: {
          numero: true,
          clienteId: true,
          ramo: { select: { nombre: true } },
          aseguradora: { select: { nombre: true } },
          cliente: {
            select: { identificacion: true, nombres: true, apellidos: true, razonSocial: true },
          },
        },
      },
    },
  },
} as const;

interface FilaCuotaBloqueada {
  id: string;
  numero: number;
  valor: Prisma.Decimal;
  fechaVencimiento: Date;
}

interface FilaPagadoPorCuota {
  cuotaId: string;
  total: Prisma.Decimal;
}

/** D19: la proyección del portal; ni la sal ni el payload canónico salen de la base. */
const SELECT_DEL_CLIENTE = {
  id: true,
  codigo: true,
  estado: true,
  idOnchain: true,
  hashRecibo: true,
  txHash: true,
  creadoEn: true,
  enviadoEn: true,
  ancladoEn: true,
  pago: {
    select: { monto: true, fechaPago: true, poliza: { select: { numero: true } } },
  },
} as const;

interface FilaReciboDelCliente {
  id: string;
  codigo: string;
  estado: ReciboDelCliente['estado'];
  idOnchain: string;
  hashRecibo: string;
  txHash: string | null;
  creadoEn: Date;
  enviadoEn: Date | null;
  ancladoEn: Date | null;
  pago: {
    monto: { toFixed(digitos: number): string };
    fechaPago: Date;
    poliza: { numero: string };
  };
}

function aReciboDelCliente(fila: FilaReciboDelCliente): ReciboDelCliente {
  return {
    id: fila.id,
    codigo: fila.codigo,
    estado: fila.estado,
    idOnchain: fila.idOnchain,
    hashRecibo: fila.hashRecibo,
    txHash: fila.txHash,
    creadoEn: fila.creadoEn.toISOString(),
    enviadoEn: fila.enviadoEn?.toISOString() ?? null,
    ancladoEn: fila.ancladoEn?.toISOString() ?? null,
    numeroPoliza: fila.pago.poliza.numero,
    monto: fila.pago.monto.toFixed(2),
    fechaPago: fila.pago.fechaPago.toISOString().slice(0, 10),
  };
}

function nombreCliente(cliente: {
  nombres: string | null;
  apellidos: string | null;
  razonSocial: string | null;
}): string {
  return cliente.razonSocial ?? [cliente.nombres, cliente.apellidos].filter(Boolean).join(' ');
}

/** `estados` gana a `estado`: un único estado viaja como `in` de un elemento. */
function filtroEstado(filtros: FiltrosRecibos): Prisma.ReciboWhereInput {
  if (filtros.estados && filtros.estados.length > 0) {
    return { estado: { in: filtros.estados } };
  }
  return filtros.estado ? { estado: filtros.estado } : {};
}

@Injectable()
export class PrismaRecibosRepository implements RecibosRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async buscarPorId(id: string): Promise<Recibo | null> {
    const fila = await this.prisma.recibo.findUnique({ where: { id }, include: INCLUDE });
    return fila ? mapearRecibo(fila) : null;
  }

  async buscarPorCodigo(codigo: string): Promise<Recibo | null> {
    const fila = await this.prisma.recibo.findUnique({ where: { codigo }, include: INCLUDE });
    return fila ? mapearRecibo(fila) : null;
  }

  async listar(filtros: FiltrosRecibos): Promise<PaginaRecibos> {
    const pagoFiltro: Prisma.PagoWhereInput = {};
    if (filtros.polizaId) {
      pagoFiltro.polizaId = filtros.polizaId;
    }
    if (filtros.clienteId) {
      pagoFiltro.poliza = { clienteId: filtros.clienteId };
    }

    const q = filtros.q?.trim();
    const where: Prisma.ReciboWhereInput = {
      ...filtroEstado(filtros),
      ...(Object.keys(pagoFiltro).length > 0 ? { pago: pagoFiltro } : {}),
      ...(filtros.desde || filtros.hasta
        ? {
            creadoEn: {
              ...(filtros.desde ? { gte: new Date(`${filtros.desde}T00:00:00.000Z`) } : {}),
              ...(filtros.hasta ? { lte: new Date(`${filtros.hasta}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: [
              { codigo: { contains: q, mode: 'insensitive' } },
              { pago: { poliza: { numero: { contains: q, mode: 'insensitive' } } } },
              {
                pago: {
                  poliza: {
                    cliente: {
                      busqueda: { contains: normalizarBusqueda(q), mode: 'insensitive' },
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [filas, total] = await this.prisma.$transaction([
      this.prisma.recibo.findMany({
        where,
        include: INCLUDE,
        orderBy: { creadoEn: 'desc' },
        skip: (filtros.pagina - 1) * filtros.porPagina,
        take: filtros.porPagina,
      }),
      this.prisma.recibo.count({ where }),
    ]);

    return { items: filas.map((fila) => mapearRecibo(fila)), total };
  }

  async listarDelCliente(
    filtros: FiltrosRecibosCliente,
  ): Promise<{ items: ReciboDelCliente[]; total: number }> {
    const where = {
      estado: filtros.estado,
      pago: { poliza: { clienteId: filtros.clienteId } },
    };
    const [filas, total] = await this.prisma.$transaction([
      this.prisma.recibo.findMany({
        where,
        select: SELECT_DEL_CLIENTE,
        orderBy: { creadoEn: 'desc' },
        skip: (filtros.pagina - 1) * filtros.porPagina,
        take: filtros.porPagina,
      }),
      this.prisma.recibo.count({ where }),
    ]);
    return { items: filas.map((fila) => aReciboDelCliente(fila)), total };
  }

  async buscarDelCliente(id: string, clienteId: string): Promise<ReciboDelCliente | null> {
    const fila = await this.prisma.recibo.findFirst({
      where: { id, pago: { poliza: { clienteId } } },
      select: SELECT_DEL_CLIENTE,
    });
    return fila ? aReciboDelCliente(fila) : null;
  }

  async buscarImprimible(id: string): Promise<DatosReciboImprimible | null> {
    const fila = await this.prisma.recibo.findUnique({ where: { id }, select: SELECT_IMPRIMIBLE });
    if (!fila) return null;
    const { pago } = fila;
    return {
      codigo: fila.codigo,
      estado: fila.estado,
      creadoEn: fila.creadoEn.toISOString(),
      ancladoEn: fila.ancladoEn?.toISOString() ?? null,
      txHash: fila.txHash,
      pago: {
        monto: pago.monto.toFixed(2),
        fechaPago: pago.fechaPago.toISOString().slice(0, 10),
        // El catálogo solo contiene códigos de `METODOS_PAGO`.
        metodo: pago.metodoPago.codigo as MetodoPago,
        referencia: pago.referencia,
      },
      poliza: {
        numero: pago.poliza.numero,
        ramo: pago.poliza.ramo.nombre,
        aseguradora: pago.poliza.aseguradora.nombre,
        clienteId: pago.poliza.clienteId,
      },
      cliente: {
        nombre: nombreCliente(pago.poliza.cliente),
        identificacion: pago.poliza.cliente.identificacion,
      },
    };
  }

  async buscarDatosCorreo(id: string): Promise<DatosCorreoRecibo | null> {
    const fila = await this.prisma.recibo.findUnique({
      where: { id },
      select: {
        id: true,
        codigo: true,
        anonimizadoEn: true,
        pago: {
          select: {
            estado: true,
            monto: true,
            fechaPago: true,
            poliza: {
              select: {
                numero: true,
                cliente: {
                  select: { email: true, nombres: true, apellidos: true, razonSocial: true },
                },
              },
            },
          },
        },
      },
    });
    if (!fila) return null;
    return {
      id: fila.id,
      codigo: fila.codigo,
      anonimizadoEn: fila.anonimizadoEn?.toISOString() ?? null,
      estadoPago: fila.pago.estado,
      monto: fila.pago.monto.toFixed(2),
      fechaPago: fila.pago.fechaPago.toISOString().slice(0, 10),
      numeroPoliza: fila.pago.poliza.numero,
      clienteNombre: nombreCliente(fila.pago.poliza.cliente),
      clienteEmail: fila.pago.poliza.cliente.email,
    };
  }

  async guardar(recibo: Recibo): Promise<Recibo> {
    const fila = await this.prisma.recibo.update({
      where: { id: recibo.id },
      data: {
        estado: recibo.estado,
        txHash: recibo.txHash,
        blockNumber: recibo.blockNumber === null ? null : BigInt(recibo.blockNumber),
        gasUsed: recibo.gasUsed === null ? null : BigInt(recibo.gasUsed),
        effectiveGasPrice:
          recibo.effectiveGasPrice === null ? null : BigInt(recibo.effectiveGasPrice),
        intentos: recibo.intentos,
        ultimoError: recibo.ultimoError,
        enviadoEn: recibo.enviadoEn === null ? null : new Date(recibo.enviadoEn),
        ancladoEn: recibo.ancladoEn === null ? null : new Date(recibo.ancladoEn),
      },
      include: INCLUDE,
    });
    return mapearRecibo(fila);
  }

  /**
   * D17: la anulación revierte el pago en la misma transacción. El estado del recibo se escribe
   * primero y con `estado: ANCLADO`: dos anulaciones simultáneas no revierten dos veces.
   */
  async anular(datos: DatosAnulacionRecibo): Promise<Recibo> {
    const fila = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.recibo.updateMany({
        where: { id: datos.reciboId, estado: 'ANCLADO' },
        data: {
          estado: 'ANULADO',
          motivoAnulacion: datos.motivo,
          motivoHash: datos.motivoHash,
          anuladoPorId: datos.anuladoPorId,
          anuladoEn: datos.anuladoEn,
        },
      });
      if (count === 0) {
        throw reciboNoAnclado();
      }

      const { polizaId } = await tx.pago.findUniqueOrThrow({
        where: { id: datos.pagoId },
        select: { polizaId: true },
      });
      // Mismo bloqueo que `validarYCrearRecibo`: la reversión y la aplicación de un pago nuevo se
      // serializan por póliza.
      await tx.$queryRaw`
        SELECT "id" FROM "cuota" WHERE "poliza_id" = ${polizaId}::uuid FOR UPDATE`;

      await tx.pago.update({ where: { id: datos.pagoId }, data: { estado: 'ANULADO' } });
      await tx.aplicacionPago.updateMany({
        where: { pagoId: datos.pagoId, revertidaEn: null },
        data: { revertidaEn: datos.anuladoEn },
      });
      await this.recalcularCuotas(tx, polizaId, fechaEnGuayaquil(datos.anuladoEn));

      return tx.recibo.findUniqueOrThrow({ where: { id: datos.reciboId }, include: INCLUDE });
    });
    return mapearRecibo(fila);
  }

  /**
   * D17: `valorPagado` vuelve a ser la suma de las aplicaciones no revertidas y el estado se
   * recalcula por fecha (PENDIENTE, PARCIAL o VENCIDA). Mantiene el invariante de ADR-020.
   */
  private async recalcularCuotas(
    tx: Prisma.TransactionClient,
    polizaId: string,
    hoy: string,
  ): Promise<void> {
    const cuotas = await tx.$queryRaw<FilaCuotaBloqueada[]>`
      SELECT "id", "numero", "valor", "fecha_vencimiento" AS "fechaVencimiento"
      FROM "cuota" WHERE "poliza_id" = ${polizaId}::uuid`;
    const pagado = await tx.$queryRaw<FilaPagadoPorCuota[]>`
      SELECT "cuota_id" AS "cuotaId", SUM("monto") AS "total"
      FROM "aplicacion_pago"
      WHERE "poliza_id" = ${polizaId}::uuid AND "revertida_en" IS NULL
      GROUP BY "cuota_id"`;
    const porCuota = new Map(pagado.map((fila) => [fila.cuotaId, fila.total.toFixed(2)]));

    for (const cuota of cuotas) {
      const valorPagado = porCuota.get(cuota.id) ?? '0.00';
      // La columna no admite más que 0 <= valor_pagado <= valor (ck_cuota_valor_pagado).
      const dentroDelValor = Math.min(aCentavos(valorPagado), aCentavos(cuota.valor.toFixed(2)));
      const pagadoFinal = aMonto(dentroDelValor);
      await tx.cuota.update({
        where: { id: cuota.id },
        data: {
          valorPagado: pagadoFinal,
          estado: estadoDeCuota(
            {
              valor: cuota.valor.toFixed(2),
              valorPagado: pagadoFinal,
              fechaVencimiento: cuota.fechaVencimiento.toISOString().slice(0, 10),
            },
            hoy,
          ),
        },
      });
    }
  }

  /**
   * El barrido cubre también los ENVIADO (caída tras enviar o espera del
   * receipt agotada): `AnclarReciboUseCase` es idempotente y solo sincroniza; la
   * antigüedad se mide desde `enviadoEn`.
   */
  async listarPendientes(antesDe: Date): Promise<Recibo[]> {
    const filas = await this.prisma.recibo.findMany({
      where: {
        OR: [
          { estado: 'PENDIENTE_ANCLAJE', creadoEn: { lt: antesDe } },
          { estado: 'ENVIADO', enviadoEn: { lt: antesDe } },
        ],
      },
      include: INCLUDE,
      orderBy: { creadoEn: 'asc' },
    });
    return filas.map((fila) => mapearRecibo(fila));
  }

  async listarAnulacionesPorConfirmar(desde: Date, hasta: Date): Promise<Recibo[]> {
    const filas = await this.prisma.recibo.findMany({
      where: {
        estado: 'ANULADO',
        motivoHash: { not: null },
        // Solo se anula un ANCLADO: sin txHash el recibo nunca llegó a la cadena.
        txHash: { not: null },
        anonimizadoEn: null,
        anuladoEn: { gte: desde, lt: hasta },
      },
      include: INCLUDE,
      orderBy: { anuladoEn: 'asc' },
    });
    return filas.map((fila) => mapearRecibo(fila));
  }

  async contarPendientes(): Promise<number> {
    return this.prisma.recibo.count({
      where: { estado: { in: ['PENDIENTE_ANCLAJE', 'ENVIADO'] } },
    });
  }
}
