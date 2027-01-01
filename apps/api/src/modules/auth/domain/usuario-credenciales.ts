import { POLITICA_DATOS_VERSION, type Rol } from '@oasis/shared';

import { Entity } from '../../../shared-kernel/entity';

export interface PropsUsuarioCredenciales {
  id: string;
  email: string;
  passwordHash: string;
  rol: Rol;
  activo: boolean;
  clienteId?: string | null;
  nombre: string;
  cargo?: string | null;
  /** D2: contraseña temporal pendiente de cambio. */
  debeCambiarContrasena?: boolean;
  /** D4: versión de la política que aceptó; `null` si nunca la aceptó. */
  politicaVersion?: string | null;
  politicaAceptadaEn?: string | null;
  /** HU-52: segundo factor TOTP y códigos de recuperación (hashes argon2). */
  totpActivo?: boolean;
  totpSecreto?: string | null;
  totpCodigosRecuperacion?: string[];
}

/**
 * Vista de Usuario que necesita el módulo de autenticación. `nombre` es la
 * columna `Usuario.nombre`, que ya trae el nombre visible de cada cuenta.
 */
export class UsuarioCredenciales extends Entity<PropsUsuarioCredenciales> {
  private constructor(props: PropsUsuarioCredenciales) {
    super(props);
  }

  static reconstituir(props: PropsUsuarioCredenciales): UsuarioCredenciales {
    return new UsuarioCredenciales(props);
  }

  get email(): string {
    return this.props.email;
  }

  get passwordHash(): string {
    return this.props.passwordHash;
  }

  get rol(): Rol {
    return this.props.rol;
  }

  get activo(): boolean {
    return this.props.activo;
  }

  get clienteId(): string | null {
    return this.props.clienteId ?? null;
  }

  get nombre(): string {
    return this.props.nombre;
  }

  get cargo(): string | null {
    return this.props.cargo ?? null;
  }

  get debeCambiarContrasena(): boolean {
    return this.props.debeCambiarContrasena ?? false;
  }

  get politicaVersion(): string | null {
    return this.props.politicaVersion ?? null;
  }

  get politicaAceptadaEn(): string | null {
    return this.props.politicaAceptadaEn ?? null;
  }

  get totpActivo(): boolean {
    return this.props.totpActivo ?? false;
  }

  get totpSecreto(): string | null {
    return this.props.totpSecreto ?? null;
  }

  get totpCodigosRecuperacion(): string[] {
    return this.props.totpCodigosRecuperacion ?? [];
  }

  /** D4: solo el CLIENTE acepta la política, y solo mientras su versión no sea la vigente. */
  get politicaPendiente(): boolean {
    return this.props.rol === 'CLIENTE' && this.politicaVersion !== POLITICA_DATOS_VERSION;
  }

  puedeIniciarSesion(): boolean {
    return this.props.activo;
  }

  /** D2: la contraseña temporal ya se cambió, así que el claim `dc` deja de emitirse. */
  marcarContrasenaCambiada(): void {
    this.props.debeCambiarContrasena = false;
  }

  /** D4: deja la versión aceptada en la columna vigente del usuario. */
  marcarPoliticaAceptada(version: string, aceptadaEn: string): void {
    this.props.politicaVersion = version;
    this.props.politicaAceptadaEn = aceptadaEn;
  }
}
