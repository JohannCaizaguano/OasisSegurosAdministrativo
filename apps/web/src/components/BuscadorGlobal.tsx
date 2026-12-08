import {
  CalendarClock,
  CornerDownLeft,
  FilePlus2,
  FileText,
  Receipt,
  ScanSearch,
  Search,
  ShieldCheck,
  ShieldPlus,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { Input } from '@/components/ui/input';
import { useBusquedaGlobal } from '@/features/busqueda/hooks';
import { useDebounce } from '@/lib/use-debounce';
import { cn } from '@/lib/utils';

import { partirCoincidencia } from './coincidencia';

/** Cada grupo se queda corto y legible: la lista desplegable no se vuelve un índice. */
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

interface Opcion {
  id: string;
  to: string;
  titulo: string;
  /** Identificación del cliente o qué hace el acceso, en caption bajo el título. */
  apoyo: string;
  icono: LucideIcon;
}

interface Grupo {
  clave: string;
  titulo: string;
  opciones: Opcion[];
}

// ponytail: «Registrar pago» y «Nueva póliza» llevan a la lista; abrir su formulario directo
// necesita un parámetro en la URL de PagosPage y PolizasPage.
const ACCESOS: Opcion[] = [
  {
    id: 'acceso-por-validar',
    to: '/pagos?estado=REGISTRADO',
    titulo: 'Pagos por validar',
    apoyo: 'La lista ya filtrada',
    icono: FileText,
  },
  {
    id: 'acceso-registrar-pago',
    to: '/pagos?nuevo=1',
    titulo: 'Registrar pago',
    apoyo: 'Abre el formulario',
    icono: FilePlus2,
  },
  {
    id: 'acceso-polizas',
    to: '/polizas?nuevo=1',
    titulo: 'Nueva póliza',
    apoyo: 'Abre el formulario',
    icono: ShieldPlus,
  },
  {
    id: 'acceso-vencidas',
    to: '/cartera?vista=VENCIDAS',
    titulo: 'Cartera vencida',
    apoyo: 'Cuotas que ya vencieron',
    icono: CalendarClock,
  },
  {
    id: 'acceso-verificar',
    to: '/recibos/verificar',
    titulo: 'Verificar recibo',
    apoyo: 'Por código o QR',
    icono: ScanSearch,
  },
];

const TECLA = 'rounded-sm bg-secondary px-1.5 py-px text-mini font-semibold text-foreground';

function etiquetaAtajo(): string {
  return typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.userAgent)
    ? '⌘K'
    : 'Ctrl K';
}

interface Props {
  className?: string;
  /**
   * `dialogo`: la lista fluye en el flujo del documento (el diálogo recorta lo absoluto) y no hay
   * atajos de teclado. `alNavegar` avisa al contenedor para que se cierre.
   */
  modo?: 'cabecera' | 'dialogo';
  alNavegar?: () => void;
  /** El campo está oculto (teléfono) cuando se pulsa un atajo: el contenedor abre el diálogo. */
  alAtajoSinCampo?: () => void;
}

/**
 * Buscador global de la cabecera del personal (DESIGN.md §Cabecera del personal): campo de 44 px
 * con `/` y Ctrl/⌘ K como atajos, búsqueda en el servidor con retardo de clientes, pólizas y
 * recibos, y accesos rápidos con el campo vacío; todo en un combobox ARIA.
 */
