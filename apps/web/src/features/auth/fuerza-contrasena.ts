export interface Requisito {
  clave: 'minimo' | 'largo' | 'mayusculas' | 'numero';
  texto: string;
  cumple: boolean;
}

const ETIQUETAS = ['Sin escribir', 'Débil', 'Aceptable', 'Buena', 'Fuerte'] as const;

/**
 * Requisitos marcados en vivo (DESIGN.md §Mi cuenta). El API solo exige 8 caracteres
 * (`contrasenaSchema`); los demás son recomendaciones que suben el nivel del medidor.
 */
export function evaluarContrasena(valor: string): {
  requisitos: Requisito[];
  nivel: 0 | 1 | 2 | 3 | 4;
  etiqueta: (typeof ETIQUETAS)[number];
} {
  const requisitos: Requisito[] = [
    { clave: 'minimo', texto: 'Al menos 8 caracteres (obligatorio)', cumple: valor.length >= 8 },
    { clave: 'largo', texto: '12 caracteres o más', cumple: valor.length >= 12 },
    {
      clave: 'mayusculas',
      texto: 'Mayúscula y minúscula',
      cumple: /\p{Lu}/u.test(valor) && /\p{Ll}/u.test(valor),
    },
    { clave: 'numero', texto: 'Un número', cumple: /\d/.test(valor) },
  ];
  const cumplidos = requisitos.filter(({ cumple }) => cumple).length;
  // Sin el mínimo, la contraseña no se acepta: por muchos requisitos que cumpla, es débil.
  const nivel = (valor === '' ? 0 : requisitos[0]?.cumple ? cumplidos : 1) as 0 | 1 | 2 | 3 | 4;
  return { requisitos, nivel, etiqueta: ETIQUETAS[nivel] };
}
