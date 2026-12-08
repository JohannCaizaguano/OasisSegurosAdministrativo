import { Upload } from 'lucide-react';
import { useState } from 'react';

import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { PanelCliente } from '@/features/dashboard/components/PanelCliente';
import { useAuthStore } from '@/lib/auth-store';

import { ReportarPagoDialog } from '../components/ReportarPagoDialog';

/** `/portal`: el inicio del cliente, con lo urgente en el héroe antes que nada. */
export function PortalInicioPage() {
  const usuario = useAuthStore((estado) => estado.usuario);
  const [reportando, setReportando] = useState(false);

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo={`Hola, ${usuario?.nombre ?? ''}`}
        descripcion="Consulte sus pólizas y el estado de sus pagos."
      >
        <Button type="button" onClick={() => setReportando(true)}>
          <Upload aria-hidden="true" />
          Reportar pago
        </Button>
      </Encabezado>
      <PanelCliente />
      <ReportarPagoDialog abierto={reportando} alCambiarAbierto={setReportando} />
    </div>
  );
}
