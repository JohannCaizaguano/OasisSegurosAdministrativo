import type {
  AnularReciboInput,
  ReciboDetalle,
  ReciboImprimible,
  ReciboResumen,
  ReenviarCorreoReciboRespuesta,
} from '@oasis/shared';
import { anularReciboSchema, idUuidParamSchema, listarRecibosQuerySchema } from '@oasis/shared';
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { generarPdfRecibo } from '../../../../common/pdf/generador-pdf';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import { AnularReciboUseCase } from '../../application/use-cases/anular-recibo.use-case';
import { ListarRecibosUseCase } from '../../application/use-cases/listar-recibos.use-case';
import { ObtenerReciboImprimibleUseCase } from '../../application/use-cases/obtener-recibo-imprimible.use-case';
import { ObtenerReciboUseCase } from '../../application/use-cases/obtener-recibo.use-case';
import { ReenviarCorreoReciboUseCase } from '../../application/use-cases/reenviar-correo-recibo.use-case';
import { ReintentarReciboUseCase } from '../../application/use-cases/reintentar-recibo.use-case';
import {
  CONFIG_CADENA,
  type ConfiguracionCadenaPort,
} from '../../application/ports/configuracion-cadena.port';
import type { Recibo } from '../../domain/recibo';

@ApiTags('recibos')
@Controller('recibos')
@Roles('ADMIN', 'OPERADOR')
export class RecibosController {
  constructor(
    private readonly obtenerRecibo: ObtenerReciboUseCase,
    private readonly obtenerImprimible: ObtenerReciboImprimibleUseCase,
    private readonly anularRecibo: AnularReciboUseCase,
    private readonly reintentarRecibo: ReintentarReciboUseCase,
    private readonly reenviarCorreo: ReenviarCorreoReciboUseCase,
    private readonly listarRecibos: ListarRecibosUseCase,
    @Inject(CONFIG_CADENA) private readonly cadena: ConfiguracionCadenaPort,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista recibos con filtros y paginación' })
  async listar(
    @ZodQuery(listarRecibosQuerySchema)
    query: {
      page: number;
      pageSize: number;
      estado?: Recibo['estado'];
      estados?: Recibo['estado'][];
      clienteId?: string;
      polizaId?: string;
      desde?: string;
      hasta?: string;
      q?: string;
    },
  ) {
    const pagina = await this.listarRecibos.ejecutar({
      pagina: query.page,
      porPagina: query.pageSize,
      estado: query.estado,
      estados: query.estados,
      clienteId: query.clienteId,
      polizaId: query.polizaId,
      desde: query.desde,
      hasta: query.hasta,
      q: query.q,
    });
    return {
      data: pagina.items.map((recibo) => this.aResumen(recibo)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / query.pageSize),
      },
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene el detalle de un recibo' })
  async obtener(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<ReciboDetalle> {
    return this.aDetalle(await this.obtenerRecibo.ejecutar(params.id));
  }

  @Get(':id/imprimible')
  @ApiOperation({ summary: 'Recibo imprimible, sin datos internos (HU-25)' })
  imprimible(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<ReciboImprimible> {
    return this.obtenerImprimible.ejecutar(params.id);
  }

  @Get(':id/pdf')
  @ApiOperation({ summary: 'Descarga el recibo de pago en PDF sin sal ni payload' })
  async pdf(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<StreamableFile> {
    const imprimible = await this.obtenerImprimible.ejecutar(params.id);
    const buffer = await generarPdfRecibo(imprimible);
    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `inline; filename="recibo-${imprimible.codigo}.pdf"`,
      length: buffer.length,
    });
  }

  @Post(':id/reenviar-correo')
  @Auditar('MODIFICAR', 'Recibo')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reenvía el correo del pago validado/recibo al cliente' })
  reenviar(
    @ZodParam(idUuidParamSchema) params: { id: string },
  ): Promise<ReenviarCorreoReciboRespuesta> {
    return this.reenviarCorreo.ejecutar(params.id);
  }

  @Post(':id/reintentar')
  @Auditar('REINTENTAR', 'Recibo')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Reintenta el anclaje de un recibo FALLIDO (ADMIN)' })
  async reintentar(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<ReciboDetalle> {
    return this.aDetalle(await this.reintentarRecibo.ejecutar(params.id));
  }

  @Post(':id/anular')
  @Auditar('ANULAR', 'Recibo')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Anula un recibo ANCLADO con su motivo (ADMIN, HU-27)' })
  async anular(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(anularReciboSchema) datos: AnularReciboInput,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ReciboDetalle> {
    return this.aDetalle(
      await this.anularRecibo.ejecutar(params.id, {
        motivo: datos.motivo,
        anuladoPorId: usuario.id,
      }),
    );
  }

  private aResumen(recibo: Recibo): ReciboResumen {
    return {
      id: recibo.id,
      codigo: recibo.codigo,
      estado: recibo.estado,
      idOnchain: recibo.idOnchain,
      hashRecibo: recibo.hashRecibo,
      txHash: recibo.txHash,
      creadoEn: recibo.creadoEn,
      enviadoEn: recibo.enviadoEn,
      ancladoEn: recibo.ancladoEn,
    };
  }

  private aDetalle(recibo: Recibo): ReciboDetalle {
    return {
      ...this.aResumen(recibo),
      pagoId: recibo.pagoId,
      numeroPoliza: recibo.numeroPoliza ?? '',
      blockNumber: recibo.blockNumber,
      gasUsed: recibo.gasUsed,
      effectiveGasPrice: recibo.effectiveGasPrice,
      chainId: recibo.chainId,
      contractAddress: recibo.contractAddress,
      intentos: recibo.intentos,
      ultimoError: recibo.ultimoError,
      motivoAnulacion: recibo.motivoAnulacion,
      anuladoEn: recibo.anuladoEn,
      explorerUrl: recibo.txHash ? `${this.cadena.explorerBaseUrl}/tx/${recibo.txHash}` : null,
    };
  }
}
