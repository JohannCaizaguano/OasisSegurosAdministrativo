import type { Rol } from '@oasis/shared';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

import { Skeleton } from '@/components/ui/skeleton';
import { useSesionActual } from '@/features/auth/hooks';
import { useAuthStore } from '@/lib/auth-store';

interface Props {
  roles?: Rol[];
}

/** D2 y D4 de S6: primero la contraseña temporal y después la política. */
const RUTA_CONTRASENA = '/cambiar-contrasena';
const RUTA_POLITICA = '/politica';

function Cargando() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center p-6">
      <span className="sr-only">Cargando su sesión…</span>
      <Skeleton className="h-8 w-44" />
    </div>
  );
}

/**
 * Exige sesión activa y, opcionalmente, uno de los roles indicados. Mientras la cuenta tenga
 * pendiente el cambio de contraseña o la aceptación de la política, cualquier otra ruta se
 * redirige a la que toca; el API responde 403 igualmente, esto es solo la guía.
 */
export function RutaProtegida({ roles }: Props) {
  const { autenticado, usuario } = useAuthStore();
  const ubicacion = useLocation();
  const sesion = useSesionActual(autenticado);

  if (!autenticado || !usuario) {
    return <Navigate to="/login" state={{ desde: ubicacion }} replace />;
  }

  if (sesion.isPending) {
    return <Cargando />;
  }

  const pendienteContrasena = sesion.data?.debeCambiarContrasena === true;
  const pendientePolitica = sesion.data?.politicaPendiente === true && !pendienteContrasena;

  if (pendienteContrasena && ubicacion.pathname !== RUTA_CONTRASENA) {
    return <Navigate to={RUTA_CONTRASENA} replace />;
  }

  if (pendientePolitica && ubicacion.pathname !== RUTA_POLITICA) {
    return <Navigate to={RUTA_POLITICA} replace />;
  }

  if (roles && roles.length > 0 && !roles.includes(usuario.rol)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
