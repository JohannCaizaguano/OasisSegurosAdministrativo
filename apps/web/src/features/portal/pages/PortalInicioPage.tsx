import { Encabezado } from '@/components/layout/Encabezado';
import { PanelCliente } from '@/features/dashboard/components/PanelCliente';
import { useAuthStore } from '@/lib/auth-store';

/** `/portal`: el inicio del cliente, con lo urgente en el héroe antes que nada. */
export function PortalInicioPage() {
  const usuario = useAuthStore((estado) => estado.usuario);

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo={`Hola, ${usuario?.nombre ?? ''}`}
        descripcion="Consulte sus pólizas y el estado de sus pagos."
      />
      <PanelCliente />
    </div>
  );
}
