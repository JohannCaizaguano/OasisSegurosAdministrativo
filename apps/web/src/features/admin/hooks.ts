import { fechaEnGuayaquil } from '@oasis/shared';
import { useQuery } from '@tanstack/react-query';

import { useAseguradoras } from '@/features/aseguradoras/hooks';
import { useBitacora } from '@/features/auditoria/hooks';
import { usuariosApi } from '@/features/usuarios/api';

/** `aaaa-mm-dd` de hace `dias` días, en aritmética de calendario. */
function haceDias(hoy: string, dias: number): string {
  const [anio, mes, dia] = hoy.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia - dias)).toISOString().slice(0, 10);
}

export interface ResumenAdmin {
  usuarios?: { total: number; activos: number };
  eventosHoy?: number;
  eventosSemana?: number;
  aseguradoras?: number;
}

/** Cifras del encabezado y de las pestañas del hub, con las rutas que el API ya expone. */
export function useResumenAdmin(): ResumenAdmin {
  const hoy = fechaEnGuayaquil(new Date());
  // ponytail: el personal cabe en una página de 100 (el máximo del API); si crece, el API debe
  // devolver el conteo de activos.
  const usuarios = useQuery({
    queryKey: ['usuarios', 'resumen'],
    queryFn: () => usuariosApi.listar(1, 100),
  });
  const deHoy = useBitacora({ page: 1, pageSize: 1, desde: hoy });
  const deLaSemana = useBitacora({ page: 1, pageSize: 1, desde: haceDias(hoy, 6) });
  const aseguradoras = useAseguradoras('', 1);

  return {
    usuarios: usuarios.data
      ? {
          total: usuarios.data.meta.total,
          activos: usuarios.data.data.filter(({ activo }) => activo).length,
        }
      : undefined,
    eventosHoy: deHoy.data?.meta.total,
    eventosSemana: deLaSemana.data?.meta.total,
    aseguradoras: aseguradoras.data?.meta.total,
  };
}