export function BuscadorGlobal({
  className,
  modo = 'cabecera',
  alNavegar,
  alAtajoSinCampo,
}: Props) {
  const idBase = useId();
  const idLista = `${idBase}-lista`;
  const contenedor = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  /** Tras cerrar con Esc el foco vuelve al campo sin que `onFocus` reabra la lista. */
  const reabrirAlEnfocar = useRef(true);
  const navegar = useNavigate();
  const enDialogo = modo === 'dialogo';

  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);

  const q = useDebounce(texto.trim());
  const consulta = useBusquedaGlobal(q);
  const hayTexto = texto.trim().length > 0;

  const resultados = consulta.data;
  const buscar = (
    lista: { id: string; titulo: string; subtitulo: string; ruta: string }[] = [],
    grupo: string,
    icono: LucideIcon,
  ): Opcion[] =>
    lista.slice(0, POR_GRUPO).map((resultado) => ({
      id: `${idBase}-${grupo}-${resultado.id}`,
      to: resultado.ruta,
      titulo: resultado.titulo,
      apoyo: resultado.subtitulo,
      icono,
    }));

  const grupos: Grupo[] = hayTexto
    ? [
        {
          clave: 'clientes',
          titulo: 'Clientes',
          opciones: buscar(resultados?.clientes, 'clientes', UserRound),
        },
        {
          clave: 'polizas',
          titulo: 'Pólizas',
          opciones: buscar(resultados?.polizas, 'polizas', ShieldCheck),
        },
        {
          clave: 'recibos',
          titulo: 'Recibos',
          opciones: buscar(resultados?.recibos, 'recibos', Receipt),
        },
      ].filter((grupo) => grupo.opciones.length > 0)
    : [{ clave: 'accesos', titulo: 'Accesos rápidos', opciones: ACCESOS }];

  // La navegación por teclado recorre los grupos como una sola lista.
  const opciones = grupos.flatMap((grupo) => grupo.opciones);
  const esperandoRetardo = q.length > 0 && texto.trim() !== q;
  const cargando = esperandoRetardo || (q.length > 0 && consulta.isFetching);
  const indiceActivo = activo >= 0 && activo < opciones.length ? activo : -1;
  const opcionActiva = indiceActivo >= 0 ? opciones[indiceActivo] : undefined;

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
    if (enDialogo) {
      return;
    }
    function alPulsarAtajo(evento: globalThis.KeyboardEvent) {
      const esCtrlK =
        evento.key.toLowerCase() === 'k' && (evento.ctrlKey || evento.metaKey) && !evento.altKey;
      const esBarra =
        evento.key === '/' &&
        !evento.ctrlKey &&
        !evento.metaKey &&
        !evento.altKey &&
        !esCampoDeTexto(evento.target);
      if (!esCtrlK && !esBarra) {
        return;
      }
      evento.preventDefault();
      if (entrada.current?.checkVisibility?.() === false) {
        alAtajoSinCampo?.();
        return;
      }
      entrada.current?.focus();
    }
    document.addEventListener('keydown', alPulsarAtajo);
    return () => document.removeEventListener('keydown', alPulsarAtajo);
  }, [enDialogo, alAtajoSinCampo]);

  function alCambiarTexto(valor: string) {
    setTexto(valor);
    setActivo(-1);
    setAbierto(true);
  }

  function cerrar() {
    reabrirAlEnfocar.current = false;
    setAbierto(false);
    setActivo(-1);
    entrada.current?.focus();
  }

  function abrir(to: string) {
    setAbierto(false);
    setActivo(-1);
    alNavegar?.();
    void navegar(to, { viewTransition: true });
  }

  function alTeclear(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      if (!abierto) {
        setAbierto(true);
        return;
      }
      setActivo(Math.min(indiceActivo + 1, opciones.length - 1));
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
      abrir(opcionActiva.to);
      return;
    }
    if (evento.key === 'Escape' && abierto && !enDialogo) {
      cerrar();
    }
  }

  let indice = 0;

  return (
    <div ref={contenedor} className={cn('relative min-w-0', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-[22px] left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={entrada}
        id={`${idBase}-campo`}
        type="search"
        role="combobox"
        aria-label="Buscar cliente, póliza o recibo"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-activedescendant={opcionActiva?.id}
        aria-autocomplete="list"
        aria-keyshortcuts="/ Control+K Meta+K"
        autoComplete="off"
        placeholder="Buscar cliente, póliza o recibo…"
        value={texto}
        onChange={(evento) => alCambiarTexto(evento.target.value)}
        onFocus={() => {
          if (reabrirAlEnfocar.current) {
            setAbierto(true);
          }
        }}
        onBlur={() => {
          reabrirAlEnfocar.current = true;
        }}
        onKeyDown={alTeclear}
        className={cn(
          'h-control pl-10 focus-visible:pl-10 [&::-webkit-search-cancel-button]:appearance-none',
          enDialogo ? 'pr-3' : 'pr-16 focus-visible:pr-16',
        )}
      />
      {enDialogo ? null : (
        <kbd
          aria-hidden="true"
          className="pointer-events-none absolute top-[22px] right-2.5 -translate-y-1/2 rounded-sm bg-secondary px-[7px] py-0.5 text-mini font-semibold text-muted-foreground"
        >
          {etiquetaAtajo()}
        </kbd>
      )}

      {abierto ? (
        <div
          className={cn(
            'rounded-lg bg-popover p-2 text-popover-foreground',
            enDialogo ? 'mt-3' : 'absolute top-[calc(100%+6px)] left-0 z-50 w-full shadow-lg',
          )}
        >
          <div
            id={idLista}
            role="listbox"
            aria-label={hayTexto ? 'Resultados de la búsqueda' : 'Accesos rápidos'}
            className="grid"
          >
            {hayTexto && consulta.isError ? (
              <p role="alert" className="px-3 py-2.5 text-cuerpo text-destructive">
                No se pudo buscar. Intente de nuevo.
              </p>
            ) : hayTexto && cargando ? (
              <p role="presentation" className="px-3 py-2.5 text-cuerpo text-muted-foreground">
                Buscando…
              </p>
            ) : opciones.length === 0 ? (
              <p role="presentation" className="px-3 py-2.5 text-cuerpo text-muted-foreground">
                Sin coincidencias
              </p>
            ) : (
              grupos.map((grupo) => (
                <div key={grupo.clave} role="group" aria-label={grupo.titulo} className="grid">
                  <p
                    aria-hidden="true"
                    className="px-3 pt-1 pb-1.5 text-tabla font-semibold tracking-[0.06em] text-muted-foreground uppercase"
                  >
                    {grupo.titulo}
                  </p>
                  {grupo.opciones.map((opcion) => {
                    const Icono = opcion.icono;
                    const posicion = indice++;
                    const activa = posicion === indiceActivo;
                    const idApoyo = `${opcion.id}-apoyo`;
                    return (
                      <Link
                        viewTransition
                        key={opcion.id}
                        id={opcion.id}
                        to={opcion.to}
                        role="option"
                        aria-selected={activa}
                        aria-describedby={idApoyo}
                        tabIndex={-1}
                        onMouseDown={(evento) => evento.preventDefault()}
                        onMouseMove={() => {
                          if (!activa) {
                            setActivo(posicion);
                          }
                        }}
                        onClick={() => {
                          setAbierto(false);
                          setActivo(-1);
                          alNavegar?.();
                        }}
                        className={cn(
                          'group flex min-h-[52px] animate-fila items-center gap-3 rounded-md px-3 py-1.5 text-cuerpo transition-[background-color,box-shadow] duration-150 escalonado',
                          activa && 'bg-background shadow-[inset_2px_0_0_var(--foreground)]',
                        )}
                        style={{ '--i': posicion } as CSSProperties}
                      >
                        <span
                          className={cn(
                            'grid size-8 shrink-0 place-items-center rounded-md transition-colors duration-150',
                            activa
                              ? 'bg-card text-foreground'
                              : 'bg-secondary text-muted-foreground',
                          )}
                        >
                          <Icono aria-hidden="true" className="size-[18px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">
                            {hayTexto
                              ? partirCoincidencia(opcion.titulo, q).map((tramo, numero) =>
                                  tramo.coincide ? (
                                    <mark
                                      key={numero}
                                      className="bg-transparent font-bold text-foreground"
                                    >
                                      {tramo.texto}
                                    </mark>
                                  ) : (
                                    tramo.texto
                                  ),
                                )
                              : opcion.titulo}
                          </span>
                          <span
                            id={idApoyo}
                            aria-hidden="true"
                            className="block truncate text-caption text-muted-foreground"
                          >
                            {opcion.apoyo}
                          </span>
                        </span>
                        <CornerDownLeft
                          aria-hidden="true"
                          className={cn(
                            'size-4 shrink-0 text-muted-foreground transition-opacity duration-150',
                            activa ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                      </Link>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          {enDialogo ? null : (
            <p className="mt-1.5 flex items-center gap-1.5 border-t border-border px-3 pt-2 pb-0.5 text-caption text-muted-foreground">
              <kbd className={TECLA}>↑↓</kbd> para moverse · <kbd className={TECLA}>Enter</kbd> para
              abrir · <kbd className={TECLA}>Esc</kbd> para cerrar
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
