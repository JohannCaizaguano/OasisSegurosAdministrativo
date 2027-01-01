import type {
  CorregirCorreoInput,
  ListarCuentasClienteQuery,
  ListarUsuariosQuery,
  Usuario as UsuarioRespuesta,
} from '@oasis/shared';
import {
  actualizarUsuarioSchema,
  corregirCorreoSchema,
  crearUsuarioSchema,
  idUuidParamSchema,
  listarCuentasClienteQuerySchema,
  listarUsuariosQuerySchema,
  paginacionQuerySchema,
} from '@oasis/shared';
import { Controller, Get, HttpCode, Optional, Patch, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import { EventosSeguridadService } from '../../../../common/seguridad/eventos-seguridad.service';
import { CrearUsuarioUseCase } from '../../application/use-cases/crear-usuario.use-case';
import {
  CorregirCorreoClienteUseCase,
  DesactivarCuentaClienteUseCase,
  ListarCuentasClienteUseCase,
  ReactivarCuentaClienteUseCase,
  RestablecerContrasenaClienteUseCase,
} from '../../application/use-cases/cuentas-cliente.use-cases';
import { DesactivarUsuarioUseCase } from '../../application/use-cases/desactivar-usuario.use-case';
import { EditarUsuarioUseCase } from '../../application/use-cases/editar-usuario.use-case';
import { ListarUsuariosUseCase } from '../../application/use-cases/listar-usuarios.use-case';
import { ReactivarUsuarioUseCase } from '../../application/use-cases/reactivar-usuario.use-case';
import { RestablecerContrasenaUseCase } from '../../application/use-cases/restablecer-contrasena.use-case';
import type { Usuario } from '../../domain/usuario';

type ParamsId = { id: string };

const listarPersonalQuerySchema = paginacionQuerySchema.extend(listarUsuariosQuerySchema.shape);
type ListarPersonalQuery = { page: number; pageSize: number } & ListarUsuariosQuery;

@ApiTags('usuarios')
@Controller('usuarios')
@Roles('ADMIN')
export class UsuariosController {
  constructor(
    private readonly listarUsuarios: ListarUsuariosUseCase,
    private readonly crearUsuario: CrearUsuarioUseCase,
    private readonly editarUsuario: EditarUsuarioUseCase,
    private readonly desactivarUsuario: DesactivarUsuarioUseCase,
    private readonly reactivarUsuario: ReactivarUsuarioUseCase,
    private readonly restablecerContrasena: RestablecerContrasenaUseCase,
    private readonly listarCuentasCliente: ListarCuentasClienteUseCase,
    private readonly restablecerContrasenaCliente: RestablecerContrasenaClienteUseCase,
    private readonly desactivarCuentaCliente: DesactivarCuentaClienteUseCase,
    private readonly reactivarCuentaCliente: ReactivarCuentaClienteUseCase,
    private readonly corregirCorreoCliente: CorregirCorreoClienteUseCase,
    @Optional() private readonly eventosSeguridad?: EventosSeguridadService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista las cuentas del personal (ADMIN)' })
  async listar(@ZodQuery(listarPersonalQuerySchema) query: ListarPersonalQuery) {
    const pagina = await this.listarUsuarios.ejecutar({
      pagina: query.page,
      porPagina: query.pageSize,
      ordenarPor: query.ordenarPor,
      direccion: query.direccion,
    });
    return {
      data: pagina.items.map((usuario) => this.aRespuesta(usuario)),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / query.pageSize),
      },
    };
  }

  @Post()
  @Auditar('CREAR', 'Usuario')
  @ApiOperation({
    summary: 'Crea un usuario del personal con contraseña temporal (ADMIN)',
    description: 'La contraseña temporal se devuelve una sola vez y no se guarda en claro.',
  })
  async crear(@ZodBody(crearUsuarioSchema) datos: Parameters<CrearUsuarioUseCase['ejecutar']>[0]) {
    const { usuario, contrasenaTemporal } = await this.crearUsuario.ejecutar(datos);
    return { usuario: this.aRespuesta(usuario), contrasenaTemporal };
  }

  @Get('clientes')
  @ApiOperation({ summary: 'Lista paginada de cuentas de clientes (ADMIN)' })
  async listarClientes(
    @ZodQuery(listarCuentasClienteQuerySchema) query: ListarCuentasClienteQuery,
  ) {
    const pagina = await this.listarCuentasCliente.ejecutar({
      pagina: query.page,
      porPagina: query.pageSize,
      q: query.q,
      activo: query.activo,
      ordenarPor: query.ordenarPor,
      direccion: query.direccion,
    });
    return {
      data: pagina.items,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / query.pageSize),
      },
    };
  }

  @Post('clientes/:id/restablecer-contrasena')
  @Auditar('RESTABLECER', 'Usuario')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Restablece la contraseña de una cuenta cliente con una temporal (ADMIN)',
    description: 'La contraseña temporal se devuelve una sola vez y se encola su envío por correo.',
  })
  async restablecerCliente(@ZodParam(idUuidParamSchema) params: ParamsId) {
    return this.restablecerContrasenaCliente.ejecutar(params.id);
  }

  @Post('clientes/:id/desactivar')
  @Auditar('DESACTIVAR', 'Usuario')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Desactiva una cuenta cliente sin modificar la ficha del cliente (ADMIN)',
  })
  async desactivarCliente(@ZodParam(idUuidParamSchema) params: ParamsId) {
    return this.aRespuesta(await this.desactivarCuentaCliente.ejecutar(params.id));
  }

  @Post('clientes/:id/reactivar')
  @Auditar('REACTIVAR', 'Usuario')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reactiva una cuenta cliente si su ficha está activa (ADMIN)' })
  async reactivarCliente(@ZodParam(idUuidParamSchema) params: ParamsId) {
    return this.aRespuesta(await this.reactivarCuentaCliente.ejecutar(params.id));
  }

  @Patch('clientes/:id/correo')
  @Auditar('MODIFICAR', 'Usuario')
  @ApiOperation({
    summary: 'Corrige el correo de una cuenta cliente y cierra sus sesiones activas (ADMIN)',
  })
  async corregirCorreoDeCliente(
    @ZodParam(idUuidParamSchema) params: ParamsId,
    @ZodBody(corregirCorreoSchema) datos: CorregirCorreoInput,
  ) {
    return this.aRespuesta(await this.corregirCorreoCliente.ejecutar(params.id, datos.email));
  }

  @Patch(':id')
  @Auditar('MODIFICAR', 'Usuario')
  @ApiOperation({ summary: 'Edita el nombre o el rol de un usuario del personal (ADMIN)' })
  async editar(
    @ZodParam(idUuidParamSchema) params: ParamsId,
    @ZodBody(actualizarUsuarioSchema) datos: Parameters<EditarUsuarioUseCase['ejecutar']>[2],
    @UsuarioActual() actor: UsuarioAutenticado,
    @Req() req: Request & { id?: string | number },
  ) {
    const actualizado = await this.editarUsuario.ejecutar(actor.id, params.id, datos);
    if (datos.rol !== undefined) {
      this.eventosSeguridad?.registrar({
        tipo: 'CAMBIO_ROL',
        requestId: req.id ? String(req.id) : null,
        ruta: req.originalUrl ?? req.url,
        metodo: req.method,
        usuarioId: actor.id,
        ip: req.ip,
      });
    }
    return this.aRespuesta(actualizado);
  }

  @Post(':id/desactivar')
  @Auditar('DESACTIVAR', 'Usuario')
  @HttpCode(200)
  @ApiOperation({ summary: 'Desactiva un usuario y cierra todas sus sesiones (ADMIN)' })
  async desactivar(
    @ZodParam(idUuidParamSchema) params: ParamsId,
    @UsuarioActual() actor: UsuarioAutenticado,
  ) {
    return this.aRespuesta(await this.desactivarUsuario.ejecutar(actor.id, params.id));
  }

  @Post(':id/reactivar')
  @Auditar('REACTIVAR', 'Usuario')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reactiva un usuario desactivado (ADMIN)' })
  async reactivar(@ZodParam(idUuidParamSchema) params: ParamsId) {
    return this.aRespuesta(await this.reactivarUsuario.ejecutar(params.id));
  }

  @Post(':id/restablecer-contrasena')
  @Auditar('RESTABLECER_CONTRASENA', 'Usuario')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Restablece la contraseña con una temporal (ADMIN)',
    description: 'La contraseña temporal se devuelve una sola vez y no se guarda en claro.',
  })
  async restablecer(
    @ZodParam(idUuidParamSchema) params: ParamsId,
    @UsuarioActual() actor: UsuarioAutenticado,
  ) {
    return this.restablecerContrasena.ejecutar(actor.id, params.id);
  }

  private aRespuesta(usuario: Usuario): UsuarioRespuesta {
    return {
      id: usuario.id,
      email: usuario.email,
      nombre: usuario.nombre,
      cargo: usuario.cargo,
      rol: usuario.rol,
      activo: usuario.activo,
      ultimoIngresoEn: usuario.ultimoIngresoEn,
      createdAt: usuario.createdAt,
      updatedAt: usuario.updatedAt,
    };
  }
}
