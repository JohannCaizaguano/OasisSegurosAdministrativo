import { randomInt } from 'node:crypto';
import { createRequire } from 'node:module';
import { Injectable, Optional } from '@nestjs/common';
import type * as OtplibModule from 'otplib';

import type { ServicioTotpPort } from '../../application/ports/servicio-totp.port';

const EMISOR_TOTP = 'Oasis Seguros';
const ALFABETO_RECUPERACION = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CANTIDAD_CODIGOS_POR_DEFECTO = 8;

export type OtplibApi = Pick<typeof OtplibModule, 'generateSecret' | 'generateURI' | 'verifySync'>;

let otplibCache: OtplibApi | null = null;

/**
 * `otplib` v13 depende de `@scure/base` (ESM puro); `createRequire(__filename)` delega en el
 * cargador nativo `require(esm)` de Node 22+ para que funcione en producción y en pruebas e2e.
 */
function cargarOtplib(): OtplibApi {
  if (!otplibCache) {
    const req = createRequire(__filename);
    otplibCache = req('otplib') as OtplibApi;
  }
  return otplibCache;
}

@Injectable()
export class OtplibTotpAdapter implements ServicioTotpPort {
  private readonly obtenerOtplib: () => OtplibApi;

  constructor(@Optional() loader?: () => OtplibApi) {
    this.obtenerOtplib = loader ?? cargarOtplib;
  }

  generarSecreto(): string {
    return this.obtenerOtplib().generateSecret();
  }

  generarUri(email: string, secreto: string): string {
    return this.obtenerOtplib().generateURI({
      issuer: EMISOR_TOTP,
      label: email,
      secret: secreto,
    });
  }

  verificarCodigo(secreto: string, codigo: string): boolean {
    const limpio = codigo.trim();
    if (!/^\d{6}$/.test(limpio)) {
      return false;
    }
    try {
      const resultado = this.obtenerOtplib().verifySync({ secret: secreto, token: limpio });
      return resultado.valid;
    } catch {
      return false;
    }
  }

  generarCodigosRecuperacion(cantidad = CANTIDAD_CODIGOS_POR_DEFECTO): string[] {
    return Array.from({ length: cantidad }, () => {
      const parteA = Array.from(
        { length: 4 },
        () => ALFABETO_RECUPERACION[randomInt(ALFABETO_RECUPERACION.length)],
      ).join('');
      const parteB = Array.from(
        { length: 4 },
        () => ALFABETO_RECUPERACION[randomInt(ALFABETO_RECUPERACION.length)],
      ).join('');
      return `${parteA}-${parteB}`;
    });
  }
}
