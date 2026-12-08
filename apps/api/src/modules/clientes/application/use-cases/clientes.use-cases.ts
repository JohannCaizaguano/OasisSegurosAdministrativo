import type {
  ActualizarMiContactoClienteInput,
  CrearNotaClienteInput,
  CuentaDeCliente,
  NotaCliente,
} from '@oasis/shared';
import { normalizarIdentificacion, validarIdentificacion } from '@oasis/shared';

import {
  ConflictoError,
  NoEncontradoError,
  ReglaNegocioError,
  ValidacionError,
} from '../../../../shared-kernel/domain-error';
import type { AlmacenSesionesPort } from '../../../auth/application/ports/almacen-sesiones.port';
import { esIdentificacionAnonima } from '../../../titulares/domain/anonimizacion';
import type { UsuariosRepositoryPort } from '../../../usuarios/application/ports/usuarios.repository.port';
import type { Cliente } from '../../domain/cliente';
import { estadoDeCuenta } from '../../domain/cuenta';
import type { ClientesRepositoryPort, DatosCrearCliente } from '../ports/clientes.repository.port';

export class CrearClienteUseCase {
  constructor(private readonly clientes: ClientesRepositoryPort) {}

  async ejecutar(datos: DatosCrearCliente): Promise<Cliente> {
    const duplicada = await this.clientes.existeIdentificacion(datos.identificacion);
    if (duplicada) {
      throw new ConflictoError('Ya existe un cliente con esa identificación', {
        campo: 'identificacion',
        motivo: 'IDENTIFICACION_DUPLICADA',
      });
    }
    return this.clientes.crear(datos);
  }
}

export class ListarClientesUseCase {
  constructor(private readonly clientes: ClientesRepositoryPort) {}

  ejecutar(filtros: {
    q?: string;
    tipoIdentificacion?: DatosCrearCliente['tipoIdentificacion'];
    activo?: boolean;
    pagina: number;
    porPagina: number;
  }) {
    return this.clientes.listar(filtros);
  }
}

/** D7 de S6: la ficha suma la cuenta del cliente, o `null` si todavía no tiene. */
export interface DetalleCliente {
  cliente: Cliente;
  cuenta: CuentaDeCliente | null;
}

export class ObtenerClienteUseCase {
  constructor(
    private readonly clientes: ClientesRepositoryPort,
    private readonly usuarios: UsuariosRepositoryPort,
  ) {}

  async ejecutar(id: string): Promise<DetalleCliente> {
    const cliente = await this.clientes.buscarPorId(id);
    if (!cliente) {
      throw new NoEncontradoError('Cliente', id);
    }
    const usuario = await this.usuarios.buscarPorClienteId(id);
    return {
      cliente,
      cuenta: usuario ? { estado: estadoDeCuenta(usuario), email: usuario.email } : null,
    };
  }
}

export class ActualizarClienteUseCase {
  constructor(private readonly clientes: ClientesRepositoryPort) {}

  async ejecutar(id: string, datos: Partial<DatosCrearCliente>): Promise<Cliente> {
    const existente = await this.clientes.buscarPorId(id);
    if (!existente) {
      throw new NoEncontradoError('Cliente', id);
    }

    // Si llega un solo campo, la combinación se valida contra el valor guardado (RN-11).
    let datosFinales = datos;
    if (datos.tipoIdentificacion !== undefined || datos.identificacion !== undefined) {
      const tipo = datos.tipoIdentificacion ?? existente.tipoIdentificacion;
      const identificacion = normalizarIdentificacion(
        tipo,
        datos.identificacion ?? existente.identificacion,
      );

      // D5: la identificación es la del recibo; con pólizas no se puede cambiar.
      if (
        existente.tienePolizas &&
        (tipo !== existente.tipoIdentificacion || identificacion !== existente.identificacion)
      ) {
        throw new ReglaNegocioError(
          'La identificación no se puede modificar porque el cliente tiene pólizas',
          { campo: 'identificacion', motivo: 'IDENTIFICACION_CON_POLIZAS' },
        );
      }

      const mensaje = validarIdentificacion(tipo, identificacion);
      if (mensaje) {
        throw new ValidacionError(mensaje, [{ path: ['identificacion'], message: mensaje }]);
      }
      datosFinales = { ...datos, tipoIdentificacion: tipo, identificacion };
    }

    if (datosFinales.identificacion && datosFinales.identificacion !== existente.identificacion) {
      const duplicada = await this.clientes.existeIdentificacion(datosFinales.identificacion, id);
      if (duplicada) {
        throw new ConflictoError('Ya existe un cliente con esa identificación', {
          campo: 'identificacion',
          motivo: 'IDENTIFICACION_DUPLICADA',
        });
      }
    }

    return this.clientes.actualizar(id, datosFinales);
  }
}

