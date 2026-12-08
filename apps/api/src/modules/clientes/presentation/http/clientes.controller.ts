import type {
  ActualizarMiContactoClienteInput,
  Cliente as ClienteRespuesta,
  ClienteDetalle,
  CrearNotaClienteInput,
  CuentaDeCliente,
  FiltroEstadoCliente,
  NotaCliente,
  Usuario as UsuarioRespuesta,
} from '@oasis/shared';
import {
  actualizarClienteSchema,
  actualizarMiContactoClienteSchema,
  crearClienteSchema,
  crearCuentaClienteSchema,
  crearNotaClienteSchema,
  idUuidParamSchema,
  listarClientesQuerySchema,
} from '@oasis/shared';
import { Controller, Get, Header, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles, UsuarioActual, type UsuarioAutenticado } from '../../../../common/auth/decorators';
import { generarCsvSeguro } from '../../../../common/csv/generar-csv';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import type { Usuario } from '../../../usuarios/domain/usuario';
import {
  ActualizarClienteUseCase,
  ActualizarMiContactoClienteUseCase,
  CambiarActivoClienteUseCase,
  CrearClienteUseCase,
  CrearNotaClienteUseCase,
  ListarClientesUseCase,
  ListarNotasClienteUseCase,
  ObtenerClienteUseCase,
  ObtenerMiPerfilClienteUseCase,
} from '../../application/use-cases/clientes.use-cases';
import { CrearCuentaClienteUseCase } from '../../application/use-cases/crear-cuenta-cliente.use-case';
import type { Cliente } from '../../domain/cliente';

type ParamsId = { id: string };

function mapearCliente(cliente: Cliente): ClienteRespuesta {
  return {
    id: cliente.id,
    tipoIdentificacion: cliente.tipoIdentificacion,
    identificacion: cliente.identificacion,
    nombres: cliente.nombres ?? undefined,
    apellidos: cliente.apellidos ?? undefined,
    razonSocial: cliente.razonSocial ?? undefined,
    email: cliente.email,
    telefono: cliente.telefono ?? undefined,
    direccion: cliente.direccion ?? undefined,
    contactoAlterno: cliente.contactoAlterno ?? undefined,
    representanteLegal: cliente.representanteLegal ?? undefined,
    activo: cliente.activo,
    tienePolizas: cliente.tienePolizas,
    createdAt: cliente.createdAt,
    updatedAt: cliente.updatedAt,
  };
}

@ApiTags('clientes')
@Controller('clientes')
@Roles('ADMIN', 'OPERADOR')
export class ClientesController {
  constructor(
    private readonly crearCliente: CrearClienteUseCase,
    private readonly listarClientes: ListarClientesUseCase,
    private readonly obtenerCliente: ObtenerClienteUseCase,
    private readonly actualizarCliente: ActualizarClienteUseCase,
    private readonly cambiarActivoCliente: CambiarActivoClienteUseCase,
    private readonly crearCuentaCliente: CrearCuentaClienteUseCase,
    private readonly listarNotasCliente: ListarNotasClienteUseCase,
    private readonly crearNotaCliente: CrearNotaClienteUseCase,
  ) {}

  @Post()
  @Auditar('CREAR', 'Cliente')
  @ApiOperation({ summary: 'Crea un cliente' })
  async crear(@ZodBody(crearClienteSchema) datos: Parameters<CrearClienteUseCase['ejecutar']>[0]) {
    return this.aRespuesta(await this.crearCliente.ejecutar(datos));
  }

  @Get()
  @ApiOperation({ summary: 'Lista clientes con búsqueda y paginación' })
  async listar(
    @ZodQuery(listarClientesQuerySchema) query: { pagina?: unknown } & Record<string, unknown>,
  ) {
    const { page, pageSize, q, tipoIdentificacion, estado } = query as {
      page: number;
      pageSize: number;
      q?: string;
      tipoIdentificacion?: Cliente['tipoIdentificacion'];
      estado: FiltroEstadoCliente;
    };
    const pagina = await this.listarClientes.ejecutar({
      pagina: page,
      porPagina: pageSize,
      q,
      tipoIdentificacion,
      // D8: `estado` se traduce a `activo`; TODOS no filtra.
      activo: estado === 'TODOS' ? undefined : estado === 'ACTIVOS',
    });
    return {
      data: pagina.items.map((cliente) => this.aRespuesta(cliente)),
      meta: {
        page,
        pageSize,
        total: pagina.total,
        totalPages: Math.ceil(pagina.total / pageSize),
      },
    };
  }

