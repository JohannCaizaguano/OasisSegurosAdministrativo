import type {
  Cliente as ClienteRespuesta,
  ClienteDetalle,
  CuentaDeCliente,
  FiltroEstadoCliente,
  Usuario as UsuarioRespuesta,
} from '@oasis/shared';
import {
  actualizarClienteSchema,
  crearClienteSchema,
  crearCuentaClienteSchema,
  idUuidParamSchema,
  listarClientesQuerySchema,
} from '@oasis/shared';
import { Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Auditar } from '../../../../common/auditoria/auditar.decorator';
import { Roles } from '../../../../common/auth/decorators';
import { ZodBody, ZodParam, ZodQuery } from '../../../../common/pipes/zod-validation.pipe';
import type { Usuario } from '../../../usuarios/domain/usuario';
import {
  ActualizarClienteUseCase,
  CambiarActivoClienteUseCase,
  CrearClienteUseCase,
  ListarClientesUseCase,
  ObtenerClienteUseCase,
} from '../../application/use-cases/clientes.use-cases';
import { CrearCuentaClienteUseCase } from '../../application/use-cases/crear-cuenta-cliente.use-case';
import type { Cliente } from '../../domain/cliente';

type ParamsId = { id: string };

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

  private aRespuesta(cliente: Cliente): ClienteRespuesta {
    return {
      id: cliente.id,
      tipoIdentificacion: cliente.tipoIdentificacion,
      identificacion: cliente.identificacion,
      nombres: cliente.nombres ?? undefined,
      apellidos: cliente.apellidos ?? undefined,
      razonSocial: cliente.razonSocial ?? undefined,
      email: cliente.email,
      telefono: cliente.telefono ?? undefined,
      activo: cliente.activo,
      tienePolizas: cliente.tienePolizas,
      createdAt: cliente.createdAt,
      updatedAt: cliente.updatedAt,
    };
  }

  private aDetalle(cliente: Cliente, cuenta: CuentaDeCliente | null): ClienteDetalle {
    return { ...this.aRespuesta(cliente), cuenta };
  }

  private aUsuario(usuario: Usuario): UsuarioRespuesta {
    return {
      id: usuario.id,
      email: usuario.email,
      nombre: usuario.nombre,
      rol: usuario.rol,
      activo: usuario.activo,
      createdAt: usuario.createdAt,
      updatedAt: usuario.updatedAt,
    };
  }
}
