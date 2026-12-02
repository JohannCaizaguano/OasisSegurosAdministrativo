import { useEffect, useRef } from 'react';

const REDUCIDO = '(prefers-reduced-motion: reduce)';

/**
 * Anima el elemento una vez cada vez que `valor` cambia, nunca al montar ni cuando el dato llega
 * por primera vez (de `undefined` a un valor). Con movimiento reducido solo quedan los fundidos.
 */
export function useRealce<T extends HTMLElement, V = unknown>(
  valor: V,
  cuadros: Keyframe[],
  opciones: KeyframeAnimationOptions,
  /** Además de cambiar, el valor debe cumplir esto (por ejemplo, solo cuando sube). */
  cuando?: (antes: V, ahora: V) => boolean,
) {
  const ref = useRef<T>(null);
  const anterior = useRef(valor);

  useEffect(() => {
    const antes = anterior.current;
    anterior.current = valor;
    const elemento = ref.current;
    if (
      antes === undefined ||
      Object.is(antes, valor) ||
      (cuando && !cuando(antes, valor)) ||
      typeof elemento?.animate !== 'function'
    ) {
      return;
    }
    const mueve = cuadros.some((cuadro) => 'transform' in cuadro);
    if (mueve && window.matchMedia(REDUCIDO).matches) {
      return;
    }
    elemento.animate(cuadros, opciones);
    // Los cuadros, opciones y condición son constantes de quien llama: solo el valor dispara el realce.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);

  return ref;
}
