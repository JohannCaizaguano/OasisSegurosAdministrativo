import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import * as languageCommon from '@zxcvbn-ts/language-common';
import * as languageEsEs from '@zxcvbn-ts/language-es-es';
import type { Rol } from '@oasis/shared';

import { ReglaNegocioError } from '../../../shared-kernel/domain-error';

export const LONGITUD_MINIMA_CONTRASENA_PERSONAL = 12;
export const PUNTAJE_MINIMO_CONTRASENA_PERSONAL = 3;

export type CampoContrasena = 'nuevaContrasena' | 'contrasena';

let instanciaZxcvbn: ZxcvbnFactory | null = null;

function obtenerZxcvbn(): ZxcvbnFactory {
  if (!instanciaZxcvbn) {
    instanciaZxcvbn = new ZxcvbnFactory({
      translations: languageEsEs.translations,
      graphs: languageCommon.adjacencyGraphs,
      dictionary: {
        ...languageCommon.dictionary,
        ...languageEsEs.dictionary,
      },
    });
  }
  return instanciaZxcvbn;
}

export function esRolPersonal(rol: Rol): boolean {
  return rol === 'ADMIN' || rol === 'OPERADOR';
}

/**
 * HU-52: valida la fortaleza de las contraseñas del personal (ADMIN y OPERADOR) con `zxcvbn-ts`
 * y diccionario español. Exige mínimo 12 caracteres y `score >= 3`.
 */
export class ValidadorContrasenaFuerte {
  evaluarPuntaje(contrasena: string, userInputs: string[] = []): number {
    const entradas = new Set<string>();
    for (const valor of userInputs) {
      const limpio = valor.trim();
      if (limpio.length === 0) {
        continue;
      }
      entradas.add(limpio);
      const sinEspacios = limpio.replace(/\s+/g, '');
      if (sinEspacios.length >= 3) {
        entradas.add(sinEspacios);
      }
      for (const parte of limpio.split(/[\s@._-]+/)) {
        if (parte.length >= 3) {
          entradas.add(parte);
        }
      }
    }
    return obtenerZxcvbn().check(contrasena, [...entradas]).score;
  }

  validar(
    contrasena: string,
    userInputs: string[] = [],
    campo: CampoContrasena = 'nuevaContrasena',
  ): void {
    if (contrasena.length < LONGITUD_MINIMA_CONTRASENA_PERSONAL) {
      throw new ReglaNegocioError(
        `La contraseña del personal debe tener al menos ${LONGITUD_MINIMA_CONTRASENA_PERSONAL} caracteres`,
        { campo, motivo: 'CONTRASENA_DEBIL' },
      );
    }

    const score = this.evaluarPuntaje(contrasena, userInputs);
    if (score < PUNTAJE_MINIMO_CONTRASENA_PERSONAL) {
      throw new ReglaNegocioError(
        'La contraseña es demasiado fácil de adivinar; combine palabras poco comunes, números y símbolos',
        { campo, motivo: 'CONTRASENA_DEBIL' },
      );
    }
  }
}
