import { ShieldCheck, Upload } from 'lucide-react';
import { useState } from 'react';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { Encabezado } from '@/components/layout/Encabezado';
import { Paginacion } from '@/components/Paginacion';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

import { ReportarPagoDialog } from '../components/ReportarPagoDialog';
import { TarjetaPolizaPortal } from '../components/TarjetaPolizaPortal';
import { useMisPolizasPortal } from '../hooks';

const PAGE_SIZE = 8;

/** `/portal/polizas`: la cartera del cliente, una tarjeta por póliza. */
export function PortalPolizasPage() {
  const [pagina, setPagina] = useState(1);
  const [reportando, setReportando] = useState(false);
  const consulta = useMisPolizasPortal(pagina);
  const polizas = consulta.data?.data ?? [];
  const total = consulta.data?.meta.total ?? 0;

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Mis pólizas"
        descripcion="El saldo, el avance de sus pagos y la próxima cuota de cada póliza."
      >
        <Button type="button" onClick={() => setReportando(true)}>
          <Upload aria-hidden="true" />
          Reportar pago
        </Button>
      </Encabezado>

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
        <div className="grid gap-4">
          <ul aria-label="Mis pólizas" className="m-0 grid list-none gap-3 p-0">
            {polizas.map((poliza) => (
              <TarjetaPolizaPortal key={poliza.id} poliza={poliza} />
            ))}
          </ul>
          <Paginacion
            pagina={pagina}
            pageSize={PAGE_SIZE}
            total={total}
            cargando={consulta.isFetching}
            alCambiar={setPagina}
          />
        </div>
      )}
      <ReportarPagoDialog abierto={reportando} alCambiarAbierto={setReportando} />
    </div>
  );
}
