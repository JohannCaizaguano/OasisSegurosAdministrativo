import type {
  ActualizarPagoInput,
  CrearPagoInput,
  MiPagoDetalle,
  Pago as PagoRespuesta,
  PagoCliente,
  PagoDetalle,
  RechazarPagoInput,
  ReportarPagoClienteInput,
  ValidarPagoInput,
  ValidarPagoResponse,
  ValidarPagosLoteInput,
  ValidarPagosLoteRespuesta,
} from '@oasis/shared';
import {
  actualizarPagoSchema,
  crearPagoSchema,
  idUuidParamSchema,
  listarPagosQuerySchema,
  MAX_TAMANO_ARCHIVO_BYTES,
  rechazarPagoSchema,
  reportarPagoClienteSchema,
  validarPagoSchema,
  validarPagosLoteSchema,
} from '@oasis/shared';
import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { generarCsvSeguro } from '../../../../common/csv/generar-csv';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import { ValidacionError } from '../../../../shared-kernel/domain-error';
import { TOKENS_TRANSVERSALES } from '../../../../shared-kernel/tokens';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { Pago } from '../../domain/pago';
import { ActualizarPagoUseCase } from '../../application/use-cases/actualizar-pago.use-case';
import { ListarPagosDeClienteUseCase } from '../../application/use-cases/listar-pagos-de-cliente.use-case';
import {
  CrearPagoUseCase,
  ListarPagosUseCase,
  RechazarPagoUseCase,
} from '../../application/use-cases/pagos.use-cases';
import { ObtenerPagoDeClienteUseCase } from '../../application/use-cases/obtener-pago-de-cliente.use-case';
import { ObtenerPagoUseCase } from '../../application/use-cases/obtener-pago.use-case';
import {
  DescargarComprobantePagoUseCase,
  ReportarPagoClienteUseCase,
} from '../../application/use-cases/reportar-pago-cliente.use-case';
import { ValidarPagoUseCase } from '../../application/use-cases/validar-pago.use-case';
import { ValidarPagosLoteUseCase } from '../../application/use-cases/validar-pagos-lote.use-case';

interface ArchivoSubido {
  originalname: string;
  buffer: Buffer;
}

