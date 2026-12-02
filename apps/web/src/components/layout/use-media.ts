import { useCallback, useSyncExternalStore } from 'react';

/** Si la consulta de medios coincide ahora; se actualiza al cruzar el punto de corte. */
export function useMedia(consulta: string): boolean {
  const suscribir = useCallback(
    (avisar: () => void) => {
      const lista = window.matchMedia(consulta);
      lista.addEventListener('change', avisar);
      return () => lista.removeEventListener('change', avisar);
    },
    [consulta],
  );
  return useSyncExternalStore(suscribir, () => window.matchMedia(consulta).matches);
}

/** Desde 760 px manda el riel; por debajo, la barra inferior y la cabecera compacta. */
export function useEsEscritorio(): boolean {
  return useMedia('(min-width: 760px)');
}
