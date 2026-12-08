import {
  carteraVencidaQuerySchema,
  conciliacionAseguradoraQuerySchema,
  type CarteraVencidaQuery,
  type ConciliacionAseguradoraQuery,
} from '@oasis/shared';
import { Controller, Get, Res, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';

import { Roles } from '../../../../common/auth/decorators';
import { generarCsvSeguro } from '../../../../common/csv/generar-csv';
import {
  generarPdfCarteraVencida,
  generarPdfConciliacion,
} from '../../../../common/pdf/generador-pdf';
import { ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import {
  ObtenerCarteraVencidaUseCase,
  ObtenerConciliacionAseguradoraUseCase,
} from '../../application/use-cases/reportes.use-cases';

const formatoSchema = z.enum(['json', 'csv', 'pdf']).default('json');

type FormatoReporte = z.infer<typeof formatoSchema>;

@ApiTags('reportes')
@Controller('reportes')
export class ReportesController {
  constructor(
    private readonly obtenerConciliacion: ObtenerConciliacionAseguradoraUseCase,
    private readonly obtenerCarteraVencida: ObtenerCarteraVencidaUseCase,
  ) {}

  @Get('conciliacion')
  @Roles('ADMIN', 'OPERADOR')
  @ApiOperation({ summary: 'Reporte de conciliación por aseguradora (json | csv | pdf)' })
  async conciliacion(
    @ZodQuery(conciliacionAseguradoraQuerySchema.safeExtend({ formato: formatoSchema }))
    query: ConciliacionAseguradoraQuery & { formato: FormatoReporte },
    @Res({ passthrough: true }) res: Response,
  ) {
    const reporte = await this.obtenerConciliacion.ejecutar({
      aseguradoraId: query.aseguradoraId,
      desde: query.desde,
      hasta: query.hasta,
    });

    if (query.formato === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="conciliacion.csv"');
      return generarCsvSeguro(
        ['Fecha pago', 'Póliza', 'Cliente', 'Monto', 'Método', 'Referencia', 'Recibo'],
        reporte.items.map((item) => [
          item.fechaPago,
          item.numeroPoliza,
          item.clienteNombre,
          item.monto,
          item.metodo,
          item.referencia ?? '',
          item.codigoRecibo ?? '',
        ]),
      );
    }

    if (query.formato === 'pdf') {
      const buffer = await generarPdfConciliacion(reporte);
      return new StreamableFile(buffer, {
        type: 'application/pdf',
        disposition: 'inline; filename="conciliacion.pdf"',
        length: buffer.length,
      });
    }

    return reporte;
  }

  @Get('cartera-vencida')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Reporte de cartera vencida agrupado (ADMIN, json | csv | pdf)' })
  async carteraVencida(
    @ZodQuery(carteraVencidaQuerySchema.extend({ formato: formatoSchema }))
    query: CarteraVencidaQuery & { formato: FormatoReporte },
    @Res({ passthrough: true }) res: Response,
  ) {
    const reporte = await this.obtenerCarteraVencida.ejecutar({
      aseguradoraId: query.aseguradoraId,
      clienteId: query.clienteId,
    });

    if (query.formato === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="cartera-vencida.csv"');
      const filas = reporte.porCliente.flatMap((cliente) =>
        cliente.cuotas.map((cuota) => [
          cliente.clienteNombre,
          cuota.aseguradoraNombre,
          cuota.numeroPoliza,
          cuota.numeroCuota,
          cuota.fechaVencimiento,
          cuota.diasAtraso,
          cuota.pendiente,
        ]),
      );
      return generarCsvSeguro(
        ['Cliente', 'Aseguradora', 'Póliza', 'Cuota', 'Vencimiento', 'Días atraso', 'Pendiente'],
        filas,
      );
    }

    if (query.formato === 'pdf') {
      const buffer = await generarPdfCarteraVencida(reporte);
      return new StreamableFile(buffer, {
        type: 'application/pdf',
        disposition: 'inline; filename="cartera-vencida.pdf"',
        length: buffer.length,
      });
    }

    return reporte;
  }
}
