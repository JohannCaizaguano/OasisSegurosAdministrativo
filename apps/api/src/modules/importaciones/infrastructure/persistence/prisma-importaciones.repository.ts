import { Inject, Injectable } from '@nestjs/common';
import {
  aCentavos,
  aMonto,
  errorImportacionSchema,
  fechaEnGuayaquil,
  proponerPlanCuotas,
  type ErrorImportacion,
  type ImportacionResumen,
  type ResumenImportacion,
} from '@oasis/shared';
import { z } from 'zod';

import { Prisma } from '../../../../generated/prisma/client';
import { esConflictoUnico } from '../../../../infrastructure/prisma/errores-prisma';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { TOKENS_TRANSVERSALES } from '../../../../shared-kernel/tokens';
import { textoDeBusqueda } from '../../../clientes/domain/busqueda-cliente';
import { formatearNumeroPoliza } from '../../../polizas/domain/numero-poliza';
import type {
  DatosImportacionConfirmada,
  DatosImportacionPagos,
  EntradaReferencias,
  EntradaReferenciasPagos,
  FiltrosImportaciones,
  ImportacionesRepositoryPort,
  ImportacionConErrores,
  ImportacionParaValidacion,
  ResultadoInsercion,
} from '../../application/ports/importaciones.repository.port';
import { errorDeFila, yaExisteCliente } from '../../domain/errores';
import type {
  ClienteAImportar,
  PagoAseguradoraAImportar,
  PolizaAImportar,
  PolizaReferenciaPago,
  ReferenciasImportacion,
  ReferenciasPagosAseguradora,
} from '../../domain/importacion';
import { normalizarTexto } from '../../domain/texto';

/** D10: cada lote de 500 filas va en su propia transacción. */
const TAMANO_LOTE = 500;

/** Un lote grande tarda más que los 5 s por defecto de una transacción interactiva de Prisma. */
const TIEMPO_MAXIMO_TRANSACCION_MS = 30_000;

const MENSAJE_FALLO = 'No se pudo importar la fila; revísela e inténtelo de nuevo';

const aFecha = (fecha: string) => new Date(`${fecha}T00:00:00.000Z`);

