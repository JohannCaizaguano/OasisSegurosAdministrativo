import type { Cuota, EstadoPoliza, OrdenPoliza } from '@oasis/shared';
import { aCentavos, aMonto, fechaEnGuayaquil } from '@oasis/shared';
import { Inject, Injectable } from '@nestjs/common';

import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { TOKENS_TRANSVERSALES } from '../../../../shared-kernel/tokens';
import { Prisma, type EstadoPago } from '../../../../generated/prisma/client';
import { cuotaVencidaDe, proximaCuotaDe, type CuotaConEstado } from '../../domain/avance-poliza';
import { polizaModificada } from '../../domain/errores';
import { estadoDeCuota } from '../../domain/estado-cuota';
import { formatearNumeroPoliza } from '../../domain/numero-poliza';
import type { CuotaDelPlan } from '../../domain/plan-cuotas';
import { Poliza } from '../../domain/poliza';
import type {
  CuotaEnCartera,
  DatosActualizarPoliza,
  DatosCrearPoliza,
  FiltrosCartera,
  FiltrosPolizas,
  OpcionesPoliza,
  PaginaPolizas,
  PolizasRepositoryPort,
  RamoResumen,
} from '../../application/ports/polizas.repository.port';

interface FilaPoliza {
  id: string;
  numero: string;
  clienteId: string;
  aseguradoraId: string;
  ramoId: string;
  ramo: { nombre: string; codigo: string };
  primaTotal: { toString(): string };
  fechaInicio: Date;
  fechaFin: Date;
  estado: 'VIGENTE' | 'VENCIDA' | 'CANCELADA';
  cobertura: string | null;
  condiciones: string | null;
  createdAt: Date;
  updatedAt: Date;
  _count: { pagos: number; cuotas: number };
  cliente?: { nombres: string | null; apellidos: string | null; razonSocial: string | null };
  aseguradora?: { nombre: string };
  /** D25: solo en las lecturas del portal. */
  cuotas?: {
    numero: number;
    valor: { toFixed(digitos: number): string };
    valorPagado: { toFixed(digitos: number): string };
    fechaVencimiento: Date;
    estado: CuotaConEstado['estado'];
  }[];
}

/** Un pago ANULADO también cuenta: sus aplicaciones revertidas siguen referenciando las cuotas (FK Restrict). */
const ESTADOS_CON_APLICACIONES: EstadoPago[] = ['VALIDADO', 'ANULADO'];

/**
 * `tienePagosValidados` (D11) y `enMora` (D15) salen de `_count` filtrados, sin N+1.
 */
const INCLUIR_POLIZA = {
  cliente: true,
  aseguradora: true,
  ramo: true,
  _count: {
    select: {
      pagos: { where: { estado: { in: ESTADOS_CON_APLICACIONES } } },
      cuotas: { where: { estado: 'VENCIDA' as const } },
    },
  },
} as const;

const aFecha = (fecha: string) => new Date(`${fecha}T00:00:00.000Z`);
const MS_POR_DIA = 86_400_000;

