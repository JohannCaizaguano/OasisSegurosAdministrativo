import { ShieldCheck } from 'lucide-react';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { Encabezado } from '@/components/layout/Encabezado';
import { Skeleton } from '@/components/ui/skeleton';

import { TarjetaPolizaPortal } from '../components/TarjetaPolizaPortal';
import { useMisPolizasPortal } from '../hooks';

/** `/portal/polizas`: la cartera del cliente, una tarjeta por póliza. */
export function PortalPolizasPage() {
  const consulta = useMisPolizasPortal();
  const polizas = consulta.data?.data ?? [];

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Mis pólizas"
        descripcion="El saldo, el avance de sus pagos y la próxima cuota de cada póliza."
      />

      {consulta.isLoading ? (
        <div className="grid gap-3" aria-hidden="true">
          <Skeleton className="h-52 w-full rounded-lg" />
          <Skeleton className="h-52 w-full rounded-lg" />
        </div>
      ) : consulta.isError ? (
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : polizas.length === 0 ? (
        <AvisoVacio
          icono={ShieldCheck}
          descripcion="Cuando Oasis Seguros registre una póliza a su nombre, aparecerá aquí."
        >
          Aún no tiene pólizas registradas
        </AvisoVacio>
      ) : (
        <ul aria-label="Mis pólizas" className="m-0 grid list-none gap-3 p-0">
          {polizas.map((poliza) => (
            <TarjetaPolizaPortal key={poliza.id} poliza={poliza} />
          ))}
        </ul>
      )}
    </div>
  );
}