@Injectable()
export class PrismaImportacionesRepository implements ImportacionesRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(TOKENS_TRANSVERSALES.CLOCK) private readonly clock: ClockPort,
  ) {}

  async buscarReferencias(entrada: EntradaReferencias): Promise<ReferenciasImportacion> {
    const identificaciones = [...new Set(entrada.identificaciones)];

    const [clientes, aseguradoras, ramos] = await Promise.all([
      this.prisma.cliente.findMany({
        where: { identificacion: { in: identificaciones } },
        select: { id: true, identificacion: true, activo: true },
      }),
      this.prisma.aseguradora.findMany({
        where: { activo: true },
        select: { id: true, ruc: true },
      }),
      this.prisma.ramo.findMany({
        where: { activo: true },
        select: { id: true, codigo: true, nombre: true },
      }),
    ]);

    const ramosPorCodigoONombre = new Map<string, string>();
    for (const ramo of ramos) {
      ramosPorCodigoONombre.set(normalizarTexto(ramo.codigo), ramo.id);
      ramosPorCodigoONombre.set(normalizarTexto(ramo.nombre), ramo.id);
    }

    return {
      clientesPorIdentificacion: new Map(
        clientes.map((cliente) => [
          cliente.identificacion,
          { id: cliente.id, activo: cliente.activo },
        ]),
      ),
      aseguradorasPorRuc: new Map(
        aseguradoras.map((aseguradora) => [aseguradora.ruc, aseguradora.id]),
      ),
      ramosPorCodigoONombre,
    };
  }

  async buscarReferenciasPagosAseguradora(
    entrada: EntradaReferenciasPagos,
  ): Promise<ReferenciasPagosAseguradora> {
    const identificaciones = [...new Set(entrada.identificaciones)];
    const referenciasUnicas = [...new Set(entrada.referencias.filter((r) => r.length > 0))];

    const [aseguradora, clientes, ramos, metodoDebito] = await Promise.all([
      this.prisma.aseguradora.findUnique({
        where: { id: entrada.aseguradoraId },
        select: { id: true, activo: true },
      }),
      this.prisma.cliente.findMany({
        where: { identificacion: { in: identificaciones } },
        select: { id: true, identificacion: true, activo: true },
      }),
      this.prisma.ramo.findMany({
        where: { activo: true },
        select: { id: true, codigo: true, nombre: true },
      }),
      this.prisma.metodoPago.findFirst({
        where: {
          activo: true,
          OR: [{ codigo: 'DEBITO_BANCARIO' }, { nombre: 'Débito bancario' }],
        },
        select: { id: true },
      }),
    ]);

    const ramosPorCodigoONombre = new Map<string, string>();
    for (const ramo of ramos) {
      ramosPorCodigoONombre.set(normalizarTexto(ramo.codigo), ramo.id);
      ramosPorCodigoONombre.set(normalizarTexto(ramo.nombre), ramo.id);
    }

    const clientesPorIdentificacion = new Map(
      clientes.map((cliente) => [
        cliente.identificacion,
        { id: cliente.id, activo: cliente.activo },
      ]),
    );

    if (!aseguradora) {
      return {
        aseguradoraExiste: false,
        aseguradoraActiva: false,
        clientesPorIdentificacion,
        ramosPorCodigoONombre,
        polizasDeAseguradora: [],
        polizasOtrasAseguradorasPorClienteRamo: new Set(),
        referenciasExistentesPorPoliza: new Map(),
        metodoDebitoBancarioId: metodoDebito?.id ?? null,
      };
    }

    const clienteIds = clientes.map((cliente) => cliente.id);
    if (clienteIds.length === 0) {
      return {
        aseguradoraExiste: true,
        aseguradoraActiva: aseguradora.activo,
        clientesPorIdentificacion,
        ramosPorCodigoONombre,
        polizasDeAseguradora: [],
        polizasOtrasAseguradorasPorClienteRamo: new Set(),
        referenciasExistentesPorPoliza: new Map(),
        metodoDebitoBancarioId: metodoDebito?.id ?? null,
      };
    }

    const polizas = await this.prisma.poliza.findMany({
      where: { clienteId: { in: clienteIds } },
      select: {
        id: true,
        numero: true,
        clienteId: true,
        aseguradoraId: true,
        ramoId: true,
        estado: true,
        fechaInicio: true,
        fechaFin: true,
        primaTotal: true,
      },
    });

    const deAseguradora = polizas.filter(
      (poliza) => poliza.aseguradoraId === entrada.aseguradoraId,
    );
    const polizasOtrasAseguradorasPorClienteRamo = new Set<string>();
    for (const poliza of polizas) {
      if (poliza.aseguradoraId !== entrada.aseguradoraId) {
        polizasOtrasAseguradorasPorClienteRamo.add(`${poliza.clienteId}:${poliza.ramoId}`);
      }
    }

    const polizaIds = deAseguradora.map((poliza) => poliza.id);
    const [pagosValidadosPorPoliza, referenciasEnBd] =
      polizaIds.length > 0
        ? await Promise.all([
            this.prisma.pago.groupBy({
              by: ['polizaId'],
              where: { polizaId: { in: polizaIds }, estado: 'VALIDADO' },
              _sum: { monto: true },
            }),
            referenciasUnicas.length > 0
              ? this.prisma.pago.findMany({
                  where: {
                    polizaId: { in: polizaIds },
                    referencia: { in: referenciasUnicas },
                  },
                  select: { polizaId: true, referencia: true },
                })
              : Promise.resolve([]),
          ])
        : [[], []];

    const validadoPorPoliza = new Map<string, number>();
    for (const grupo of pagosValidadosPorPoliza) {
      validadoPorPoliza.set(
        grupo.polizaId,
        grupo._sum.monto ? aCentavos(grupo._sum.monto.toFixed(2)) : 0,
      );
    }

    const referenciasExistentesPorPoliza = new Map<string, Set<string>>();
    for (const registro of referenciasEnBd) {
      if (!registro.referencia) continue;
      const conjunto = referenciasExistentesPorPoliza.get(registro.polizaId) ?? new Set<string>();
      conjunto.add(registro.referencia);
      referenciasExistentesPorPoliza.set(registro.polizaId, conjunto);
    }

    const polizasDeAseguradora: PolizaReferenciaPago[] = deAseguradora.map((poliza) => {
      const primaTotal = poliza.primaTotal.toFixed(2);
      const validado = validadoPorPoliza.get(poliza.id) ?? 0;
      const saldoCentavos = Math.max(0, aCentavos(primaTotal) - validado);
      return {
        id: poliza.id,
        numero: poliza.numero,
        clienteId: poliza.clienteId,
        aseguradoraId: poliza.aseguradoraId,
        ramoId: poliza.ramoId,
        estado: poliza.estado,
        fechaInicio: poliza.fechaInicio.toISOString().slice(0, 10),
        fechaFin: poliza.fechaFin.toISOString().slice(0, 10),
        primaTotal,
        saldo: aMonto(saldoCentavos),
      };
    });

    return {
      aseguradoraExiste: true,
      aseguradoraActiva: aseguradora.activo,
      clientesPorIdentificacion,
      ramosPorCodigoONombre,
      polizasDeAseguradora,
      polizasOtrasAseguradorasPorClienteRamo,
      referenciasExistentesPorPoliza,
      metodoDebitoBancarioId: metodoDebito?.id ?? null,
    };
  }

  async insertarClientes(filas: readonly ClienteAImportar[]): Promise<ResultadoInsercion> {
    let insertadas = 0;
    const errores: ResultadoInsercion['errores'] = [];

    for (const lote of enLotes(filas, TAMANO_LOTE)) {
      try {
        const resultado = await this.prisma.$transaction(
          async (tx) => {
            const existentes = new Set(
              (
                await tx.cliente.findMany({
                  where: {
                    identificacion: { in: lote.map((fila) => fila.identificacion) },
                  },
                  select: { identificacion: true },
                })
              ).map((cliente) => cliente.identificacion),
            );
            const insertables = lote.filter((fila) => !existentes.has(fila.identificacion));
            if (insertables.length > 0) {
              await tx.cliente.createMany({ data: insertables.map(aDatosCliente) });
            }
            return {
              insertadas: insertables.length,
              duplicadas: lote.filter((fila) => existentes.has(fila.identificacion)),
            };
          },
          { timeout: TIEMPO_MAXIMO_TRANSACCION_MS },
        );
        insertadas += resultado.insertadas;
        errores.push(...resultado.duplicadas.map((fila) => yaExisteCliente(fila.fila)));
      } catch {
        // La transacción del lote se deshizo: se reintenta fila por fila para atribuir el fallo.
        const resultado = await this.insertarClientesUnoAUno(lote);
        insertadas += resultado.insertadas;
        errores.push(...resultado.errores);
      }
    }

    return { insertadas, errores };
  }

  async insertarPolizas(filas: readonly PolizaAImportar[]): Promise<ResultadoInsercion> {
    let insertadas = 0;
    const errores: ResultadoInsercion['errores'] = [];

    for (const lote of enLotes(filas, TAMANO_LOTE)) {
      if (lote.length === 0) continue;
      try {
        const anio = Number(fechaEnGuayaquil(this.clock.ahora()).slice(0, 4));
        const cantidad = await this.prisma.$transaction(
          async (tx) => {
            // HU-65: reserva un rango contiguo de correlativos en la misma transacción del lote.
            const [{ ultimoNumero }] = await tx.$queryRaw<Array<{ ultimoNumero: number }>>`
              INSERT INTO "secuencia_poliza" ("anio", "ultimo_numero")
              VALUES (${anio}, ${lote.length})
              ON CONFLICT ("anio")
              DO UPDATE SET "ultimo_numero" = "secuencia_poliza"."ultimo_numero" + ${lote.length}
              RETURNING "ultimo_numero" AS "ultimoNumero"`;
            const inicio = ultimoNumero - lote.length + 1;
            const numeradas = lote.map((fila, indice) => ({
              fila,
              numero: formatearNumeroPoliza(anio, inicio + indice),
            }));
            const creadas = await tx.poliza.createManyAndReturn({
              data: numeradas.map(({ fila, numero }) => aDatosPoliza(fila, numero)),
              select: { id: true, numero: true },
            });
            const ids = new Map(creadas.map((poliza) => [poliza.numero, poliza.id]));
            const cuotas = numeradas.flatMap(({ fila, numero }) =>
              planDeCuotas(ids.get(numero) ?? '', fila),
            );
            await tx.cuota.createMany({ data: cuotas });
            return lote.length;
          },
          { timeout: TIEMPO_MAXIMO_TRANSACCION_MS },
        );
        insertadas += cantidad;
      } catch {
        const resultado = await this.insertarPolizasUnaAUna(lote);
        insertadas += resultado.insertadas;
        errores.push(...resultado.errores);
      }
    }

    return { insertadas, errores };
  }

  async crearImportacion(datos: DatosImportacionConfirmada): Promise<ResumenImportacion> {
    const fila = await this.prisma.importacion.create({
      data: {
        tipo: datos.tipo,
        archivoNombre: datos.archivoNombre,
        totalFilas: datos.totalFilas,
        importadas: datos.importadas,
        conError: datos.conError,
        usuarioId: datos.usuarioId,
        aseguradoraId: datos.aseguradoraId ?? null,
        resumen: datos.resumen as Prisma.InputJsonValue,
      },
    });
    return {
      id: fila.id,
      tipo: fila.tipo,
      archivoNombre: fila.archivoNombre,
      totalFilas: fila.totalFilas,
      importadas: fila.importadas,
      conError: fila.conError,
      creadoEn: fila.creadoEn.toISOString(),
      resumen: fila.resumen,
    };
  }

  async crearImportacionConPagos(datos: DatosImportacionPagos): Promise<ResumenImportacion> {
    const importacion = await this.prisma.importacion.create({
      data: {
        tipo: 'PAGOS_ASEGURADORA',
        archivoNombre: datos.archivoNombre,
        totalFilas: datos.totalFilas,
        importadas: 0,
        conError: datos.totalFilas,
        usuarioId: datos.usuarioId,
        aseguradoraId: datos.aseguradoraId,
        resumen: { errores: datos.erroresPrevios, pagoIds: [] },
      },
    });

    const pagoIds: string[] = [];
    const erroresInsercion: ErrorImportacion[] = [];

    for (const lote of enLotes(datos.pagos, TAMANO_LOTE)) {
      if (lote.length === 0) continue;
      try {
        const creados = await this.prisma.pago.createManyAndReturn({
          data: lote.map((pago) =>
            aDatosPago(pago, datos.metodoPagoId, datos.usuarioId, importacion.id),
          ),
          select: { id: true },
        });
        pagoIds.push(...creados.map((creado) => creado.id));
      } catch {
        const resultado = await this.insertarPagosUnoAUno(
          lote,
          datos.metodoPagoId,
          datos.usuarioId,
          importacion.id,
        );
        pagoIds.push(...resultado.pagoIds);
        erroresInsercion.push(...resultado.errores);
      }
    }

    const errores = [...datos.erroresPrevios, ...erroresInsercion];
    const importadas = pagoIds.length;
    const conError = datos.totalFilas - importadas;

    const actualizada = await this.prisma.importacion.update({
      where: { id: importacion.id },
      data: {
        importadas,
        conError,
        resumen: { errores, pagoIds },
      },
    });

    return {
      id: actualizada.id,
      tipo: actualizada.tipo,
      archivoNombre: actualizada.archivoNombre,
      totalFilas: actualizada.totalFilas,
      importadas: actualizada.importadas,
      conError: actualizada.conError,
      creadoEn: actualizada.creadoEn.toISOString(),
      resumen: actualizada.resumen,
    };
  }

  async buscarParaValidacion(id: string): Promise<ImportacionParaValidacion | null> {
    const fila = await this.prisma.importacion.findUnique({
      where: { id },
      select: {
        id: true,
        tipo: true,
        pagos: {
          where: { estado: 'REGISTRADO' },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true },
        },
      },
    });
    if (!fila) return null;
    return {
      id: fila.id,
      tipo: fila.tipo,
      pagoIdsRegistrados: fila.pagos.map((pago) => pago.id),
    };
  }

  async listar(
    filtros: FiltrosImportaciones,
  ): Promise<{ items: ImportacionResumen[]; total: number }> {
    const where: Prisma.ImportacionWhereInput = filtros.tipo ? { tipo: filtros.tipo } : {};
    const [filas, total] = await this.prisma.$transaction([
      this.prisma.importacion.findMany({
        where,
        include: { usuario: { select: { nombre: true } } },
        orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
        skip: (filtros.pagina - 1) * filtros.porPagina,
        take: filtros.porPagina,
      }),
      this.prisma.importacion.count({ where }),
    ]);
    return {
      items: filas.map((fila) => ({
        id: fila.id,
        tipo: fila.tipo,
        nombreArchivo: fila.archivoNombre,
        totalFilas: fila.totalFilas,
        exitosas: fila.importadas,
        fallidas: fila.conError,
        creadoEn: fila.creadoEn.toISOString(),
        usuarioNombre: fila.usuario.nombre,
      })),
      total,
    };
  }

  async buscarErrores(id: string): Promise<ImportacionConErrores | null> {
    const fila = await this.prisma.importacion.findUnique({
      where: { id },
      select: { archivoNombre: true, resumen: true },
    });
    if (!fila) return null;

    // El resumen lo escribió la confirmación; si falta o no tiene la forma esperada, no hay filas.
    const resumen = fila.resumen as { errores?: unknown } | null;
    const errores = z.array(errorImportacionSchema).safeParse(resumen?.errores ?? []);
    return {
      nombreArchivo: fila.archivoNombre,
      errores: errores.success ? errores.data : [],
    };
  }

  private async insertarClientesUnoAUno(
    filas: readonly ClienteAImportar[],
  ): Promise<ResultadoInsercion> {
    let insertadas = 0;
    const errores: ResultadoInsercion['errores'] = [];
    for (const fila of filas) {
      try {
        await this.prisma.cliente.create({ data: aDatosCliente(fila) });
        insertadas += 1;
      } catch (error: unknown) {
        errores.push(
          esConflictoUnico(error)
            ? yaExisteCliente(fila.fila)
            : errorDeFila(fila.fila, '', MENSAJE_FALLO),
        );
      }
    }
    return { insertadas, errores };
  }

  private async insertarPolizasUnaAUna(
    filas: readonly PolizaAImportar[],
  ): Promise<ResultadoInsercion> {
    let insertadas = 0;
    const errores: ResultadoInsercion['errores'] = [];
    for (const fila of filas) {
      try {
        const anio = Number(fechaEnGuayaquil(this.clock.ahora()).slice(0, 4));
        await this.prisma.$transaction(
          async (tx) => {
            const [{ ultimoNumero }] = await tx.$queryRaw<Array<{ ultimoNumero: number }>>`
              INSERT INTO "secuencia_poliza" ("anio", "ultimo_numero")
              VALUES (${anio}, 1)
              ON CONFLICT ("anio")
              DO UPDATE SET "ultimo_numero" = "secuencia_poliza"."ultimo_numero" + 1
              RETURNING "ultimo_numero" AS "ultimoNumero"`;
            const numero = formatearNumeroPoliza(anio, ultimoNumero);
            // ADR-020: la póliza y su plan se escriben juntos también en el reintento individual.
            await tx.poliza.create({
              data: { ...aDatosPoliza(fila, numero), cuotas: { create: aCuotasDelPlan(fila) } },
            });
          },
          { timeout: TIEMPO_MAXIMO_TRANSACCION_MS },
        );
        insertadas += 1;
      } catch {
        errores.push(errorDeFila(fila.fila, '', MENSAJE_FALLO));
      }
    }
    return { insertadas, errores };
  }

  private async insertarPagosUnoAUno(
    filas: readonly PagoAseguradoraAImportar[],
    metodoPagoId: string,
    usuarioId: string,
    importacionId: string,
  ): Promise<{ pagoIds: string[]; errores: ErrorImportacion[] }> {
    const pagoIds: string[] = [];
    const errores: ErrorImportacion[] = [];
    for (const fila of filas) {
      try {
        const creado = await this.prisma.pago.create({
          data: aDatosPago(fila, metodoPagoId, usuarioId, importacionId),
          select: { id: true },
        });
        pagoIds.push(creado.id);
      } catch (error: unknown) {
        errores.push(
          esConflictoUnico(error)
            ? errorDeFila(
                fila.fila,
                'referencia',
                'Ya existe un pago registrado con esta referencia en la póliza (RN-22)',
              )
            : errorDeFila(fila.fila, '', MENSAJE_FALLO),
        );
      }
    }
    return { pagoIds, errores };
  }
}