function nombreSeguroArchivo(original: string): string {
  const base = original.split(/[\\/]/).pop()?.trim() ?? '';
  const limpio = base.replace(/[\r\n"]/g, '_').slice(0, 200);
  return limpio || 'comprobante';
}

function aStreamableFile(archivo: {
  nombreOriginal: string;
  tipoMime: string;
  contenido: Buffer;
}): StreamableFile {
  const nombre = nombreSeguroArchivo(archivo.nombreOriginal);
  return new StreamableFile(archivo.contenido, {
    type: archivo.tipoMime,
    disposition: `inline; filename="${nombre}"`,
    length: archivo.contenido.length,
  });
}

@ApiTags('pagos')
@Controller('pagos')
@Roles('ADMIN', 'OPERADOR')
export class PagosController {
  constructor(
    private readonly crearPago: CrearPagoUseCase,
    private readonly actualizarPago: ActualizarPagoUseCase,
    private readonly listarPagos: ListarPagosUseCase,
    private readonly obtenerPago: ObtenerPagoUseCase,
    private readonly descargarComprobante: DescargarComprobantePagoUseCase,
    private readonly validarPago: ValidarPagoUseCase,
    private readonly validarPagosLote: ValidarPagosLoteUseCase,
    private readonly rechazarPago: RechazarPagoUseCase,
    @Inject(TOKENS_TRANSVERSALES.CLOCK) private readonly clock: ClockPort,
  ) {}

  @Post()
  @Auditar('CREAR', 'Pago')
  @ApiOperation({ summary: 'Registra un pago' })
  async crear(
    @ZodBody(crearPagoSchema) datos: CrearPagoInput,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ) {
    return this.aRespuesta(
      await this.crearPago.ejecutar({ ...datos, registradoPorId: usuario.id }),
    );
  }

  // HU-71: `ValidarPagosLoteUseCase` audita individualmente cada pago validado (`EXENTOS`).
  @Post('validar-lote')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Valida un lote de pagos registrados y emite sus recibos (HU-71)' })
  async validarLote(
    @ZodBody(validarPagosLoteSchema) body: ValidarPagosLoteInput,
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Req() req: Request & { id?: string | number },
  ): Promise<ValidarPagosLoteRespuesta> {
    return this.validarPagosLote.ejecutar({
      pagoIds: body.pagoIds,
      usuarioId: usuario.id,
      ip: req.ip ?? null,
      requestId: req.id ? String(req.id) : null,
    });
  }

  @Get()
  @ApiOperation({ summary: 'Lista pagos con filtros y paginación' })
  async listar(
    @ZodQuery(listarPagosQuerySchema)
    query: {
      page: number;
      pageSize: number;
      estado?: Pago['estado'];
      polizaId?: string;
      clienteId?: string;
      desde?: string;
      hasta?: string;
      q?: string;
    },
  ) {
    const pagina = await this.listarPagos.ejecutar({
      pagina: query.page,
      porPagina: query.pageSize,
      estado: query.estado,
      polizaId: query.polizaId,
      clienteId: query.clienteId,
      desde: query.desde,
      hasta: query.hasta,
      q: query.q,
    });
    return {
      data: pagina.items.map((pago) => this.aRespuesta(pago)),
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
  @Header('Content-Disposition', 'attachment; filename="pagos.csv"')
  @ApiOperation({ summary: 'Exporta pagos filtrados a CSV seguro' })
  async exportar(
    @ZodQuery(listarPagosQuerySchema)
    query: {
      estado?: Pago['estado'];
      polizaId?: string;
      clienteId?: string;
      desde?: string;
      hasta?: string;
      q?: string;
    },
  ): Promise<string> {
    // shortcut: tope de 10 000 filas por exportación en memoria; migrar a streaming si crece.
    const pagina = await this.listarPagos.ejecutar({
      pagina: 1,
      porPagina: 10_000,
      estado: query.estado,
      polizaId: query.polizaId,
      clienteId: query.clienteId,
      desde: query.desde,
      hasta: query.hasta,
      q: query.q,
    });
    return generarCsvSeguro(
      ['Fecha', 'Póliza', 'Cliente', 'Monto', 'Método', 'Referencia', 'Estado', 'Nota'],
      pagina.items.map((pago) => [
        pago.fechaPago,
        pago.numeroPoliza ?? pago.polizaId,
        pago.clienteNombre ?? '',
        pago.monto,
        pago.metodo,
        pago.referencia ?? '',
        pago.estado,
        pago.nota ?? '',
      ]),
    );
  }

  @Get(':id/comprobante')
  @ApiOperation({ summary: 'Descarga el comprobante adjunto de un pago' })
  async comprobante(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<StreamableFile> {
    const archivo = await this.descargarComprobante.ejecutar(params.id);
    return aStreamableFile(archivo);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle del pago: cuotas a las que se aplicó y su recibo (HU-36)' })
  async obtener(@ZodParam(idUuidParamSchema) params: { id: string }): Promise<PagoDetalle> {
    const { pago, aplicaciones } = await this.obtenerPago.ejecutar(params.id);
    return { ...this.aRespuesta(pago), aplicaciones, recibo: pago.recibo };
  }

  @Patch(':id')
  @Auditar('MODIFICAR', 'Pago')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Actualiza un pago registrado (RN-03)' })
  async actualizar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(actualizarPagoSchema) body: ActualizarPagoInput,
  ): Promise<PagoRespuesta> {
    return this.aRespuesta(await this.actualizarPago.ejecutar(params.id, body));
  }

  @Patch(':id/validar')
  @Auditar('VALIDAR', 'Pago')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Valida el pago y emite el recibo (dispara el anclaje)' })
  async validar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(validarPagoSchema) body: ValidarPagoInput,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ValidarPagoResponse> {
    const { pago, recibo } = await this.validarPago.ejecutar(params.id, usuario.id, body.nota);
    return {
      pago: this.aRespuesta(pago),
      recibo: {
        id: recibo.id,
        codigo: recibo.codigo,
        estado: recibo.estado,
        idOnchain: recibo.idOnchain,
        hashRecibo: recibo.hashRecibo,
        txHash: recibo.txHash,
        creadoEn: recibo.creadoEn,
        enviadoEn: recibo.enviadoEn,
        ancladoEn: recibo.ancladoEn,
      },
    };
  }

  @Patch(':id/rechazar')
  @Auditar('RECHAZAR', 'Pago')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rechaza un pago registrado' })
  async rechazar(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @ZodBody(rechazarPagoSchema) body: RechazarPagoInput,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ) {
    return this.aRespuesta(
      await this.rechazarPago.ejecutar(params.id, usuario.id, this.clock.ahora(), body.motivo),
    );
  }

  private aRespuesta(pago: Pago): PagoRespuesta {
    return {
      id: pago.id,
      polizaId: pago.polizaId,
      numeroPoliza: pago.numeroPoliza,
      monto: pago.monto,
      fechaPago: pago.fechaPago,
      metodo: pago.metodo,
      referencia: pago.referencia,
      estado: pago.estado,
      registradoPorId: pago.registradoPorId,
      validadoPorId: pago.validadoPorId,
      validadoEn: pago.validadoEn,
      rechazadoPorId: pago.rechazadoPorId,
      rechazadoEn: pago.rechazadoEn,
      nota: pago.nota,
      motivoRechazo: pago.motivoRechazo,
      comprobanteNombre: pago.comprobanteNombre,
      tieneComprobante: pago.tieneComprobante,
      createdAt: pago.createdAt,
      updatedAt: pago.updatedAt,
    };
  }
}

/**
 * D19: lo que ve el dueño del pago. No incluye `nota` (interna) ni datos de la operación; el
 * recibo, cuando existe, lleva su estado para el seguimiento del portal.
 */
function aPagoCliente(pago: Pago): PagoCliente {
  return {
    id: pago.id,
    polizaId: pago.polizaId,
    numeroPoliza: pago.numeroPoliza,
    monto: pago.monto,
    fechaPago: pago.fechaPago,
    metodo: pago.metodo,
    referencia: pago.referencia,
    estado: pago.estado,
    validadoEn: pago.validadoEn,
    rechazadoEn: pago.rechazadoEn,
    motivoRechazo: pago.motivoRechazo,
    comprobanteNombre: pago.comprobanteNombre,
    tieneComprobante: pago.tieneComprobante,
    createdAt: pago.createdAt,
    updatedAt: pago.updatedAt,
    recibo: pago.recibo ? { id: pago.recibo.id, codigo: pago.recibo.codigo } : null,
  };
}

@ApiTags('pagos')
@Controller('mis-pagos')
@Roles('CLIENTE')
export class MisPagosController {
  constructor(
    private readonly listarPagos: ListarPagosDeClienteUseCase,
    private readonly obtenerPago: ObtenerPagoDeClienteUseCase,
    private readonly reportarPago: ReportarPagoClienteUseCase,
    private readonly descargarComprobante: DescargarComprobantePagoUseCase,
  ) {}

  @Post()
  @Auditar('CREAR', 'Pago')
  @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_TAMANO_ARCHIVO_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Reporta un pago con comprobante adjunto (queda REGISTRADO)' })
  async reportar(
    @ZodBody(reportarPagoClienteSchema) datos: ReportarPagoClienteInput,
    @UploadedFile() archivo: ArchivoSubido | undefined,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<PagoCliente> {
    if (!archivo) {
      throw new ValidacionError('Debe adjuntar el comprobante de pago', {
        campo: 'archivo',
        motivo: 'ARCHIVO_REQUERIDO',
      });
    }
    const pago = await this.reportarPago.ejecutar({
      clienteId: usuario.clienteId,
      usuarioId: usuario.id,
      datos,
      archivo: {
        nombreOriginal: nombreSeguroArchivo(archivo.originalname),
        contenido: archivo.buffer,
      },
    });
    return aPagoCliente(pago);
  }

  @Get()
  @ApiOperation({ summary: 'Lista los pagos del cliente autenticado' })
  async listar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @ZodQuery(listarPagosQuerySchema)
    query: { page: number; pageSize: number; estado?: Pago['estado'] },
  ): Promise<{ data: PagoCliente[]; meta: Record<string, number> }> {
    const pagina = await this.listarPagos.ejecutar(usuario.clienteId, {
      pagina: query.page,
      porPagina: query.pageSize,
      estado: query.estado,
    });
    return {
      data: pagina.items.map((pago) => aPagoCliente(pago)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / query.pageSize),
      },
    };
  }

  @Get(':id/comprobante')
  @ApiOperation({ summary: 'Descarga el comprobante de un pago propio (RN-07)' })
  async comprobante(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<StreamableFile> {
    const archivo = await this.descargarComprobante.ejecutar(params.id, {
      clienteId: usuario.clienteId,
    });
    return aStreamableFile(archivo);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de un pago del cliente autenticado (ajeno → 404)' })
  async obtener(
    @ZodParam(idUuidParamSchema) params: { id: string },
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<MiPagoDetalle> {
    const { pago, aplicaciones } = await this.obtenerPago.ejecutar(params.id, usuario.clienteId);
    return {
      ...aPagoCliente(pago),
      aplicaciones,
      recibo: pago.recibo
        ? { id: pago.recibo.id, codigo: pago.recibo.codigo, estado: pago.recibo.estado }
        : null,
    };
  }
}
