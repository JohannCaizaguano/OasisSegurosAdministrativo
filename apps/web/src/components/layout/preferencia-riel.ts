import { useState } from 'react';

import { useMedia } from './use-media';

const CLAVE = 'oasis:riel-contraido';

/** Sin elección guardada, el riel se contrae bajo 1280 px; la elección del usuario manda. */
export function rielContraido(guardado: string | null, amplio: boolean): boolean {
  if (guardado === '1' || guardado === '0') {
    return guardado === '1';
  }
  return !amplio;
}

function leer(): string | null {
  try {
    return localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
}

/** Estado del riel de escritorio: contraído (92 px) o expandido (248 px). */
export function useRielContraido() {
  const amplio = useMedia('(min-width: 1280px)');
  const [guardado, setGuardado] = useState(leer);
  const contraido = rielContraido(guardado, amplio);

  function alternar() {
    const nuevo = contraido ? '0' : '1';
    try {
      localStorage.setItem(CLAVE, nuevo);
    } catch {
      // Sin almacenamiento (modo privado estricto) la elección vale solo mientras dure la página.
    }
    setGuardado(nuevo);
  }

  return { contraido, alternar };
}
