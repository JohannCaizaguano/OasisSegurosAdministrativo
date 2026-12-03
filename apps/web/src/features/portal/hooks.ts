import { useQuery } from '@tanstack/react-query';

import { portalApi } from './api';

export function useMisPolizasPortal() {
  return useQuery({
    queryKey: ['portal', 'polizas'],
    queryFn: () => portalApi.polizas(),
  });
}

export function useMiPolizaPortal(id: string | undefined) {
  return useQuery({
    queryKey: ['portal', 'poliza', id],
    queryFn: () => portalApi.poliza(id as string),
    enabled: !!id,
  });
}

export function useMisRecibosPortal(pagina: number) {
  return useQuery({
    queryKey: ['portal', 'recibos', pagina],
    queryFn: () => portalApi.recibos(pagina),
    placeholderData: (anterior) => anterior,
  });
}
