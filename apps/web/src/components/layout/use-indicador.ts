import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';

interface Caja {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

/**
 * Posición del ítem respecto a la lista. Una entrada animada con `transform` vuelve a su ítem
 * `offsetParent`, así que se suman los saltos hasta la lista; ignora los `transform` en curso.
 */
function desplazamiento(item: HTMLElement, lista: HTMLElement): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let nodo: Element | null = item;
  while (nodo instanceof HTMLElement && nodo !== lista) {
    x += nodo.offsetLeft;
    y += nodo.offsetTop;
    nodo = nodo.offsetParent;
  }
  return { x, y };
}

/**
 * Indicador del ítem activo de una navegación: un solo fondo, detrás del contenido, que se desliza
 * con una transición CSS al cambiar de destino. Mide el ítem activo respecto a su lista (que debe
 * ser `relative`) y vuelve a medir si la lista cambia de tamaño. La primera posición no se anima.
 */
export function useIndicador<T extends HTMLElement = HTMLElement>(activa: string | null) {
  const lista = useRef<T | null>(null);
  const items = useRef(new Map<string, HTMLElement>());
  const [caja, setCaja] = useState<Caja | null>(null);
  const [animar, setAnimar] = useState(false);

  useEffect(() => {
    const contenedor = lista.current;
    if (!contenedor || typeof ResizeObserver === 'undefined') {
      return;
    }
    let cuadro = 0;
    // El observador llama al conectarse: mide la posición inicial sin setState síncrono en el efecto.
    const observador = new ResizeObserver(() => {
      const item = activa ? items.current.get(activa) : undefined;
      setCaja(
        item
          ? {
              ...desplazamiento(item, contenedor),
              ancho: item.offsetWidth,
              alto: item.offsetHeight,
            }
          : null,
      );
      cuadro = requestAnimationFrame(() => setAnimar(true));
    });
    observador.observe(contenedor);
    return () => {
      observador.disconnect();
      cancelAnimationFrame(cuadro);
    };
  }, [activa]);

  const registrar = useCallback(
    (clave: string) => (elemento: HTMLElement | null) => {
      if (elemento) {
        items.current.set(clave, elemento);
      } else {
        items.current.delete(clave);
      }
    },
    [],
  );

  const estilo: CSSProperties | undefined = caja
    ? {
        width: caja.ancho,
        height: caja.alto,
        transform: `translate(${caja.x}px, ${caja.y}px)`,
        transitionProperty: animar ? 'transform, width, height' : 'none',
      }
    : undefined;

  return { lista, registrar, estilo, visible: caja !== null };
}
