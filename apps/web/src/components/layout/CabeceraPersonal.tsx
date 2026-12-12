import { fechaEnGuayaquil } from '@oasis/shared';
import { CalendarDays, Search } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';

import isologo from '@/assets/isologo-oasis.webp';
import { BuscadorGlobal } from '@/components/BuscadorGlobal';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

import { fechaCorta } from './fecha-cabecera';
import { MenuAvisos } from './MenuAvisos';
import { MenuUsuario } from './MenuUsuario';
import { Migas } from './Migas';
import { migasDeRuta } from './migas-de-ruta';
import { useEsEscritorio } from './use-media';

/**
 * Cabecera del personal (DESIGN.md §Cabecera del personal), fija en todo ancho. En escritorio: el
 * buscador, las migas de una subpágina, la fecha de hoy y los avisos; la cuenta vive al pie del
 * riel. En el teléfono: isologo, «Buscar» (abre el buscador en un diálogo), avisos y cuenta.
 */
export function CabeceraPersonal() {
  const [buscando, setBuscando] = useState(false);
  const escritorio = useEsEscritorio();
  const { pathname } = useLocation();
  const migas = migasDeRuta(pathname);

  return (
    <header
      data-cabecera="personal"
      data-no-imprimir
      className="fixed inset-x-0 top-0 z-30 flex h-14 [view-transition-name:cabecera] items-center gap-3 border-b border-border bg-background px-4 riel:sticky riel:h-16 riel:gap-5 riel:px-[30px]"
    >
      {escritorio ? (
        <>
          <BuscadorGlobal
            className="min-w-0 flex-1 riel:max-w-[440px]"
            alAtajoSinCampo={() => setBuscando(true)}
          />
          {migas ? (
            <div className="hidden min-w-0 border-l border-border pl-5 lg:block">
              <Migas anterior={migas.anterior} actual={migas.actual} />
            </div>
          ) : null}
        </>
      ) : (
        <img
          src={isologo}
          alt="Oasis Seguros"
          width={36}
          height={36}
          draggable={false}
          className="size-9 shrink-0 object-contain"
        />
      )}
      <div className="ml-auto flex shrink-0 items-center gap-2 riel:gap-4">
        {escritorio ? (
          <p className="hidden items-center gap-2 text-label whitespace-nowrap text-muted-foreground first-letter:uppercase xl:flex">
            <CalendarDays aria-hidden="true" className="size-4" />
            <time dateTime={fechaEnGuayaquil(new Date())}>{fechaCorta(new Date())}</time>
          </p>
        ) : (
          <button
            type="button"
            onClick={() => setBuscando(true)}
            className="grid size-control shrink-0 place-items-center rounded-full bg-card text-foreground shadow-sm transition-colors duration-150 hover:bg-secondary active:scale-[.97]"
          >
            <Search aria-hidden="true" className="size-[21px]" />
            <span className="sr-only">Buscar</span>
          </button>
        )}
        <MenuAvisos />
        {escritorio ? null : <MenuUsuario superficie="claro" />}
      </div>
      <Dialog open={buscando} onOpenChange={setBuscando}>
        <DialogContent
          aria-describedby={undefined}
          className="top-3 translate-y-0 content-start pr-14 sm:p-5 sm:pr-14"
        >
          <DialogTitle className="sr-only">Buscar cliente, póliza o recibo</DialogTitle>
          {buscando ? <BuscadorGlobal modo="dialogo" alNavegar={() => setBuscando(false)} /> : null}
        </DialogContent>
      </Dialog>
    </header>
  );
}
