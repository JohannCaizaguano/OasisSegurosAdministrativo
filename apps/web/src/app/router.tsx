import {
  createBrowserRouter,
  Link,
  Navigate,
  Outlet,
  useLocation,
  type RouteObject,
} from 'react-router-dom';
import { House, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { LoginPage } from '@/features/auth/pages/LoginPage';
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
  // HU-31: rutas públicas de recuperación y restablecimiento de contraseña por correo.
  {
    path: '/recuperar',
    lazy: () =>
      import('@/features/auth/pages/RecuperarContrasenaPage').then((m) => ({
        Component: m.RecuperarContrasenaPage,
      })),
  },
  {
    path: '/restablecer',
    lazy: () =>
      import('@/features/auth/pages/RestablecerPage').then((m) => ({
        Component: m.RestablecerPage,
      })),
  },
  {
    element: <RutaProtegida />,
    children: [
      // D2 y D4 de S6: los dos pasos obligatorios de la cuenta van sin riel ni barra inferior, para
      // que no haya otra salida que completarlos.
      {
        path: '/cambiar-contrasena',
        lazy: () =>
          import('@/features/auth/pages/CambiarContrasenaObligatorioPage').then((m) => ({
            Component: m.CambiarContrasenaObligatorioPage,
          })),
      },
      {
        path: '/politica',
        lazy: () =>
          import('@/features/politica/pages/PoliticaPage').then((m) => ({
            Component: m.PoliticaPage,
          })),
      },
      {
        // El ingreso solo descarga el login: el layout y el inicio llegan tras autenticarse.
        lazy: () =>
          import('@/components/layout/AppLayout').then((m) => ({ Component: m.AppLayout })),
        children: [
          {
            path: '/',
            lazy: () =>
              import('@/features/dashboard/pages/DashboardPage').then((m) => ({
                Component: m.DashboardPage,
              })),
          },
          {
            // HU-28 (D3): el cliente verifica sus propios recibos; el API decide qué ve.
            element: <RutaProtegida roles={['ADMIN', 'OPERADOR', 'CLIENTE']} />,
            children: [
              {
                // D4: el verificador vive arriba de Recibos; la dirección vieja sin código vuelve
                // a la lista. Con código no cambia: es la URL del QR de los recibos impresos.
                path: '/recibos/verificar',
                element: <Navigate to="/recibos" replace />,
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
                // HU-50: carga masiva de pagos notificados por la aseguradora.
                path: '/pagos/cargar-aseguradora',
                lazy: () =>
                  import('@/features/pagos/pages/CargaAseguradoraPage').then((m) => ({
                    Component: m.CargaAseguradoraPage,
                  })),
              },
              {
                path: '/pagos/:id',
                lazy: () =>
                  import('@/features/pagos/pages/PagoDetallePage').then((m) => ({
                    Component: m.PagoDetallePage,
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
                // HU-53 (D12): las solicitudes del titular, con su plazo de respuesta.
                path: '/solicitudes-titular',
                lazy: () =>
                  import('@/features/titulares/pages/SolicitudesTitularPage').then((m) => ({
                    Component: m.SolicitudesTitularPage,
                  })),
              },
              {
                // HU-34 (D9): la importación es del personal; el API exige los mismos roles.
                path: '/importar',
                lazy: () =>
                  import('@/features/importaciones/pages/ImportarPage').then((m) => ({
                    Component: m.ImportarPage,
                  })),
              },
              {
                path: '/aseguradoras/:id',
                lazy: () =>
                  import('@/features/aseguradoras/pages/AseguradoraDetallePage').then((m) => ({
                    Component: m.AseguradoraDetallePage,
                  })),
              },
              {
                path: '/reportes',
                lazy: () =>
                  import('@/features/reportes/pages/ReportesPage').then((m) => ({
                    Component: m.ReportesPage,
                  })),
              },
            ],
          },
          {
            element: <RutaProtegida roles={['CLIENTE']} />,
            children: [
              {
                path: '/portal',
                lazy: () =>
                  import('@/features/portal/pages/PortalInicioPage').then((m) => ({
                    Component: m.PortalInicioPage,
                  })),
              },
              {
                path: '/portal/polizas',
                lazy: () =>
                  import('@/features/portal/pages/PortalPolizasPage').then((m) => ({
                    Component: m.PortalPolizasPage,
                  })),
              },
              {
                path: '/portal/polizas/:id',
                lazy: () =>
                  import('@/features/portal/pages/PortalPolizaDetallePage').then((m) => ({
                    Component: m.PortalPolizaDetallePage,
                  })),
              },
              {
                path: '/portal/recibos',
                lazy: () =>
                  import('@/features/portal/pages/PortalRecibosPage').then((m) => ({
                    Component: m.PortalRecibosPage,
                  })),
              },
              {
                path: '/portal/pagos',
                lazy: () =>
                  import('@/features/portal/pages/PortalPagosPage').then((m) => ({
                    Component: m.PortalPagosPage,
                  })),
              },
              {
                path: '/portal/pagos/:id',
                lazy: () =>
                  import('@/features/portal/pages/PortalPagoDetallePage').then((m) => ({
                    Component: m.PortalPagoDetallePage,
                  })),
              },
              {
                path: '/portal/recibos/:id',
                lazy: () =>
                  import('@/features/recibos/pages/ReciboImprimiblePage').then((m) => ({
                    Component: m.ReciboImprimiblePage,
                  })),
              },
              {
                path: '/portal/cuenta',
                lazy: () =>
                  import('@/features/portal/pages/PortalCuentaPage').then((m) => ({
                    Component: m.PortalCuentaPage,
                  })),
              },
              {
                path: '/portal/solicitudes',
                lazy: () =>
                  import('@/features/portal/pages/PortalSolicitudesPage').then((m) => ({
                    Component: m.PortalSolicitudesPage,
                  })),
              },
            ],
          },
          {
            element: <RutaProtegida roles={['ADMIN']} />,
            children: [
              {
                path: '/admin',
                lazy: () =>
                  import('@/features/admin/pages/AdminPage').then((m) => ({
                    Component: m.AdminPage,
                  })),
              },
              // D4: el hub reúne Usuarios, Bitácora, Aseguradoras y Anclaje; sus direcciones viejas
              // siguen vivas como redirecciones a la pestaña que las monta.
              { path: '/usuarios', element: <Navigate to="/admin?pestana=usuarios" replace /> },
              { path: '/bitacora', element: <Navigate to="/admin?pestana=bitacora" replace /> },
              {
                path: '/aseguradoras',
                element: <Navigate to="/admin?pestana=aseguradoras" replace />,
              },
            ],
          },
          {
            // D19 de S6: la cuenta del personal; el CLIENTE usa /portal/cuenta.
            element: <RutaProtegida roles={['ADMIN', 'OPERADOR']} />,
            children: [
              {
                path: '/cuenta',
                lazy: () =>
                  import('@/features/usuarios/pages/MiCuentaPage').then((m) => ({
                    Component: m.MiCuentaPage,
                  })),
              },
              // D4: los enlaces y las pruebas viejas siguen entrando por aquí.
              { path: '/cuenta/contrasena', element: <Navigate to="/cuenta#contrasena" replace /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NoEncontrado /> },
];

export const router = createBrowserRouter(rutas);