/**
 * Desactivar y reactivar (D3 de S6): idempotente y sin borrar nada. La cuenta del cliente sigue a
 * su ficha: al desactivarlo se desactiva y se cierran sus sesiones; al reactivarlo vuelve a estar
 * activa, con las sesiones ya cerradas.
 */
export class CambiarActivoClienteUseCase {
  constructor(
    private readonly clientes: ClientesRepositoryPort,
    private readonly usuarios: UsuariosRepositoryPort,
    private readonly sesiones: AlmacenSesionesPort,
  ) {}

  async ejecutar(id: string, activo: boolean): Promise<Cliente> {
    const existente = await this.clientes.buscarPorId(id);
    if (!existente) {
      throw new NoEncontradoError('Cliente', id);
    }
    // La anonimización (HU-53) no se deshace: reactivarlo dejaría una cuenta sin titular.
    if (activo && esIdentificacionAnonima(existente.identificacion)) {
      throw new ReglaNegocioError('Un cliente anonimizado no puede reactivarse', {
        campo: 'activo',
        motivo: 'CLIENTE_ANONIMIZADO',
      });
    }
    const cliente = await this.clientes.actualizar(id, { activo });
    const usuarioId = await this.usuarios.cambiarActivoDeCliente(id, activo);
    if (!activo && usuarioId) {
      // Idempotente a propósito: reintentar tras un 502 de Redis vuelve a cerrar las sesiones.
      await this.sesiones.cerrarTodas(usuarioId);
    }
    return cliente;
  }
}

export class ListarNotasClienteUseCase {
  constructor(private readonly clientes: ClientesRepositoryPort) {}

  async ejecutar(clienteId: string): Promise<NotaCliente[]> {
    const cliente = await this.clientes.buscarPorId(clienteId);
    if (!cliente) {
      throw new NoEncontradoError('Cliente', clienteId);
    }
    return this.clientes.listarNotas(clienteId);
  }
}

export class CrearNotaClienteUseCase {
  constructor(private readonly clientes: ClientesRepositoryPort) {}

  async ejecutar(
    clienteId: string,
    creadoPorId: string,
    datos: CrearNotaClienteInput,
  ): Promise<NotaCliente> {
    const cliente = await this.clientes.buscarPorId(clienteId);
    if (!cliente) {
      throw new NoEncontradoError('Cliente', clienteId);
    }
    return this.clientes.crearNota({
      clienteId,
      creadoPorId,
      contenido: datos.contenido.trim(),
    });
  }
}

export class ObtenerMiPerfilClienteUseCase {
  constructor(private readonly clientes: ClientesRepositoryPort) {}

  async ejecutar(clienteId: string | null): Promise<Cliente> {
    if (!clienteId) {
      throw new NoEncontradoError('Cliente', 'sin-cliente');
    }
    const cliente = await this.clientes.buscarPorId(clienteId);
    if (!cliente) {
      throw new NoEncontradoError('Cliente', clienteId);
    }
    return cliente;
  }
}

export class ActualizarMiContactoClienteUseCase {
  constructor(private readonly clientes: ClientesRepositoryPort) {}

  async ejecutar(
    clienteId: string | null,
    datos: ActualizarMiContactoClienteInput,
  ): Promise<Cliente> {
    if (!clienteId) {
      throw new NoEncontradoError('Cliente', 'sin-cliente');
    }
    const existente = await this.clientes.buscarPorId(clienteId);
    if (!existente) {
      throw new NoEncontradoError('Cliente', clienteId);
    }
    const direccion =
      datos.direccion === undefined
        ? undefined
        : datos.direccion?.trim()
          ? datos.direccion.trim()
          : null;
    return this.clientes.actualizar(clienteId, {
      email: datos.email.trim().toLowerCase(),
      telefono: datos.telefono.trim(),
      ...(direccion !== undefined ? { direccion } : {}),
    });
  }
}
