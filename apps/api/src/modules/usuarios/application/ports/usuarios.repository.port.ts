import type {
  CuentaClienteItem,
  DireccionOrden,
  OrdenarUsuariosPor,
  RolPersonal,
} from '@oasis/shared';

import type { Usuario } from '../../domain/usuario';

export const USUARIOS_REPOSITORY = Symbol('UsuariosRepositoryPort');

export interface FiltrosUsuarios {
  pagina: number;
  porPagina: number;
  ordenarPor?: OrdenarUsuariosPor;
  direccion?: DireccionOrden;
}

export interface PaginaUsuarios {
  items: Usuario[];
  total: number;
}

export interface FiltrosCuentasCliente {
  pagina: number;
  porPagina: number;
  q?: string;
  activo?: boolean;
  ordenarPor?: OrdenarUsuariosPor;
  direccion?: DireccionOrden;
}

export interface PaginaCuentasCliente {
  items: CuentaClienteItem[];
  total: number;
}

export interface DatosCrearUsuario {
  email: string;
  nombre: string;
  cargo?: string | null;
  rol: RolPersonal;
  passwordHash: string;
  /** D2: la cuenta nace con una contraseña temporal pendiente de cambio. */
  debeCambiarContrasena?: boolean;
}

/** HU-05 (D1): la cuenta de un cliente es siempre CLIENTE y va vinculada a su ficha. */
export interface DatosCuentaCliente {
  email: string;
  nombre: string;
  clienteId: string;
  passwordHash: string;
}

export interface DatosActualizarUsuario {
  nombre?: string;
  email?: string;
  cargo?: string | null;
  rol?: RolPersonal;
}

export interface UsuariosRepositoryPort {
  listar(filtros: FiltrosUsuarios): Promise<PaginaUsuarios>;
  /** HU-60: listado paginado de cuentas CLIENTE con datos de la ficha asociada. */
  listarCuentasCliente(filtros: FiltrosCuentasCliente): Promise<PaginaCuentasCliente>;
  crear(datos: DatosCrearUsuario): Promise<Usuario>;
  /** Crea la cuenta CLIENTE de un cliente; el correo y el vínculo ya son únicos en la base. */
  crearCuentaCliente(datos: DatosCuentaCliente): Promise<Usuario>;
  /** Solo cuentas del personal: una CLIENTE devuelve null (D7). */
  buscarPorId(id: string): Promise<Usuario | null>;
  /** Solo cuentas CLIENTE (HU-60): una cuenta de personal devuelve null. */
  buscarCuentaClientePorId(id: string): Promise<CuentaClienteItem | null>;
  /** Cuenta del cliente de esa ficha (HU-05), sea cual sea su estado. */
  buscarPorClienteId(clienteId: string): Promise<Usuario | null>;
  existeCorreo(email: string): Promise<boolean>;
  actualizar(id: string, datos: DatosActualizarUsuario): Promise<Usuario>;
  cambiarActivo(id: string, activo: boolean): Promise<Usuario>;
  cambiarHash(id: string, passwordHash: string, debeCambiarContrasena?: boolean): Promise<Usuario>;
  /**
   * D3 de S6: activa o desactiva la cuenta del cliente en la misma operación que su ficha.
   * Devuelve el `usuarioId` afectado, o `null` si el cliente no tiene cuenta.
   */
  cambiarActivoDeCliente(clienteId: string, activo: boolean): Promise<string | null>;
  /**
   * Cambia el rol y/o el estado en una transacción que impide dejar el sistema sin ADMIN activo
   * (D9); devuelve `ultimo-admin` sin escribir cuando la operación lo dejaría sin administrador.
   */
  actualizarSiNoEsUltimoAdmin(
    id: string,
    datos: DatosActualizarUsuario & { activo?: boolean },
  ): Promise<'ok' | 'ultimo-admin'>;
}
