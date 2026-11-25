import { Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { Input } from '@/components/ui/input';
import { useClientes } from '@/features/clientes/hooks';
import { nombreCliente } from '@/features/clientes/nombre-cliente';
import { useDebounce } from '@/lib/use-debounce';
import { cn } from '@/lib/utils';

/** El API devuelve como máximo cuatro por grupo: la lista desplegable se queda corta y legible. */
const POR_GRUPO = 4;

/** Un campo de formulario con foco no pierde el texto: la tecla `/` es solo para el buscador. */
function esCampoDeTexto(destino: EventTarget | null): boolean {
  if (!(destino instanceof HTMLElement)) {
    return false;
  }
  if (destino.isContentEditable) {
    return true;
  }
  const etiqueta = destino.tagName.toLowerCase();
  return etiqueta === 'input' || etiqueta === 'textarea' || etiqueta === 'select';
}

/**
 * Buscador global de la cabecera del personal (DESIGN.md §Cabecera del personal): campo de 44 px
 * con la tecla `/` como atajo, búsqueda en el servidor con retardo y hasta cuatro resultados por
 * grupo, con el patrón combobox de ARIA.
 */
export function BuscadorGlobal({ className }: { className?: string }) {
  const idBase = useId();
  const idLista = `${idBase}-lista`;
  const contenedor = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  /** Tras cerrar con Esc el foco vuelve al campo sin que `onFocus` reabra la lista. */
  const reabrirAlEnfocar = useRef(true);
  const navegar = useNavigate();

  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);

  const q = useDebounce(texto.trim());
  // ponytail: solo clientes, lo único que el API busca con `q`; pólizas y recibos cuando el API
  // tenga `q` (GET /clientes?q= es la única ruta hoy).
  const consulta = useClientes(
    { q, estado: 'ACTIVOS', page: 1, pageSize: POR_GRUPO },
    q.length > 0,
  );
  const clientes = (consulta.data?.data ?? []).slice(0, POR_GRUPO);
  const esperandoRetardo = q.length > 0 && texto.trim() !== q;
  const cargando = esperandoRetardo || (q.length > 0 && consulta.isFetching);
  const indiceActivo = activo >= 0 && activo < clientes.length ? activo : -1;
  const opcionActiva = indiceActivo >= 0 ? clientes[indiceActivo] : undefined;

  useEffect(() => {
    if (!abierto) {
      return;
    }
    function alPulsarFuera(evento: PointerEvent) {
      if (!contenedor.current?.contains(evento.target as Node)) {
        setAbierto(false);
      }
    }
    document.addEventListener('pointerdown', alPulsarFuera);
    return () => document.removeEventListener('pointerdown', alPulsarFuera);
  }, [abierto]);

  useEffect(() => {
    function alPulsarAtajo(evento: globalThis.KeyboardEvent) {
      if (evento.key !== '/' || evento.ctrlKey || evento.metaKey || evento.altKey) {
        return;
      }
      if (esCampoDeTexto(evento.target)) {
        return;
      }
      evento.preventDefault();
      entrada.current?.focus();
    }
    document.addEventListener('keydown', alPulsarAtajo);
    return () => document.removeEventListener('keydown', alPulsarAtajo);
  }, []);

  function alCambiarTexto(valor: string) {
    setTexto(valor);
    setActivo(-1);
    setAbierto(valor.trim().length > 0);
  }

  function cerrar() {
    reabrirAlEnfocar.current = false;
    setAbierto(false);
    setActivo(-1);
    entrada.current?.focus();
  }

  function abrirFicha(id: string) {
    setAbierto(false);
    setActivo(-1);
    navegar(`/clientes/${id}`);
  }

  function alTeclear(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      if (!abierto) {
        setAbierto(texto.trim().length > 0);
        return;
      }
      setActivo(Math.min(indiceActivo + 1, clientes.length - 1));
      return;
    }
    if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      if (abierto) {
        setActivo(Math.max(indiceActivo - 1, 0));
      }
      return;
    }
    if (evento.key === 'Enter' && opcionActiva) {
      // Sin preventDefault, Enter enviaría el formulario que contuviera al buscador.
      evento.preventDefault();
      abrirFicha(opcionActiva.id);
      return;
    }
    if (evento.key === 'Escape' && abierto) {
      cerrar();
    }
  }

  return (
    <div ref={contenedor} className={cn('relative min-w-0', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={entrada}
        id={`${idBase}-campo`}
        type="search"
        role="combobox"
        aria-label="Buscar cliente"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-activedescendant={opcionActiva ? `opcion-${opcionActiva.id}` : undefined}
        aria-autocomplete="list"
        aria-keyshortcuts="/"
        autoComplete="off"
        placeholder="Buscar cliente"
        value={texto}
        onChange={(evento) => alCambiarTexto(evento.target.value)}
        onFocus={() => {
          if (reabrirAlEnfocar.current && texto.trim().length > 0) {
            setAbierto(true);
          }
        }}
        onBlur={() => {
          reabrirAlEnfocar.current = true;
        }}
        onKeyDown={alTeclear}
        className="h-control pr-12 pl-10 focus-visible:pr-12 focus-visible:pl-10"
      />
      <kbd
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-sm bg-secondary px-[7px] py-0.5 text-mini font-semibold text-muted-foreground"
      >
        /
      </kbd>

      {abierto ? (
        <div className="absolute top-[calc(100%+6px)] left-0 z-50 w-full rounded-lg bg-popover p-2 text-popover-foreground shadow-lg">
          <p className="px-3 pt-1 pb-1.5 text-tabla font-semibold tracking-[0.06em] text-muted-foreground uppercase">
            Clientes
          </p>
          <div id={idLista} role="listbox" aria-label="Resultados de clientes" className="grid">
            {consulta.isError ? (
              <p role="alert" className="px-3 py-2.5 text-cuerpo text-destructive">
                No se pudo buscar. Intente de nuevo.
              </p>
            ) : cargando ? (
              <p role="presentation" className="px-3 py-2.5 text-cuerpo text-muted-foreground">
                Buscando…
              </p>
            ) : clientes.length === 0 ? (
              <p role="presentation" className="px-3 py-2.5 text-cuerpo text-muted-foreground">
                Sin coincidencias
              </p>
            ) : (
              clientes.map((cliente, indice) => (
                <Link
                  key={cliente.id}
                  id={`opcion-${cliente.id}`}
                  to={`/clientes/${cliente.id}`}
                  role="option"
                  aria-selected={indice === indiceActivo}
                  tabIndex={-1}
                  onMouseDown={(evento) => evento.preventDefault()}
                  onClick={() => {
                    setAbierto(false);
                    setActivo(-1);
                  }}
                  className={cn(
                    'flex min-h-control items-center gap-3 rounded-md px-3 text-cuerpo',
                    indice === indiceActivo && 'bg-accent text-accent-foreground',
                  )}
                >
                  <span className="truncate font-semibold">{nombreCliente(cliente)}</span>
                  <span className="cifra ml-auto shrink-0 text-caption text-muted-foreground">
                    {cliente.identificacion}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
