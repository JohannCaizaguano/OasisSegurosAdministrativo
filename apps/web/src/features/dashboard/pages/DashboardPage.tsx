import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';

import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/lib/auth-store';

import { PanelCliente } from '../components/PanelCliente';
import { PanelPersonal } from '../components/PanelPersonal';
import { fechaLarga, primerNombre, saludoPorHora } from '../panel';

export function DashboardPage() {
  const usuario = useAuthStore((estado) => estado.usuario);

  if (usuario?.rol === 'CLIENTE') {
    return (
      <div className="grid gap-5">
        <Encabezado
          titulo={`Hola, ${usuario.nombre}`}
          descripcion="Consulte sus pólizas y el estado de sus pagos."
        />
        <PanelCliente />
      </div>
    );
  }

  const ahora = new Date();
  return (
    <div className="grid gap-5">
      <Encabezado
        titulo={`${saludoPorHora(ahora)}, ${primerNombre(usuario?.nombre)}`}
        descripcion={fechaLarga(ahora)}
      >
        <Button asChild>
          <Link viewTransition to="/pagos?nuevo=1">
            <Plus aria-hidden="true" />
            Registrar pago
          </Link>
        </Button>
      </Encabezado>
      <PanelPersonal />
    </div>
  );
}
