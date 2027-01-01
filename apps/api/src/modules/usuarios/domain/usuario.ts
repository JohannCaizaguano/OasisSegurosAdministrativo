import type { Rol } from '@oasis/shared';

import { Entity } from '../../../shared-kernel/entity';

export interface PropsUsuario {
  id: string;
  email: string;
  nombre: string;
  cargo?: string | null;
  rol: Rol;
  activo: boolean;
  clienteId: string | null;
  /** D2 de S6: la cuenta nace con una contraseña temporal por cambiar. */
  debeCambiarContrasena?: boolean;
  /** HU-62: fecha/hora del último inicio de sesión exitoso, o null si nunca ingresó. */
  ultimoIngresoEn?: string | null;
  createdAt: string;
  updatedAt: string;
}

export class Usuario extends Entity<PropsUsuario> {
  private constructor(props: PropsUsuario) {
    super(props);
  }

  static reconstituir(props: PropsUsuario): Usuario {
    return new Usuario(props);
  }

  get email(): string {
    return this.props.email;
  }

  get nombre(): string {
    return this.props.nombre;
  }

  get cargo(): string | null {
    return this.props.cargo ?? null;
  }

  get rol(): Rol {
    return this.props.rol;
  }

  get activo(): boolean {
    return this.props.activo;
  }

  get clienteId(): string | null {
    return this.props.clienteId;
  }

  get debeCambiarContrasena(): boolean {
    return this.props.debeCambiarContrasena ?? false;
  }

  get ultimoIngresoEn(): string | null {
    return this.props.ultimoIngresoEn ?? null;
  }

  get createdAt(): string {
    return this.props.createdAt;
  }

  get updatedAt(): string {
    return this.props.updatedAt;
  }
}
