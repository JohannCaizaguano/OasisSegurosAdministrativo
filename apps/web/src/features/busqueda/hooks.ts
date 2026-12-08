import { useQuery } from '@tanstack/react-query';

import { busquedaApi } from './api';

export function useBusquedaGlobal(q: string) {
  return useQuery({
    queryKey: ['busqueda', q],
    queryFn: () => busquedaApi.buscar(q),
    enabled: q.length > 0,
    placeholderData: (anterior) => anterior,
    staleTime: 30_000,
  });
}