function enLotes<T>(filas: readonly T[], tamano: number): T[][] {
  const lotes: T[][] = [];
  for (let indice = 0; indice < filas.length; indice += tamano) {
    lotes.push(filas.slice(indice, indice + tamano));
  }
  return lotes;
}

function aDatosCliente(fila: ClienteAImportar): Prisma.ClienteCreateManyInput {
  return {
    // Discriminante de la especialización (ADR-032), igual que el alta manual.
    tipoPersona: fila.razonSocial ? 'JURIDICA' : 'NATURAL',
    tipoIdentificacion: fila.tipoIdentificacion,
    identificacion: fila.identificacion,
    nombres: fila.nombres,
    apellidos: fila.apellidos,
    razonSocial: fila.razonSocial,
    email: fila.email,
    telefono: fila.telefono,
    direccion: fila.direccion ?? null,
    busqueda: textoDeBusqueda({
      nombres: fila.nombres ?? null,
      apellidos: fila.apellidos ?? null,
      razonSocial: fila.razonSocial ?? null,
      identificacion: fila.identificacion,
      email: fila.email,
    }),
  };
}

function aDatosPoliza(fila: PolizaAImportar, numero: string): Prisma.PolizaCreateManyInput {
  return {
    numero,
    clienteId: fila.clienteId,
    aseguradoraId: fila.aseguradoraId,
    ramoId: fila.ramoId,
    primaTotal: fila.primaTotal,
    fechaInicio: aFecha(fila.fechaInicio),
    fechaFin: aFecha(fila.fechaFin),
    cobertura: fila.cobertura,
    condiciones: fila.condiciones,
  };
}

/** ADR-020: la póliza nace con su plan completo en la misma transacción del lote. */
function planDeCuotas(polizaId: string, fila: PolizaAImportar): Prisma.CuotaCreateManyInput[] {
  return aCuotasDelPlan(fila).map((cuota) => ({ ...cuota, polizaId }));
}

function aCuotasDelPlan(fila: PolizaAImportar): Prisma.CuotaCreateWithoutPolizaInput[] {
  return proponerPlanCuotas(fila.primaTotal, fila.numeroCuotas, fila.fechaInicio).map((cuota) => ({
    numero: cuota.numero,
    valor: cuota.valor,
    fechaVencimiento: aFecha(cuota.fechaVencimiento),
  }));
}

function aDatosPago(
  fila: PagoAseguradoraAImportar,
  metodoPagoId: string,
  usuarioId: string,
  importacionId: string,
): Prisma.PagoCreateManyInput {
  return {
    polizaId: fila.polizaId,
    monto: fila.monto,
    fechaPago: aFecha(fila.fechaPago),
    metodoPagoId,
    referencia: fila.referencia,
    estado: 'REGISTRADO',
    registradoPorId: usuarioId,
    importacionId,
  };
}
