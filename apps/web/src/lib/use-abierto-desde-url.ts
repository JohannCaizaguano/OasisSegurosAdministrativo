import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Estado de apertura de un formulario que un enlace puede pedir con `?nuevo=1` (Inicio, accesos
 * rápidos del buscador). El parámetro se consume al montar: recargar no vuelve a abrirlo.
 */
export function useAbiertoDesdeUrl(): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [params, setParams] = useSearchParams();
  const [abierto, setAbierto] = useState(() => params.get('nuevo') === '1');

  useEffect(() => {
    if (!params.has('nuevo')) {
      return;
    }
    setParams(
      (actuales) => {
        const siguientes = new URLSearchParams(actuales);
        siguientes.delete('nuevo');
        return siguientes;
      },
      { replace: true },
    );
  }, [params, setParams]);

  return [abierto, setAbierto];
}
