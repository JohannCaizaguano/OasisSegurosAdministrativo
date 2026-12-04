export interface Requisito {
  clave: 'largo' | 'mayusculas' | 'numero';
  texto: string;
  cumple: boolean;
}

const ETIQUETAS = ['Sin escribir', 'Débil', 'Aceptable', 'Buena', 'Fuerte'] as const;

/** Desde aquí la contraseña se considera «Fuerte» aunque ya cumpla los tres requisitos. */
const LARGO_FUERTE = 16;

/**
 * Requisitos de DESIGN.md §Mi cuenta, los tres obligatorios en la interfaz. El API solo exige 8
 * caracteres (`contrasenaSchema`): la pantalla es más estricta y el medidor sube con la longitud.
 */
export function evaluarContrasena(valor: string): {
  requisitos: Requisito[];
  nivel: 0 | 1 | 2 | 3 | 4;
  etiqueta: (typeof ETIQUETAS)[number];
} {
  const requisitos: Requisito[] = [
    { clave: 'largo', texto: '12 caracteres o más', cumple: valor.length >= 12 },
    {
      clave: 'mayusculas',
      texto: 'Mayúscula y minúscula',
      cumple: /\p{Lu}/u.test(valor) && /\p{Ll}/u.test(valor),
    },
    { clave: 'numero', texto: 'Un número', cumple: /\d/.test(valor) },
  ];
  const cumplidos = requisitos.filter(({ cumple }) => cumple).length;
  // Sin los 12 caracteres no pasa de «Débil»; con las tres clases, una contraseña larga sube uno más.
  const nivel = (
    valor === ''
      ? 0
      : !requisitos[0]?.cumple
        ? 1
        : cumplidos + (valor.length >= LARGO_FUERTE ? 1 : 0)
  ) as 0 | 1 | 2 | 3 | 4;
  return { requisitos, nivel, etiqueta: ETIQUETAS[nivel] };
}

/** Los requisitos que aún faltan: el formulario no deja cambiar la contraseña hasta cumplirlos. */
export function requisitosPendientes(valor: string): Requisito[] {
  return evaluarContrasena(valor).requisitos.filter(({ cumple }) => !cumple);
}
