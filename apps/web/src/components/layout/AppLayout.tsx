import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import isologo from '@/assets/isologo-oasis.webp';
import { AvisoInactividad } from '@/features/auth/components/AvisoInactividad';
import { useAuthStore } from '@/lib/auth-store';

import { BarraInferiorCliente } from './BarraInferiorCliente';
import { BarraInferiorPersonal } from './BarraInferiorPersonal';
import { CabeceraPersonal } from './CabeceraPersonal';
import { MenuUsuario } from './MenuUsuario';
import { RielPersonal } from './RielPersonal';
import { useEsEscritorio } from './use-media';

/** React Router no desplaza a los anclajes: las pestañas del portal apuntan a secciones del inicio. */
function useDesplazarAlAncla() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const destino = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (destino) {
      destino.scrollIntoView({ block: 'start' });
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);
}

function SaltarAlContenido() {
  return (
    <a
      href="#contenido"
      // `not-sr-only` pone `padding: 0`: el padding y la altura de 44 px van con `focus:` para ganarle.
      className="sr-only rounded-md bg-card font-semibold text-foreground shadow-lg focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-control focus:items-center focus:px-4 focus:py-3"
    >
      Saltar al contenido
    </a>
  );
}

// Con View Transitions la entrada la dibuja el navegador (index.css); sin ellas, el fade-up del prototipo.
const conTransicionNativa = typeof document !== 'undefined' && 'startViewTransition' in document;

/** Cada página nueva entra de nuevo; el ancla del portal no la repite. */
function Vista() {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className={conTransicionNativa ? undefined : 'animate-vista'}>
      <Outlet />
    </div>
  );
}

export function AppLayout() {
  const usuario = useAuthStore((estado) => estado.usuario);
  const escritorio = useEsEscritorio();
  useDesplazarAlAncla();

  if (usuario?.rol === 'CLIENTE') {
    return (
      <div className="min-h-dvh pb-[calc(4rem+env(safe-area-inset-bottom))] riel:pb-0">
        <SaltarAlContenido />
        <header
          data-superficie="noche"
          data-no-imprimir
          className="bg-sidebar text-sidebar-foreground [view-transition-name:cabecera-portal]"
        >
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 riel:px-[30px]">
            <img
              src={isologo}
              alt="Oasis Seguros"
              width={44}
              height={44}
              draggable={false}
              className="size-11"
            />
            <MenuUsuario />
          </div>
        </header>
        <BarraInferiorCliente />
        <main
          id="contenido"
          tabIndex={-1}
          className="mx-auto max-w-5xl min-w-0 px-4 pt-4 pb-8 outline-none riel:px-[30px] riel:pt-[22px]"
        >
          <Vista />
        </main>
        <AvisoInactividad />
      </div>
    );
  }

  return (
    <div className="min-h-dvh riel:flex">
      <SaltarAlContenido />
      {/* Solo uno de los dos lleva la cuenta (`menu-usuario`): el riel en escritorio, la cabecera en el teléfono. */}
      {usuario && escritorio ? <RielPersonal rol={usuario.rol} /> : null}
      {/* Cabecera y barra inferior son fijas en el teléfono: el `main` deja su alto libre. */}
      <div className="flex min-w-0 flex-1 flex-col">
        {usuario ? <CabeceraPersonal /> : null}
        <main
          id="contenido"
          tabIndex={-1}
          className="min-w-0 flex-1 px-4 pt-[calc(3.5rem+1rem)] pb-[calc(5.5rem+env(safe-area-inset-bottom))] outline-none riel:px-[30px] riel:pt-[22px] riel:pb-10"
        >
          <Vista />
        </main>
      </div>
      {usuario ? <BarraInferiorPersonal rol={usuario.rol} /> : null}
      <AvisoInactividad />
    </div>
  );
}
