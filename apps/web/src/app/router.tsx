import {
  createBrowserRouter,
  Link,
  Navigate,
  Outlet,
  useLocation,
  type RouteObject,
} from 'react-router-dom';
import { House, ShieldCheck } from 'lucide-react';

import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage';
import { useAuthStore } from '@/lib/auth-store';

import { RutaProtegida } from './Guards';
import { PaginaSistema } from './PaginaSistema';

/** Redirige al inicio a los usuarios ya autenticados que visitan /login. */
function SoloInvitados() {
  const autenticado = useAuthStore((estado) => estado.autenticado);
  const ubicacion = useLocation();
  // Vuelve a la página que pidió sesión (D19): desde aquí pasan tanto el login como la restauración.
  const desde = (ubicacion.state as { desde?: { pathname?: string } } | null)?.desde?.pathname;
  return autenticado ? <Navigate to={desde ?? '/'} replace /> : <Outlet />;
}

function NoEncontrado() {
  return (
    <PaginaSistema
      cifra="404"
      titulo="Página no encontrada"
      frase="La dirección solicitada no corresponde a ninguna sección de Oasis Seguros. Revise el enlace o vuelva al inicio."
    >
      <Button asChild>
        <Link viewTransition to="/">
          <House aria-hidden="true" />
          Ir al inicio
        </Link>
      </Button>
      <Button asChild variant="secondary">
        <Link viewTransition to="/recibos/verificar">
          <ShieldCheck aria-hidden="true" />
          Verificar un recibo
        </Link>
      </Button>
    </PaginaSistema>
  );
}

/*
 * Cada página fuera del inicio y el login es su propio fragmento (`lazy`): el navegador descarga
 * y evalúa solo lo que abre. El router espera el fragmento antes de cambiar de vista, así que la
 * transición no pasa por un estado vacío.
 */
export const rutas: RouteObject[] = [
  {
    element: <SoloInvitados />,
    children: [{ path: '/login', element: <LoginPage /> }],
  },
  {
    element: <RutaProtegida />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/', element: <DashboardPage /> },
          {
            // HU-28 (D3): el cliente verifica sus propios recibos; el API decide qué ve.
            element: <RutaProtegida roles={['ADMIN', 'OPERADOR', 'CLIENTE']} />,
            children: [
              {
                path: '/recibos/verificar',
                lazy: () =>
                  import('@/features/verificacion/pages/VerificacionPage').then((m) => ({
                    Component: m.VerificacionPage,
                  })),
              },
              {
                path: '/recibos/verificar/:codigo',
                lazy: () =>
                  import('@/features/verificacion/pages/VerificacionPage').then((m) => ({
                    Component: m.VerificacionPage,
                  })),
              },
            ],
          },
          {
            element: <RutaProtegida roles={['ADMIN', 'OPERADOR']} />,
            children: [
              {
                path: '/pagos',
                lazy: () =>
                  import('@/features/pagos/pages/PagosPage').then((m) => ({
                    Component: m.PagosPage,
                  })),
              },
              {
                path: '/cartera',
                lazy: () =>
                  import('@/features/cartera/pages/CarteraPage').then((m) => ({
                    Component: m.CarteraPage,
                  })),
              },
              {
                path: '/recibos',
                lazy: () =>
                  import('@/features/recibos/pages/RecibosPage').then((m) => ({
                    Component: m.RecibosPage,
                  })),
              },
              {
                path: '/recibos/:id',
                lazy: () =>
                  import('@/features/recibos/pages/ReciboDetallePage').then((m) => ({
                    Component: m.ReciboDetallePage,
                  })),
              },
              {
                path: '/recibos/:id/imprimir',
                lazy: () =>
                  import('@/features/recibos/pages/ReciboImprimiblePage').then((m) => ({
                    Component: m.ReciboImprimiblePage,
                  })),
              },
              {
                path: '/clientes',
                lazy: () =>
                  import('@/features/clientes/pages/ClientesPage').then((m) => ({
                    Component: m.ClientesPage,
                  })),
              },
              {
                path: '/clientes/:id',
                lazy: () =>
                  import('@/features/clientes/pages/ClienteDetallePage').then((m) => ({
                    Component: m.ClienteDetallePage,
                  })),
              },
              {
                path: '/polizas',
                lazy: () =>
                  import('@/features/polizas/pages/PolizasPage').then((m) => ({
                    Component: m.PolizasPage,
                  })),
              },
              {
                path: '/polizas/:id',
                lazy: () =>
                  import('@/features/polizas/pages/PolizaDetallePage').then((m) => ({
                    Component: m.PolizaDetallePage,
                  })),
              },
              {
                path: '/aseguradoras',
                lazy: () =>
                  import('@/features/aseguradoras/pages/AseguradorasPage').then((m) => ({
                    Component: m.AseguradorasPage,
                  })),
              },
            ],
          },
          {
            element: <RutaProtegida roles={['CLIENTE']} />,
            children: [
              {
                path: '/portal/recibos/:id',
                lazy: () =>
                  import('@/features/recibos/pages/ReciboImprimiblePage').then((m) => ({
                    Component: m.ReciboImprimiblePage,
                  })),
              },
            ],
          },
          {
            element: <RutaProtegida roles={['ADMIN']} />,
            children: [
              // D2: el hub reúne Usuarios, Bitácora y Aseguradoras; las rutas viejas siguen vivas
              // hasta D4.
              {
                path: '/admin',
                lazy: () =>
                  import('@/features/admin/pages/AdminPage').then((m) => ({
                    Component: m.AdminPage,
                  })),
              },
              {
                path: '/bitacora',
                lazy: () =>
                  import('@/features/auditoria/pages/BitacoraPage').then((m) => ({
                    Component: m.BitacoraPage,
                  })),
              },
              {
                path: '/usuarios',
                lazy: () =>
                  import('@/features/usuarios/pages/UsuariosPage').then((m) => ({
                    Component: m.UsuariosPage,
                  })),
              },
            ],
          },
          {
            path: '/cuenta/contrasena',
            lazy: () =>
              import('@/features/auth/pages/CambiarContrasenaPage').then((m) => ({
                Component: m.CambiarContrasenaPage,
              })),
          },
        ],
      },
    ],
  },
  { path: '*', element: <NoEncontrado /> },
];

export const router = createBrowserRouter(rutas);
