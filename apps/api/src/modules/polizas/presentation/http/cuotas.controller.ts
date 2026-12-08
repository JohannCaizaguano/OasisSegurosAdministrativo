import type {
  CrearGestionCobranzaInput,
  Cuota,
  DefinirPlanCuotasInput,
  FilaCartera,
  GestionCobranza,
  ListarCarteraQuery,
  ReprogramarCuotasInput,
} from '@oasis/shared';
import {
  crearGestionCobranzaSchema,
  definirPlanCuotasSchema,
  idUuidParamSchema,
  listarCarteraQuerySchema,
  reprogramarCuotasSchema,
} from '@oasis/shared';
import { Controller, Get, Header, HttpCode, Patch, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { generarCsvSeguro } from '../../../../common/csv/generar-csv';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import {
  CrearGestionCobranzaUseCase,
  ListarGestionesCobranzaUseCase,
} from '../../application/use-cases/gestiones-cobranza.use-cases';
import { ListarCarteraUseCase } from '../../application/use-cases/listar-cartera.use-case';
import {
  DefinirPlanCuotasUseCase,
  ObtenerPlanCuotasUseCase,
  ReprogramarCuotasUseCase,
} from '../../application/use-cases/cuotas.use-cases';

@ApiTags('polizas')
@Controller('polizas/:id/cuotas')
@Roles('ADMIN', 'OPERADOR')
export class CuotasController {
  constructor(
    private readonly obtenerPlan: ObtenerPlanCuotasUseCase,
    private readonly definirPlan: DefinirPlanCuotasUseCase,
    private readonly reprogramarPlan: ReprogramarCuotasUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Devuelve el plan de cuotas de la póliza (HU-35)' })
  obtener(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<Cuota[]> {
    return this.obtenerPlan.ejecutar(params.id);
  }

  @Put()
  @Auditar('MODIFICAR', 'PlanCuotas')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reemplaza el plan de cuotas de una póliza sin pagos validados (D11)' })
  definir(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(definirPlanCuotasSchema) datos: DefinirPlanCuotasInput,
  ): Promise<Cuota[]> {
    return this.definirPlan.ejecutar(params.id, datos.cuotas);
  }

  @Patch('reprogramar')
  @Auditar('MODIFICAR', 'PlanCuotas')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reprograma cuotas pendientes o parciales conservando pagos validados' })
  reprogramar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(reprogramarCuotasSchema) datos: ReprogramarCuotasInput,
  ): Promise<Cuota[]> {
    return this.reprogramarPlan.ejecutar(params.id, datos.cuotas);
  }
}

@ApiTags('polizas')
@Controller('cuotas')
@Roles('ADMIN', 'OPERADOR')
export class CarteraController {
  constructor(
    private readonly listarCartera: ListarCarteraUseCase,
    private readonly listarGestiones: ListarGestionesCobranzaUseCase,
    private readonly crearGestion: CrearGestionCobranzaUseCase,
  ) {}

  @Get('exportar')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="cartera.csv"')
  @ApiOperation({ summary: 'Exporta la cartera filtrada a CSV seguro' })
  async exportar(@ZodQuery(listarCarteraQuerySchema) query: ListarCarteraQuery): Promise<string> {
    const { items } = await this.listarCartera.ejecutar({
      vista: query.vista,
      orden: query.orden,
      clienteId: query.clienteId,
      aseguradoraId: query.aseguradoraId,
      desde: query.desde,
      hasta: query.hasta,
      pagina: 1,
      porPagina: 10_000,
    });
    return generarCsvSeguro(
      [
        'Póliza',
        'Cliente',
        'Aseguradora',
        'Cuota',
        'Vencimiento',
        'Valor',
        'Pendiente',
        'Días atraso',
        'Estado',
      ],
      items.map((fila) => [
        fila.poliza.numero,
        fila.cliente.nombre,
        fila.poliza.aseguradora,
        fila.numero,
        fila.fechaVencimiento,
        fila.valor,
        fila.pendiente,
        fila.diasAtraso,
        fila.estado,
      ]),
    );
  }

  @Get()
  @ApiOperation({ summary: 'Cartera: cuotas por vencer en 7 días y vencidas (HU-38)' })
  async listar(@ZodQuery(listarCarteraQuerySchema) query: ListarCarteraQuery): Promise<{
    data: FilaCartera[];
    meta: { page: number; pageSize: number; total: number; totalPages: number };
  }> {
    const { items, total } = await this.listarCartera.ejecutar({
      vista: query.vista,
      orden: query.orden,
      clienteId: query.clienteId,
      aseguradoraId: query.aseguradoraId,
      desde: query.desde,
      hasta: query.hasta,
      pagina: query.page,
      porPagina: query.pageSize,
    });
    return {
      data: items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  @Get(':id/gestiones')
  @ApiOperation({ summary: 'Lista el historial de gestiones de cobranza de una cuota' })
  gestiones(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<GestionCobranza[]> {
    return this.listarGestiones.ejecutar(params.id);
  }

  @Post(':id/gestiones')
  @Auditar('CREAR', 'PlanCuotas')
  @ApiOperation({ summary: 'Registra una gestión de cobranza en la cuota' })
  registrarGestion(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(crearGestionCobranzaSchema) datos: CrearGestionCobranzaInput,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<GestionCobranza> {
    return this.crearGestion.ejecutar(params.id, usuario.id, datos);
  }
}