function sumarDias(iso: string, dias: number): string {
  const fecha = aFecha(iso);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

function diasEntre(desdeIso: string, hastaIso: string): number {
  return Math.round((aFecha(hastaIso).getTime() - aFecha(desdeIso).getTime()) / MS_POR_DIA);
}

/** D15: `recientes` es el orden por defecto. */
const ORDEN_POLIZAS: Record<OrdenPoliza, Prisma.PolizaOrderByWithRelationInput[]> = {
  recientes: [{ createdAt: 'desc' }],
  fechaFinAsc: [{ fechaFin: 'asc' }, { numero: 'asc' }],
  fechaFinDesc: [{ fechaFin: 'desc' }, { numero: 'desc' }],
};

/** D25: una sola consulta trae la póliza con sus cuotas no PAGADAS, sin N+1. */
const INCLUIR_CUOTAS = {
  cuotas: {
    where: { estado: { not: 'PAGADA' as const } },
    select: {
      numero: true,
      valor: true,
      valorPagado: true,
      fechaVencimiento: true,
      estado: true,
    },
    orderBy: { numero: 'asc' as const },
  },
} as const;

const CAMPOS_RAMO = { id: true, codigo: true, nombre: true } as const;

@Injectable()
export class PrismaPolizasRepository implements PolizasRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(TOKENS_TRANSVERSALES.CLOCK) private readonly clock: ClockPort,
  ) {}

  async crear(datos: DatosCrearPoliza): Promise<Poliza> {
    const anio = Number(fechaEnGuayaquil(this.clock.ahora()).slice(0, 4));
    const fila = await this.prisma.$transaction(async (tx) => {
      const [{ ultimoNumero }] = await tx.$queryRaw<Array<{ ultimoNumero: number }>>`
        INSERT INTO "secuencia_poliza" ("anio", "ultimo_numero")
        VALUES (${anio}, 1)
        ON CONFLICT ("anio")
        DO UPDATE SET "ultimo_numero" = "secuencia_poliza"."ultimo_numero" + 1
        RETURNING "ultimo_numero" AS "ultimoNumero"`;
      const numero = formatearNumeroPoliza(anio, ultimoNumero);

      return tx.poliza.create({
        data: {
          numero,
          clienteId: datos.clienteId,
          aseguradoraId: datos.aseguradoraId,
          ramoId: datos.ramoId,
          primaTotal: datos.primaTotal,
          fechaInicio: aFecha(datos.fechaInicio),
          fechaFin: aFecha(datos.fechaFin),
          cobertura: datos.cobertura,
          condiciones: datos.condiciones,
          // D11: pago único por defecto, creado en la misma escritura que la póliza.
          cuotas: {
            create: {
              numero: 1,
              valor: datos.primaTotal,
              fechaVencimiento: aFecha(datos.fechaInicio),
            },
          },
        },
        include: INCLUIR_POLIZA,
      });
    });
    return this.mapear(fila, datos.primaTotal);
  }

  async listar(filtros: FiltrosPolizas): Promise<PaginaPolizas> {
    const tieneFiltroVencimiento =
      filtros.venceEnDias !== undefined ||
      filtros.venceDesde !== undefined ||
      filtros.venceHasta !== undefined;
    const hoy = fechaEnGuayaquil(this.clock.ahora());
    const desde = filtros.venceDesde ?? (filtros.venceEnDias !== undefined ? hoy : undefined);
    const hasta =
      filtros.venceHasta ??
      (filtros.venceEnDias !== undefined ? sumarDias(hoy, filtros.venceEnDias) : undefined);

    const where: Prisma.PolizaWhereInput = {
      clienteId: filtros.clienteId,
      aseguradoraId: filtros.aseguradoraId,
      estado: tieneFiltroVencimiento ? 'VIGENTE' : filtros.estado,
      ...(filtros.q ? { numero: { contains: filtros.q, mode: 'insensitive' as const } } : {}),
      ...(desde || hasta
        ? {
            fechaFin: {
              ...(desde ? { gte: aFecha(desde) } : {}),
              ...(hasta ? { lte: aFecha(hasta) } : {}),
            },
          }
        : {}),
    };
    const ordenEfectivo: OrdenPoliza =
      tieneFiltroVencimiento && filtros.orden === 'recientes' ? 'fechaFinAsc' : filtros.orden;

    const [filas, total] = await this.prisma.$transaction([
      this.prisma.poliza.findMany({
        where,
        include: { ...INCLUIR_POLIZA, ...(filtros.conCuotas ? INCLUIR_CUOTAS : {}) },
        orderBy: ORDEN_POLIZAS[ordenEfectivo],
        skip: (filtros.pagina - 1) * filtros.porPagina,
        take: filtros.porPagina,
      }),
      this.prisma.poliza.count({ where }),
    ]);

    // D6: un solo groupBy por página para los saldos, sin una consulta por póliza.
    const pagado = await this.pagadoPorPoliza(filas.map((fila) => fila.id));
    return {
      items: filas.map((fila) =>
        this.mapear(fila, this.saldo(fila.primaTotal.toString(), pagado.get(fila.id) ?? '0.00')),
      ),
      total,
    };
  }

  /** D19: `clienteId`, cuando llega, entra en el `where`; el ajeno se comporta como inexistente. */
  async buscarPorId(id: string, opciones: OpcionesPoliza = {}): Promise<Poliza | null> {
    const include = { ...INCLUIR_POLIZA, ...(opciones.conCuotas ? INCLUIR_CUOTAS : {}) };
    const [fila, pagado] = await Promise.all([
      opciones.clienteId
        ? this.prisma.poliza.findFirst({ where: { id, clienteId: opciones.clienteId }, include })
        : this.prisma.poliza.findUnique({ where: { id }, include }),
      this.pagadoDePoliza(id),
    ]);
    return fila ? this.mapear(fila, this.saldo(fila.primaTotal.toString(), pagado)) : null;
  }

  /** Escritura condicional: solo si sigue VIGENTE y, al cambiar la prima, sin pagos validados. */
  async actualizar(
    id: string,
    datos: DatosActualizarPoliza,
    cuotas?: CuotaDelPlan[],
  ): Promise<Poliza> {
    const count = cuotas
      ? await this.prisma.$transaction(async (tx) => {
          const validadosAntes = await this.contarPagosValidados(tx, id);
          await this.bloquearCuotas(tx, id);
          // Si el recuento cambió mientras se esperaba el bloqueo, el plan calculado por el
          // caso de uso ya no refleja el saldo y no debe aplicarse.
          if ((await this.contarPagosValidados(tx, id)) !== validadosAntes) {
            throw polizaModificada();
          }
          const escritas = await this.escribirPoliza(tx, id, datos);
          if (escritas > 0) await this.ajustarCuotas(tx, id, cuotas);
          return escritas;
        })
      : await this.escribirPoliza(this.prisma, id, datos);
    return this.releerTrasEscribir(id, count);
  }

  async listarCuotas(polizaId: string): Promise<Cuota[]> {
    const filas = await this.prisma.cuota.findMany({
      where: { polizaId },
      orderBy: { numero: 'asc' },
      include: {
        aplicaciones: {
          select: { pagoId: true, monto: true, creadoEn: true },
          orderBy: { creadoEn: 'asc' },
        },
      },
    });
    return filas.map((fila) => ({
      id: fila.id,
      numero: fila.numero,
      valor: fila.valor.toFixed(2),
      valorPagado: fila.valorPagado.toFixed(2),
      fechaVencimiento: fila.fechaVencimiento.toISOString().slice(0, 10),
      estado: fila.estado,
      aplicaciones: fila.aplicaciones.map((aplicacion) => ({
        pagoId: aplicacion.pagoId,
        monto: aplicacion.monto.toFixed(2),
        fecha: aplicacion.creadoEn.toISOString(),
      })),
    }));
  }

  /**
   * Único borrado del sistema (ADR-020): las cuotas sin aplicaciones no son evidencia.
   * ponytail: techo, reemplazo completo del plan; salida, versionar planes si el negocio pide
   * historial.
   */
  async reemplazarCuotas(polizaId: string, cuotas: CuotaDelPlan[]): Promise<Cuota[]> {
    await this.prisma.$transaction(async (tx) => {
      await this.bloquearCuotas(tx, polizaId);
      // Un VALIDADO o ANULADO que aparece tras la comprobación del caso de uso es una carrera: 409 y nunca
      // el 500 de la FK de AplicacionPago. El 422 lo decide el caso de uso antes de llegar aquí.
      if ((await this.contarPagosValidados(tx, polizaId)) > 0) {
        throw polizaModificada();
      }
      const vigente = await tx.poliza.count({ where: { id: polizaId, estado: 'VIGENTE' } });
      if (vigente === 0) {
        throw polizaModificada();
      }
      await this.escribirCuotas(tx, polizaId, cuotas);
    });
    return this.listarCuotas(polizaId);
  }

  async listarCartera(
    filtros: FiltrosCartera,
  ): Promise<{ items: CuotaEnCartera[]; total: number }> {
    const where = {
      estado: { not: 'PAGADA' as const },
      // Solo la cartera viva: las pólizas CANCELADAS o VENCIDAS no se cobran (HU-38).
      poliza: {
        estado: 'VIGENTE' as const,
        ...(filtros.clienteId ? { clienteId: filtros.clienteId } : {}),
        ...(filtros.aseguradoraId ? { aseguradoraId: filtros.aseguradoraId } : {}),
      },
      ...(filtros.vencimientoDesde || filtros.vencimientoHasta
        ? {
            fechaVencimiento: {
              ...(filtros.vencimientoDesde ? { gte: aFecha(filtros.vencimientoDesde) } : {}),
              ...(filtros.vencimientoHasta ? { lte: aFecha(filtros.vencimientoHasta) } : {}),
            },
          }
        : {}),
    };
    const [filas, total] = await this.prisma.$transaction([
      this.prisma.cuota.findMany({
        where,
        include: {
          poliza: {
            select: {
              id: true,
              numero: true,
              ramo: { select: { nombre: true, codigo: true } },
              aseguradora: { select: { nombre: true } },
              cliente: { select: { id: true, nombres: true, apellidos: true, razonSocial: true } },
            },
          },
        },
        orderBy: [{ fechaVencimiento: 'asc' }, { numero: 'asc' }, { id: 'asc' }],
        skip: (filtros.pagina - 1) * filtros.porPagina,
        take: filtros.porPagina,
      }),
      this.prisma.cuota.count({ where }),
    ]);
    return {
      items: filas.map((fila) => ({
        cuotaId: fila.id,
        numero: fila.numero,
        valor: fila.valor.toFixed(2),
        valorPagado: fila.valorPagado.toFixed(2),
        fechaVencimiento: fila.fechaVencimiento.toISOString().slice(0, 10),
        // El `where` excluye PAGADA.
        estado: fila.estado as CuotaEnCartera['estado'],
        poliza: {
          id: fila.poliza.id,
          numero: fila.poliza.numero,
          ramo: fila.poliza.ramo.nombre,
          ramoCodigo: fila.poliza.ramo.codigo,
          aseguradora: fila.poliza.aseguradora.nombre,
        },
        cliente: { id: fila.poliza.cliente.id, nombre: this.nombreCliente(fila.poliza.cliente) },
      })),
      total,
    };
  }

  async marcarCuotasVencidas(hoy: string): Promise<number> {
    const { count } = await this.prisma.cuota.updateMany({
      where: { estado: { in: ['PENDIENTE', 'PARCIAL'] }, fechaVencimiento: { lt: aFecha(hoy) } },
      data: { estado: 'VENCIDA' },
    });
    return count;
  }

  /** HU-66: marca VENCIDA toda póliza VIGENTE vencida antes de `hoy` y deja registro en bitácora. */
  async marcarPolizasVencidas(hoy: string): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const actualizadas = await tx.poliza.updateManyAndReturn({
        where: { estado: 'VIGENTE', fechaFin: { lt: aFecha(hoy) } },
        data: { estado: 'VENCIDA' },
        select: { id: true },
      });
      if (actualizadas.length === 0) return 0;
      await tx.bitacoraAuditoria.createMany({
        data: actualizadas.map(({ id }) => ({
          usuarioId: null,
          accion: 'CAMBIAR_ESTADO',
          entidad: 'Poliza',
          entidadId: id,
          detalle: { estadoAnterior: 'VIGENTE', estadoNuevo: 'VENCIDA', origen: 'SISTEMA' },
        })),
      });
      return actualizadas.length;
    });
  }

  private async escribirPoliza(
    cliente: Prisma.TransactionClient,
    id: string,
    datos: DatosActualizarPoliza,
  ): Promise<number> {
    const { count } = await cliente.poliza.updateMany({
      where: {
        id,
        estado: 'VIGENTE',
        ...(datos.primaTotal !== undefined ? { pagos: { none: { estado: 'VALIDADO' } } } : {}),
      },
      data: {
        ...datos,
        ...(datos.fechaInicio ? { fechaInicio: aFecha(datos.fechaInicio) } : {}),
        ...(datos.fechaFin ? { fechaFin: aFecha(datos.fechaFin) } : {}),
      },
    });
    return count;
  }

  /**
   * D12: serializa con `validarYCrearRecibo`, que bloquea las mismas cuotas antes de aplicar el
   * pago; todo lo que decida sobre el plan va después de este bloqueo.
   */
  private async bloquearCuotas(tx: Prisma.TransactionClient, polizaId: string): Promise<void> {
    await tx.$queryRaw`
      SELECT "id" FROM "cuota" WHERE "poliza_id" = ${polizaId}::uuid FOR UPDATE`;
  }

  private contarPagosValidados(tx: Prisma.TransactionClient, polizaId: string): Promise<number> {
    return tx.pago.count({ where: { polizaId, estado: { in: ESTADOS_CON_APLICACIONES } } });
  }

  private async escribirCuotas(
    tx: Prisma.TransactionClient,
    polizaId: string,
    cuotas: CuotaDelPlan[],
  ): Promise<void> {
    await tx.cuota.deleteMany({ where: { polizaId } });
    await tx.cuota.createMany({
      data: cuotas.map((c) => ({
        polizaId,
        numero: c.numero,
        valor: c.valor,
        fechaVencimiento: aFecha(c.fechaVencimiento),
      })),
    });
  }

  /**
   * D13 al editar la póliza: el plan conserva su número de cuotas, así que se actualiza en sitio.
   * Borrar y recrear rompería las aplicaciones de pagos (HU-36) y perdería `valorPagado`.
   */
  private async ajustarCuotas(
    tx: Prisma.TransactionClient,
    polizaId: string,
    cuotas: CuotaDelPlan[],
  ): Promise<void> {
    const hoy = fechaEnGuayaquil(new Date());
    const actuales = await tx.cuota.findMany({
      where: { polizaId },
      select: { numero: true, valorPagado: true },
    });
    const pagadoPorNumero = new Map(actuales.map((c) => [c.numero, c.valorPagado.toFixed(2)]));
    for (const cuota of cuotas) {
      const valorPagado = pagadoPorNumero.get(cuota.numero) ?? '0.00';
      await tx.cuota.update({
        where: { polizaId_numero: { polizaId, numero: cuota.numero } },
        data: {
          valor: cuota.valor,
          fechaVencimiento: aFecha(cuota.fechaVencimiento),
          // Una VENCIDA cuyo vencimiento pasa al futuro deja de estarlo (y sale de la mora).
          estado: estadoDeCuota({ ...cuota, valorPagado }, hoy),
        },
      });
    }
  }

  /**
   * D17 (arrastre de S5): se serializa con `reemplazarCuotas`, la validación de un pago y la
   * anulación de un recibo sobre las cuotas de la póliza. Si un pago pasó a VALIDADO mientras se
   * esperaba el bloqueo, el estado de la póliza ya no se puede cambiar a ciegas: 409.
   */
  async cambiarEstado(id: string, estado: EstadoPoliza): Promise<Poliza> {
    const count = await this.prisma.$transaction(async (tx) => {
      const validadosAntes = await this.contarPagosValidados(tx, id);
      await this.bloquearCuotas(tx, id);
      if ((await this.contarPagosValidados(tx, id)) !== validadosAntes) {
        throw polizaModificada();
      }
      const { count: escritas } = await tx.poliza.updateMany({
        where: { id, estado: 'VIGENTE' },
        data: { estado },
      });
      return escritas;
    });
    return this.releerTrasEscribir(id, count);
  }

  async buscarClienteParaPoliza(id: string): Promise<{ activo: boolean } | null> {
    return this.prisma.cliente.findUnique({ where: { id }, select: { activo: true } });
  }

  async existeAseguradora(id: string): Promise<boolean> {
    const fila = await this.prisma.aseguradora.findUnique({ where: { id }, select: { id: true } });
    return fila !== null;
  }

  async buscarRamoActivoPorId(id: string): Promise<RamoResumen | null> {
    return this.prisma.ramo.findFirst({
      where: { id, activo: true },
      select: CAMPOS_RAMO,
    });
  }

  async listarRamosActivos(): Promise<RamoResumen[]> {
    return this.prisma.ramo.findMany({
      where: { activo: true },
      select: CAMPOS_RAMO,
      orderBy: { nombre: 'asc' },
    });
  }

  private async releerTrasEscribir(id: string, filasEscritas: number): Promise<Poliza> {
    if (filasEscritas === 0) {
      throw polizaModificada();
    }
    const [fila, pagado] = await Promise.all([
      this.prisma.poliza.findUniqueOrThrow({ where: { id }, include: INCLUIR_POLIZA }),
      this.pagadoDePoliza(id),
    ]);
    return this.mapear(fila, this.saldo(fila.primaTotal.toString(), pagado));
  }

  /** D6: suma de pagos VALIDADOS de una póliza con `aggregate`. */
  private async pagadoDePoliza(polizaId: string): Promise<string> {
    const { _sum } = await this.prisma.pago.aggregate({
      where: { polizaId, estado: 'VALIDADO' },
      _sum: { monto: true },
    });
    return _sum.monto?.toFixed(2) ?? '0.00';
  }

  /** D6: suma de pagos VALIDADOS de toda la página con un solo `groupBy`. */
  private async pagadoPorPoliza(polizaIds: string[]): Promise<Map<string, string>> {
    if (polizaIds.length === 0) return new Map();
    const filas = await this.prisma.pago.groupBy({
      by: ['polizaId'],
      where: { polizaId: { in: polizaIds }, estado: 'VALIDADO' },
      _sum: { monto: true },
    });
    return new Map(filas.map((fila) => [fila.polizaId, fila._sum.monto?.toFixed(2) ?? '0.00']));
  }

  private saldo(primaTotal: string, pagado: string): string {
    return aMonto(aCentavos(primaTotal) - aCentavos(pagado));
  }

  private mapear(fila: FilaPoliza, saldo: string): Poliza {
    // D25: sin cuotas cargadas el avance queda en null; el portal las pide en la misma consulta.
    const hoy = fechaEnGuayaquil(this.clock.ahora());
    const cuotas: CuotaConEstado[] = (fila.cuotas ?? []).map((cuota) => ({
      numero: cuota.numero,
      valor: cuota.valor.toFixed(2),
      valorPagado: cuota.valorPagado.toFixed(2),
      fechaVencimiento: cuota.fechaVencimiento.toISOString().slice(0, 10),
      estado: cuota.estado,
    }));
    return Poliza.reconstituir({
      proximaCuota: proximaCuotaDe(cuotas, hoy),
      cuotaVencida: cuotaVencidaDe(cuotas, hoy),
      id: fila.id,
      numero: fila.numero,
      clienteId: fila.clienteId,
      aseguradoraId: fila.aseguradoraId,
      ramoId: fila.ramoId,
      ramo: fila.ramo.nombre,
      ramoCodigo: fila.ramo.codigo,
      primaTotal: fila.primaTotal.toString(),
      saldo,
      fechaInicio: fila.fechaInicio.toISOString().slice(0, 10),
      fechaFin: fila.fechaFin.toISOString().slice(0, 10),
      estado: fila.estado,
      cobertura: fila.cobertura,
      condiciones: fila.condiciones,
      tienePagosValidados: fila._count.pagos > 0,
      enMora: fila._count.cuotas > 0,
      diasParaVencer:
        fila.estado === 'VIGENTE' ? diasEntre(hoy, fila.fechaFin.toISOString().slice(0, 10)) : null,
      clienteNombre: fila.cliente ? this.nombreCliente(fila.cliente) : undefined,
      aseguradoraNombre: fila.aseguradora?.nombre,
      createdAt: fila.createdAt.toISOString(),
      updatedAt: fila.updatedAt.toISOString(),
    });
  }

  private nombreCliente(cliente: {
    nombres: string | null;
    apellidos: string | null;
    razonSocial: string | null;
  }): string {
    if (cliente.razonSocial) {
      return cliente.razonSocial;
    }
    return [cliente.nombres, cliente.apellidos].filter(Boolean).join(' ');
  }
}
