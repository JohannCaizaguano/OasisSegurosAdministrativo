import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Optional,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { ZodError } from 'zod';
import { PinoLogger } from 'nestjs-pino';

import { DomainError } from '../../shared-kernel/domain-error';
import type { TipoEventoSeguridad } from '../seguridad/eventos-seguridad';
import { EventosSeguridadService } from '../seguridad/eventos-seguridad.service';

const MAPA_DOMINIO: Record<string, number> = {
  VALIDACION: HttpStatus.BAD_REQUEST,
  NO_ENCONTRADO: HttpStatus.NOT_FOUND,
  CONFLICTO: HttpStatus.CONFLICT,
  NO_AUTORIZADO: HttpStatus.UNAUTHORIZED,
  PROHIBIDO: HttpStatus.FORBIDDEN,
  REGLA_NEGOCIO: HttpStatus.UNPROCESSABLE_ENTITY,
  DEPENDENCIA_EXTERNA: HttpStatus.BAD_GATEWAY,
  DEMASIADAS_CONSULTAS: HttpStatus.TOO_MANY_REQUESTS,
  // D9 de S6: un archivo de importación de más de 5 MB.
  ARCHIVO_DEMASIADO_GRANDE: HttpStatus.PAYLOAD_TOO_LARGE,
};

interface CuerpoError {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}

interface AdaptadorHttp {
  getRequestUrl(request: unknown): string;
  reply(response: unknown, body: unknown, status: number): void;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(
    private readonly httpAdapterHost: HttpAdapterHost,
    private readonly logger: PinoLogger,
    @Optional() private readonly eventosSeguridad?: EventosSeguridadService,
  ) {
    this.logger.setContext(AllExceptionsFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    // El adaptador de Nest devuelve `any`; se acota aquí para conservar el
    // tipado estricto en el resto del filtro.
    const adaptador = this.httpAdapterHost.httpAdapter as unknown as AdaptadorHttp;
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<{
      id?: string;
      url?: string;
      method?: string;
      ip?: string;
      user?: { id?: string };
      headers?: Record<string, unknown>;
    }>();
    const response = ctx.getResponse<unknown>();

    const requestId =
      typeof request?.id === 'string'
        ? request.id
        : typeof request?.headers?.['x-request-id'] === 'string'
          ? request.headers['x-request-id']
          : 'sin-request-id';

    const cuerpo = this.normalizar(exception);
    const path = adaptador.getRequestUrl(request);

    const eventoSeguridad = this.tipoEventoSeguridad(cuerpo.statusCode, request?.method, path);
    if (eventoSeguridad) {
      this.eventosSeguridad?.registrar({
        tipo: eventoSeguridad,
        requestId,
        ruta: path,
        metodo: request?.method ?? 'DESCONOCIDO',
        usuarioId: request?.user?.id,
        ip: request?.ip,
      });
    }

    if (cuerpo.statusCode >= 500) {
      this.logger.error(
        { err: exception, requestId, path, method: request?.method },
        'Error no controlado',
      );
    } else {
      this.logger.warn(
        { code: cuerpo.code, requestId, path, method: request?.method },
        cuerpo.message,
      );
    }

    adaptador.reply(
      response,
      {
        statusCode: cuerpo.statusCode,
        code: cuerpo.code,
        message: cuerpo.message,
        details: cuerpo.details,
        requestId,
        timestamp: new Date().toISOString(),
        path,
      },
      cuerpo.statusCode,
    );
  }

  private normalizar(exception: unknown): CuerpoError {
    if (exception instanceof DomainError) {
      return {
        statusCode: MAPA_DOMINIO[exception.codigo] ?? HttpStatus.UNPROCESSABLE_ENTITY,
        code: exception.codigo,
        message: exception.message,
        details: exception.detalles,
      };
    }

    if (exception instanceof ZodError) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'VALIDACION',
        message: 'Datos inválidos',
        details: exception.issues,
      };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const respuesta = exception.getResponse();
      const mensaje =
        typeof respuesta === 'string'
          ? respuesta
          : ((respuesta as { message?: string | string[] }).message ?? exception.message);
      return {
        statusCode,
        code: `HTTP_${statusCode}`,
        message: Array.isArray(mensaje) ? mensaje.join(', ') : mensaje,
        details: typeof respuesta === 'object' ? respuesta : undefined,
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'ERROR_INTERNO',
      message: 'Error interno del servidor',
    };
  }

  private tipoEventoSeguridad(
    statusCode: number,
    method: string | undefined,
    path: string,
  ): TipoEventoSeguridad | null {
    const rutaSinQuery = path.split('?')[0] ?? path;
    if (statusCode === 401) {
      // `POST /auth/login` ya emite `LOGIN_FALLIDO` en `AuthController`.
      if (method === 'POST' && rutaSinQuery.endsWith('/auth/login')) {
        return null;
      }
      return 'NO_AUTENTICADO';
    }
    if (statusCode === 403) {
      return 'PROHIBIDO';
    }
    if (statusCode === 429) {
      return 'LIMITE';
    }
    return null;
  }
}