  @Get('exportar')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="clientes.csv"')
  @ApiOperation({ summary: 'Exporta clientes filtrados a CSV seguro' })
  async exportar(
    @ZodQuery(listarClientesQuerySchema) query: { pagina?: unknown } & Record<string, unknown>,
  ): Promise<string> {
    const { q, tipoIdentificacion, estado } = query as {
      q?: string;
      tipoIdentificacion?: Cliente['tipoIdentificacion'];
      estado: FiltroEstadoCliente;
    };
    const pagina = await this.listarClientes.ejecutar({
      pagina: 1,
      porPagina: 10_000,
      q,
      tipoIdentificacion,
      activo: estado === 'TODOS' ? undefined : estado === 'ACTIVOS',
    });
    return generarCsvSeguro(
      [
        'Tipo identificación',
        'Identificación',
        'Nombre / Razón social',
        'Correo',
        'Teléfono',
        'Dirección',
        'Activo',
      ],
      pagina.items.map((cliente) => [
        cliente.tipoIdentificacion,
        cliente.identificacion,
        cliente.razonSocial ?? [cliente.nombres, cliente.apellidos].filter(Boolean).join(' '),
        cliente.email,
        cliente.telefono ?? '',
        cliente.direccion ?? '',
        cliente.activo ? 'Sí' : 'No',
      ]),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene la ficha de un cliente con su cuenta (D7)' })
  async obtener(@ZodParam(idUuidParamSchema) params: ParamsId): Promise<ClienteDetalle> {
    const { cliente, cuenta } = await this.obtenerCliente.ejecutar(params.id);
    return this.aDetalle(cliente, cuenta);
  }

  @Patch(':id')
  @Auditar('MODIFICAR', 'Cliente')
  @ApiOperation({ summary: 'Actualiza un cliente' })
  async actualizar(
    @ZodParam(idUuidParamSchema) params: ParamsId,
    @ZodBody(actualizarClienteSchema)
    datos: Parameters<ActualizarClienteUseCase['ejecutar']>[1],
  ) {
    return this.aRespuesta(await this.actualizarCliente.ejecutar(params.id, datos));
  }

  @Post(':id/cuenta')
  @Roles('ADMIN')
  @Auditar('CREAR', 'Usuario')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Crea la cuenta del cliente con una contraseña temporal (ADMIN)',
    description:
      'La contraseña temporal se devuelve una sola vez y se envía al cliente por correo si es posible.',
  })
  async crearCuenta(
    @ZodParam(idUuidParamSchema) params: ParamsId,
    @ZodBody(crearCuentaClienteSchema) datos: Parameters<CrearCuentaClienteUseCase['ejecutar']>[1],
  ) {
    const { usuario, contrasenaTemporal, correoEnviado } = await this.crearCuentaCliente.ejecutar(
      params.id,
      datos,
    );
    return { usuario: this.aUsuario(usuario), contrasenaTemporal, correoEnviado };
  }

  @Post(':id/desactivar')
  @Auditar('DESACTIVAR', 'Cliente')
  @HttpCode(200)
  @ApiOperation({ summary: 'Desactiva un cliente y su cuenta (D6 y D3)' })
  async desactivar(@ZodParam(idUuidParamSchema) params: ParamsId) {
    return this.aRespuesta(await this.cambiarActivoCliente.ejecutar(params.id, false));
  }

  @Post(':id/reactivar')
  @Auditar('REACTIVAR', 'Cliente')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reactiva un cliente y su cuenta (D6 y D3)' })
  async reactivar(@ZodParam(idUuidParamSchema) params: ParamsId) {
    return this.aRespuesta(await this.cambiarActivoCliente.ejecutar(params.id, true));
  }

  @Get(':id/notas')
  @ApiOperation({
    summary: 'Lista las notas internas de un cliente ordenadas de reciente a antigua',
  })
  async listarNotas(@ZodParam(idUuidParamSchema) params: ParamsId): Promise<NotaCliente[]> {
    return this.listarNotasCliente.ejecutar(params.id);
  }

  @Post(':id/notas')
  @Auditar('CREAR', 'Cliente')
  @HttpCode(201)
  @ApiOperation({ summary: 'Registra una nota interna en la ficha del cliente' })
  async crearNota(
    @ZodParam(idUuidParamSchema) params: ParamsId,
    @ZodBody(crearNotaClienteSchema) datos: CrearNotaClienteInput,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<NotaCliente> {
    return this.crearNotaCliente.ejecutar(params.id, actor.id, datos);
  }

  private aRespuesta(cliente: Cliente): ClienteRespuesta {
    return mapearCliente(cliente);
  }

  private aDetalle(cliente: Cliente, cuenta: CuentaDeCliente | null): ClienteDetalle {
    return { ...this.aRespuesta(cliente), cuenta };
  }

  private aUsuario(usuario: Usuario): UsuarioRespuesta {
    return {
      id: usuario.id,
      email: usuario.email,
      nombre: usuario.nombre,
      cargo: usuario.cargo,
      rol: usuario.rol,
      activo: usuario.activo,
      createdAt: usuario.createdAt,
      updatedAt: usuario.updatedAt,
    };
  }
}

@ApiTags('portal-cliente')
@Controller('mi-perfil')
@Roles('CLIENTE')
export class MiPerfilClienteController {
  constructor(
    private readonly obtenerMiPerfil: ObtenerMiPerfilClienteUseCase,
    private readonly actualizarMiContacto: ActualizarMiContactoClienteUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Obtiene los datos de contacto del cliente autenticado' })
  async obtener(@UsuarioActual() usuario: UsuarioAutenticado): Promise<ClienteRespuesta> {
    return mapearCliente(await this.obtenerMiPerfil.ejecutar(usuario.clienteId ?? null));
  }

  @Patch()
  @Auditar('MODIFICAR', 'Cliente')
  @ApiOperation({
    summary: 'Actualiza correo, teléfono y dirección propios del cliente autenticado (RN-07)',
  })
  async actualizar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @ZodBody(actualizarMiContactoClienteSchema) datos: ActualizarMiContactoClienteInput,
  ): Promise<ClienteRespuesta> {
    return mapearCliente(
      await this.actualizarMiContacto.ejecutar(usuario.clienteId ?? null, datos),
    );
  }
}
