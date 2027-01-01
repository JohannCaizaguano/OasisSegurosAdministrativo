import type {
  CambiarEstadoPolizaInput,
  ListarPolizasQuery,
  MiPolizaDetalle,
  MisPoliza,
  OrdenPoliza,
  Poliza as PolizaRespuesta,
  RenovarPolizaInput,
} from '@oasis/shared';
import {
  actualizarPolizaSchema,
  cambiarEstadoPolizaSchema,
  crearPolizaSchema,
  idUuidParamSchema,
  listarPolizasQuerySchema,
  renovarPolizaSchema,
} from '@oasis/shared';
import { Controller, Get, Header, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { generarCsvSeguro } from '../../../../common/csv/generar-csv';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import {
  ActualizarPolizaUseCase,
  CambiarEstadoPolizaUseCase,
  CrearPolizaUseCase,
  ListarPolizasDeClienteUseCase,
  ListarPolizasUseCase,
  ObtenerPolizaDeClienteUseCase,
  ObtenerPolizaUseCase,
  RenovarPolizaUseCase,
} from '../../application/use-cases/polizas.use-cases';
import type { Poliza } from '../../domain/poliza';

function aRespuesta(poliza: Poliza): PolizaRespuesta {
  return {
    id: poliza.id,
    numero: poliza.numero,
    clienteId: poliza.clienteId,
    aseguradoraId: poliza.aseguradoraId,
    ramoId: poliza.ramoId,
    ramo: poliza.ramo,
    ramoCodigo: poliza.ramoCodigo,
    primaTotal: poliza.primaTotal,
    saldo: poliza.saldo,
    fechaInicio: poliza.fechaInicio,
    fechaFin: poliza.fechaFin,
    estado: poliza.estado,
    cobertura: poliza.cobertura,
    condiciones: poliza.condiciones,
    bienAsegurado: poliza.bienAsegurado,
    beneficiarios: poliza.beneficiarios,
    deducible: poliza.deducible,
    clienteNombre: poliza.clienteNombre,
    aseguradoraNombre: poliza.aseguradoraNombre,
    tienePagosValidados: poliza.tienePagosValidados,
    enMora: poliza.enMora,
    diasParaVencer: poliza.diasParaVencer,
    polizaAnterior: poliza.polizaAnterior,
    renovacion: poliza.renovacion,
    createdAt: poliza.createdAt,
    updatedAt: poliza.updatedAt,
  };
}

@ApiTags('polizas')
@Controller('polizas')
@Roles('ADMIN', 'OPERADOR')
export class PolizasController {
  constructor(
    private readonly crearPoliza: CrearPolizaUseCase,
    private readonly listarPolizas: ListarPolizasUseCase,
    private readonly obtenerPoliza: ObtenerPolizaUseCase,
    private readonly actualizarPoliza: ActualizarPolizaUseCase,
    private readonly cambiarEstadoPoliza: CambiarEstadoPolizaUseCase,
    private readonly renovarPoliza: RenovarPolizaUseCase,
  ) {}

  @Post()
  @Auditar('CREAR', 'Poliza')
  @ApiOperation({ summary: 'Crea una póliza' })
  async crear(@ZodBody(crearPolizaSchema) datos: Parameters<CrearPolizaUseCase['ejecutar']>[0]) {
    return aRespuesta(await this.crearPoliza.ejecutar(datos));
  }

  @Get()
  @ApiOperation({ summary: 'Lista pólizas con filtros, orden y paginación' })
  async listar(@ZodQuery(listarPolizasQuerySchema) query: ListarPolizasQuery) {
    const pagina = await this.listarPolizas.ejecutar({
      pagina: query.page,
      porPagina: query.pageSize,
      clienteId: query.clienteId,
      aseguradoraId: query.aseguradoraId,
      ramoId: query.ramoId,
      estado: query.estado,
      q: query.q,
      orden: query.orden,
      venceEnDias:
        query.venceEnDias === 30 || query.venceEnDias === 60 ? query.venceEnDias : undefined,
      venceDesde: query.venceDesde,
      venceHasta: query.venceHasta,
    });
    return {
      data: pagina.items.map((poliza) => aRespuesta(poliza)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / query.pageSize),
      },
    };
  }

  @Get('exportar')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="polizas.csv"')
  @ApiOperation({ summary: 'Exporta pólizas filtradas a CSV seguro' })
  async exportar(@ZodQuery(listarPolizasQuerySchema) query: ListarPolizasQuery): Promise<string> {
    const pagina = await this.listarPolizas.ejecutar({
      pagina: 1,
      porPagina: 10_000,
      clienteId: query.clienteId,
      aseguradoraId: query.aseguradoraId,
      ramoId: query.ramoId,
      estado: query.estado,
      q: query.q,
      orden: query.orden,
      venceEnDias:
        query.venceEnDias === 30 || query.venceEnDias === 60 ? query.venceEnDias : undefined,
      venceDesde: query.venceDesde,
      venceHasta: query.venceHasta,
    });
    return generarCsvSeguro(
      [
        'Número',
        'Cliente',
        'Aseguradora',
        'Ramo',
        'Prima total',
        'Saldo',
        'Inicio',
        'Fin',
        'Estado',
      ],
      pagina.items.map((poliza) => [
        poliza.numero,
        poliza.clienteNombre ?? poliza.clienteId,
        poliza.aseguradoraNombre ?? poliza.aseguradoraId,
        poliza.ramo,
        poliza.primaTotal,
        poliza.saldo,
        poliza.fechaInicio,
        poliza.fechaFin,
        poliza.estado,
      ]),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene una póliza por id' })
  async obtener(@ZodParam(idUuidParamSchema) params: { id: string }) {
    return aRespuesta(await this.obtenerPoliza.ejecutar(params.id));
  }

  @Patch(':id')
  @Auditar('MODIFICAR', 'Poliza')
  @ApiOperation({ summary: 'Actualiza una póliza vigente' })
  async actualizar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(actualizarPolizaSchema) datos: Parameters<ActualizarPolizaUseCase['ejecutar']>[1],
  ) {
    return aRespuesta(await this.actualizarPoliza.ejecutar(params.id, datos));
  }

  @Post(':id/estado')
  @Auditar('CAMBIAR_ESTADO', 'Poliza')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cambia el estado de una póliza vigente a VENCIDA o CANCELADA (D12)' })
  async cambiarEstado(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(cambiarEstadoPolizaSchema) datos: CambiarEstadoPolizaInput,
  ) {
    return aRespuesta(await this.cambiarEstadoPoliza.ejecutar(params.id, datos.estado));
  }

  @Post(':id/renovar')
  @Auditar('RENOVAR', 'Poliza')
  @ApiOperation({
    summary: 'Renueva una póliza vigente o vencida creando una nueva vinculada (HU-68)',
  })
  async renovar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(renovarPolizaSchema) datos: RenovarPolizaInput,
  ) {
    return aRespuesta(await this.renovarPoliza.ejecutar(params.id, datos));
  }
}

