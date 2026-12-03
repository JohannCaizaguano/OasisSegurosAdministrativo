import type { Rol } from '@oasis/shared';

export const EMISOR_TOKENS = Symbol('EmisorTokensPort');

/** Lo que viaja en el access token (ADR-016); `dc` y `pp` los leen los guards de D2 y D4. */
export interface PayloadAccess {
  sub: string;
  email: string;
  rol: Rol;
  clienteId?: string | null;
  debeCambiarContrasena?: boolean;
  politicaPendiente?: boolean;
}

/** Familia de rotación: `sid` estable y vencimiento absoluto en segundos desde epoch (ADR-016). */
export interface FamiliaSesion {
  sid: string;
  expiraEn: number;
}

export interface PayloadRefresh {
  sub: string;
  sid: string;
  jti: string;
  expiraEn: number;
}

export interface TokensEmitidos {
  accessToken: string;
  refreshToken: string;
  refreshJti: string;
  familia: FamiliaSesion;
}

export interface EmisorTokensPort {
  /** Sin `familia` abre una nueva; con ella la conserva al rotar. */
  emitir(payload: PayloadAccess, familia?: FamiliaSesion): Promise<TokensEmitidos>;
  verificarRefresh(token: string): Promise<PayloadRefresh | null>;
}
