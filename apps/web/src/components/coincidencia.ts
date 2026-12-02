export interface Tramo {
  texto: string;
  coincide: boolean;
}

/** Cada letra latina precompuesta pierde su tilde sin cambiar de largo: los índices se conservan. */
function plegar(texto: string): string {
  return Array.from(texto, (letra) => letra.normalize('NFD').charAt(0).toLowerCase()).join('');
}

/** Parte `texto` en tramos según la primera aparición de `busqueda`, sin tildes ni mayúsculas. */
export function partirCoincidencia(texto: string, busqueda: string): Tramo[] {
  const aguja = plegar(busqueda.trim());
  const inicio = aguja ? plegar(texto).indexOf(aguja) : -1;
  if (inicio < 0) {
    return [{ texto, coincide: false }];
  }
  const fin = inicio + aguja.length;
  return [
    { texto: texto.slice(0, inicio), coincide: false },
    { texto: texto.slice(inicio, fin), coincide: true },
    { texto: texto.slice(fin), coincide: false },
  ].filter((tramo) => tramo.texto.length > 0);
}
