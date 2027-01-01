import type {
  ActualizarRamoInput,
  CrearRamoInput,
  Cuota,
  DocumentoPoliza,
  EstadoPoliza,
  GestionCobranza,
  OrdenCartera,
  OrdenPoliza,
  RamoDetalle,
  TipoMimeDocumentoPoliza,
} from '@oasis/shared';
import { aCentavos, aMonto, fechaEnGuayaquil } from '@oasis/shared';
import { Inject, Injectable } from '@nestjs/common';

import { esConflictoUnico } from '../../../../infrastructure/prisma/errores-prisma';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { ConflictoError } from '../../../../shared-kernel/domain-error';
import { TOKENS_TRANSVERSALES } from '../../../../shared-kernel/tokens';
import { Prisma, type EstadoPago } from '../../../../generated/prisma/client';
import { cuotaVencidaDe, proximaCuotaDe, type CuotaConEstado } from '../../domain/avance-poliza';
import { polizaModificada } from '../../domain/errores';
import { estadoDeCuota } from '../../domain/estado-cuota';
import { formatearNumeroPoliza } from '../../domain/numero-poliza';
import { validarReprogramacionCuotas, type CuotaDelPlan } from '../../domain/plan-cuotas';
import { Poliza } from '../../domain/poliza';
import type {
  CuotaEnCartera,
  CuotaPorRecordar,
  DatosActualizarPoliza,
  DatosCrearDocumentoPoliza,
  DatosCrearGestionCobranza,
  DatosCrearPoliza,
  DocumentoPolizaConRuta,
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
  bienAsegurado: string | null;
  beneficiarios: string | null;
  deducible: string | null;
  polizaAnterior?: { id: string; numero: string } | null;
  renovacion?: { id: string; numero: string } | null;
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
  polizaAnterior: { select: { id: true, numero: true } },
  renovacion: { select: { id: true, numero: true } },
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
    try {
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
            bienAsegurado: datos.bienAsegurado,
            beneficiarios: datos.beneficiarios,
            deducible: datos.deducible,
            ...(datos.polizaAnteriorId ? { polizaAnteriorId: datos.polizaAnteriorId } : {}),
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
    } catch (error: unknown) {
      if (datos.polizaAnteriorId && esConflictoUnico(error)) {
        throw new ConflictoError('Esta póliza ya fue renovada', {
          campo: 'polizaId',
          motivo: 'POLIZA_YA_RENOVADA',
        });
      }
      throw error;
    }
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
      ramoId: filtros.ramoId,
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

  /**
   * HU-78: reprograma cuotas pendientes/parciales bajo `FOR UPDATE`, conservando intactas las
   * `PAGADA` y las `AplicacionPago` existentes y recalculando el estado según `hoy` en Guayaquil.
   */
  async reprogramarCuotas(polizaId: string, cuotas: CuotaDelPlan[]): Promise<Cuota[]> {
    const hoy = fechaEnGuayaquil(this.clock.ahora());
    await this.prisma.$transaction(async (tx) => {
      await this.bloquearCuotas(tx, polizaId);
      const poliza = await tx.poliza.findUnique({
        where: { id: polizaId },
        select: { estado: true, primaTotal: true, fechaInicio: true, fechaFin: true },
      });
      if (!poliza || poliza.estado !== 'VIGENTE') {
        throw polizaModificada();
      }

      const actuales = await tx.cuota.findMany({
        where: { polizaId },
        orderBy: { numero: 'asc' },
        select: {
          id: true,
          numero: true,
          valor: true,
          valorPagado: true,
          estado: true,
          _count: { select: { aplicaciones: true } },
        },
      });

      validarReprogramacionCuotas(
        {
          primaTotal: poliza.primaTotal.toFixed(2),
          fechaInicio: poliza.fechaInicio.toISOString().slice(0, 10),
          fechaFin: poliza.fechaFin.toISOString().slice(0, 10),
        },
        actuales.map((c) => ({
          numero: c.numero,
          valor: c.valor.toFixed(2),
          valorPagado: c.valorPagado.toFixed(2),
          estado: c.estado,
          tieneAplicaciones: c._count.aplicaciones > 0,
        })),
        cuotas,
      );

      const numerosNuevos = new Set(cuotas.map((c) => c.numero));
      const idsAEliminar = actuales
        .filter((c) => c.estado !== 'PAGADA' && !numerosNuevos.has(c.numero))
        .map((c) => c.id);
      if (idsAEliminar.length > 0) {
        await tx.cuota.deleteMany({ where: { id: { in: idsAEliminar } } });
      }

      const porNumero = new Map(actuales.map((c) => [c.numero, c]));
      const porCrear: {
        polizaId: string;
        numero: number;
        valor: string;
        fechaVencimiento: Date;
        estado: 'PENDIENTE' | 'PARCIAL' | 'PAGADA' | 'VENCIDA';
      }[] = [];

      for (const cuota of cuotas) {
        const existente = porNumero.get(cuota.numero);
        if (existente) {
          const valorPagado = existente.valorPagado.toFixed(2);
          await tx.cuota.update({
            where: { id: existente.id },
            data: {
              valor: cuota.valor,
              fechaVencimiento: aFecha(cuota.fechaVencimiento),
              estado: estadoDeCuota({ ...cuota, valorPagado }, hoy),
            },
          });
        } else {
          porCrear.push({
            polizaId,
            numero: cuota.numero,
            valor: cuota.valor,
            fechaVencimiento: aFecha(cuota.fechaVencimiento),
            estado: estadoDeCuota({ ...cuota, valorPagado: '0.00' }, hoy),
          });
        }
      }

      if (porCrear.length > 0) {
        await tx.cuota.createMany({ data: porCrear });
      }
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
        orderBy: this.ordenCartera(filtros.orden),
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

  async listarCuotasPorVencerEnFecha(fechaIso: string): Promise<CuotaPorRecordar[]> {
    const filas = await this.prisma.cuota.findMany({
      where: {
        estado: { in: ['PENDIENTE', 'PARCIAL'] },
        fechaVencimiento: aFecha(fechaIso),
        poliza: { estado: 'VIGENTE' },
      },
      include: {
        poliza: {
          select: {
            numero: true,
            cliente: {
              select: {
                nombres: true,
                apellidos: true,
                razonSocial: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: [{ polizaId: 'asc' }, { numero: 'asc' }],
    });

    return filas.map((fila) => {
      const valorCentavos = Math.round(Number(fila.valor) * 100);
      const pagadoCentavos = Math.round(Number(fila.valorPagado) * 100);
      const pendiente = Math.max(0, valorCentavos - pagadoCentavos) / 100;
      return {
        cuotaId: fila.id,
        numeroCuota: fila.numero,
        fechaVencimiento: fila.fechaVencimiento.toISOString().slice(0, 10),
        montoPendiente: pendiente.toFixed(2),
        numeroPoliza: fila.poliza.numero,
        clienteNombre: this.nombreCliente(fila.poliza.cliente),
        clienteEmail: fila.poliza.cliente.email,
      };
    });
  }

  async crearDocumento(datos: DatosCrearDocumentoPoliza): Promise<DocumentoPoliza> {
    const fila = await this.prisma.documentoPoliza.create({ data: datos });
    return this.mapearDocumento(fila);
  }

  async listarDocumentosActivos(polizaId: string): Promise<DocumentoPoliza[]> {
    const filas = await this.prisma.documentoPoliza.findMany({
      where: { polizaId, activo: true },
      orderBy: { creadoEn: 'desc' },
    });
    return filas.map((fila) => this.mapearDocumento(fila));
  }

  async buscarDocumentoActivo(
    polizaId: string,
    docId: string,
  ): Promise<DocumentoPolizaConRuta | null> {
    const fila = await this.prisma.documentoPoliza.findFirst({
      where: { id: docId, polizaId, activo: true },
    });
    if (!fila) return null;
    return { ...this.mapearDocumento(fila), rutaAlmacen: fila.rutaAlmacen };
  }

  async desactivarDocumento(polizaId: string, docId: string): Promise<DocumentoPoliza | null> {
    const existente = await this.prisma.documentoPoliza.findFirst({
      where: { id: docId, polizaId, activo: true },
    });
    if (!existente) return null;
    const actualizado = await this.prisma.documentoPoliza.update({
      where: { id: docId },
      data: { activo: false },
    });
    return this.mapearDocumento(actualizado);
  }

  async existeCuota(cuotaId: string): Promise<boolean> {
    const fila = await this.prisma.cuota.findUnique({
      where: { id: cuotaId },
      select: { id: true },
    });
    return fila !== null;
  }

  async listarGestionesCobranza(cuotaId: string): Promise<GestionCobranza[]> {
    const filas = await this.prisma.gestionCobranza.findMany({
      where: { cuotaId },
      include: { creadoPor: { select: { nombre: true } } },
      orderBy: { creadoEn: 'desc' },
    });
    return filas.map((fila) => this.mapearGestionCobranza(fila));
  }

  async crearGestionCobranza(datos: DatosCrearGestionCobranza): Promise<GestionCobranza> {
    const fila = await this.prisma.gestionCobranza.create({
      data: {
        cuotaId: datos.cuotaId,
        creadoPorId: datos.creadoPorId,
        contactado: datos.contactado,
        nota: datos.nota,
        promesaPagoFecha: datos.promesaPagoFecha ? aFecha(datos.promesaPagoFecha) : null,
      },
      include: { creadoPor: { select: { nombre: true } } },
    });
    return this.mapearGestionCobranza(fila);
  }

  private ordenCartera(orden?: OrdenCartera): Prisma.CuotaOrderByWithRelationInput[] {
    switch (orden) {
      case 'vencimientoDesc':
        return [{ fechaVencimiento: 'desc' }, { numero: 'asc' }, { id: 'asc' }];
      case 'montoDesc':
        return [{ valor: 'desc' }, { fechaVencimiento: 'asc' }, { id: 'asc' }];
      case 'atrasoDesc':
      case 'vencimientoAsc':
      default:
        return [{ fechaVencimiento: 'asc' }, { numero: 'asc' }, { id: 'asc' }];
    }
  }

  private mapearGestionCobranza(fila: {
    id: string;
    cuotaId: string;
    contactado: boolean;
    nota: string;
    promesaPagoFecha: Date | null;
    creadoPorId: string;
    creadoEn: Date;
    creadoPor: { nombre: string };
  }): GestionCobranza {
    return {
      id: fila.id,
      cuotaId: fila.cuotaId,
      contactado: fila.contactado,
      nota: fila.nota,
      promesaPagoFecha: fila.promesaPagoFecha
        ? fila.promesaPagoFecha.toISOString().slice(0, 10)
        : null,
      registradoPorId: fila.creadoPorId,
      registradoPorNombre: fila.creadoPor.nombre,
      creadoEn: fila.creadoEn.toISOString(),
    };
  }

  private mapearDocumento(fila: {
    id: string;
    polizaId: string;
    nombreOriginal: string;
    tipoMime: string;
    tamanoBytes: number;
    activo: boolean;
    creadoEn: Date;
  }): DocumentoPoliza {
    return {
      id: fila.id,
      polizaId: fila.polizaId,
      nombreOriginal: fila.nombreOriginal,
      tipoMime: fila.tipoMime as TipoMimeDocumentoPoliza,
      tamanoBytes: fila.tamanoBytes,
      activo: fila.activo,
      creadoEn: fila.creadoEn.toISOString(),
    };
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

  async buscarAseguradoraParaPoliza(id: string): Promise<{ activo: boolean } | null> {
    return this.prisma.aseguradora.findUnique({ where: { id }, select: { activo: true } });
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

  async listarRamosCatalogo(incluirInactivos: boolean): Promise<RamoDetalle[]> {
    const filas = await this.prisma.ramo.findMany({
      where: incluirInactivos ? {} : { activo: true },
      include: { _count: { select: { polizas: true } } },
      orderBy: { nombre: 'asc' },
    });
    return filas.map((fila) => this.mapearRamoDetalle(fila));
  }

  async buscarRamoPorId(id: string): Promise<RamoDetalle | null> {
    const fila = await this.prisma.ramo.findUnique({
      where: { id },
      include: { _count: { select: { polizas: true } } },
    });
    return fila ? this.mapearRamoDetalle(fila) : null;
  }

  async buscarRamoPorCodigoONombre(
    codigo?: string,
    nombre?: string,
    exceptoId?: string,
  ): Promise<RamoDetalle | null> {
    const condiciones: Prisma.RamoWhereInput[] = [];
    if (codigo) condiciones.push({ codigo });
    if (nombre) condiciones.push({ nombre });
    if (condiciones.length === 0) return null;
    const fila = await this.prisma.ramo.findFirst({
      where: {
        OR: condiciones,
        ...(exceptoId ? { id: { not: exceptoId } } : {}),
      },
      include: { _count: { select: { polizas: true } } },
    });
    return fila ? this.mapearRamoDetalle(fila) : null;
  }

  async crearRamo(datos: CrearRamoInput): Promise<RamoDetalle> {
    try {
      const fila = await this.prisma.ramo.create({
        data: datos,
        include: { _count: { select: { polizas: true } } },
      });
      return this.mapearRamoDetalle(fila);
    } catch (error: unknown) {
      if (esConflictoUnico(error)) {
        throw new ConflictoError('Ya existe un ramo con ese código o nombre', {
          motivo: 'RAMO_DUPLICADO',
        });
      }
      throw error;
    }
  }

  async actualizarRamo(id: string, datos: ActualizarRamoInput): Promise<RamoDetalle> {
    try {
      const fila = await this.prisma.ramo.update({
        where: { id },
        data: datos,
        include: { _count: { select: { polizas: true } } },
      });
      return this.mapearRamoDetalle(fila);
    } catch (error: unknown) {
      if (esConflictoUnico(error)) {
        throw new ConflictoError('Ya existe un ramo con ese nombre', {
          campo: 'nombre',
          motivo: 'NOMBRE_DUPLICADO',
        });
      }
      throw error;
    }
  }

  private mapearRamoDetalle(fila: {
    id: string;
    codigo: string;
    nombre: string;
    activo: boolean;
    createdAt: Date;
    updatedAt: Date;
    _count: { polizas: number };
  }): RamoDetalle {
    return {
      id: fila.id,
      codigo: fila.codigo,
      nombre: fila.nombre,
      activo: fila.activo,
      enUso: fila._count.polizas > 0,
      createdAt: fila.createdAt.toISOString(),
      updatedAt: fila.updatedAt.toISOString(),
    };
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
      bienAsegurado: fila.bienAsegurado,
      beneficiarios: fila.beneficiarios,
      deducible: fila.deducible,
      tienePagosValidados: fila._count.pagos > 0,
      enMora: fila.estado !== 'CANCELADA' && fila._count.cuotas > 0,
      diasParaVencer:
        fila.estado === 'VIGENTE' ? diasEntre(hoy, fila.fechaFin.toISOString().slice(0, 10)) : null,
      polizaAnterior: fila.polizaAnterior ?? null,
      renovacion: fila.renovacion ?? null,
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