/** D25: la póliza del portal suma su próxima cuota y la más antigua vencida. */
function aMisPoliza(poliza: Poliza): MisPoliza {
  return {
    ...aRespuesta(poliza),
    proximaCuota: poliza.proximaCuota,
    cuotaVencida: poliza.cuotaVencida,
  };
}

@ApiTags('polizas')
@Controller('mis-polizas')
@Roles('CLIENTE')
export class MisPolizasController {
  constructor(
    private readonly listarPolizasDeCliente: ListarPolizasDeClienteUseCase,
    private readonly obtenerPolizaDeCliente: ObtenerPolizaDeClienteUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista las pólizas del cliente autenticado' })
  async listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @ZodQuery(listarPolizasQuerySchema)
    query: { page: number; pageSize: number; q?: string; orden: OrdenPoliza },
  ) {
    const pagina = await this.listarPolizasDeCliente.ejecutar(usuario.clienteId, {
      pagina: query.page,
      porPagina: query.pageSize,
      q: query.q,
      orden: query.orden,
    });
    return {
      data: pagina.items.map((poliza) => aMisPoliza(poliza)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / query.pageSize),
      },
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de una póliza del cliente autenticado (ajena → 404)' })
  async obtener(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<MiPolizaDetalle> {
    const { poliza, cuotas } = await this.obtenerPolizaDeCliente.ejecutar(
      params.id,
      usuario.clienteId,
    );
    return { ...aMisPoliza(poliza), cuotas };
  }
}
