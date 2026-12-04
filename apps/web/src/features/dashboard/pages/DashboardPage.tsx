import { Plus } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';

import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/lib/auth-store';

import { PanelPersonal } from '../components/PanelPersonal';
import { fechaLarga, primerNombre, saludoPorHora } from '../panel';

export function DashboardPage() {
  const usuario = useAuthStore((estado) => estado.usuario);

  // D19 de S6: el portal del CLIENTE vive en /portal; esta página es la del personal.
  if (usuario?.rol === 'CLIENTE') {
    return <Navigate to="/portal" replace />;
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
