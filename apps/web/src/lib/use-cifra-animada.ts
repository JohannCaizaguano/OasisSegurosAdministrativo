import { useEffect, useRef, useState } from 'react';

const DURACION_MS = 700;

/** Sin `matchMedia` (jsdom) tampoco se anima: la cifra sale exacta desde el primer render. */
function prefiereMenosMovimiento(): boolean {
  return (
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function' ||
    typeof requestAnimationFrame !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Cuenta de 0 (o del valor anterior) al valor nuevo en 700 ms con salida exponencial, para que una
 * cifra que llega o cambia se note. Con movimiento reducido devuelve el valor de inmediato. El
 * valor final siempre es exacto: solo los cuadros intermedios se redondean.
 */
export function useCifraAnimada(valor: number | undefined): number | undefined {
  const [sinAnimar] = useState(prefiereMenosMovimiento);
  const [mostrado, setMostrado] = useState(0);
  const desde = useRef(0);

  useEffect(() => {
    if (valor === undefined || sinAnimar) {
      return;
    }
    const inicio = performance.now();
    const origen = desde.current;
    let cuadro = 0;
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / DURACION_MS);
      const avance = t === 1 ? 1 : 1 - 2 ** (-10 * t);
      setMostrado(t === 1 ? valor : origen + (valor - origen) * avance);
      if (t < 1) {
        cuadro = requestAnimationFrame(paso);
      } else {
        desde.current = valor;
      }
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [valor, sinAnimar]);

  if (valor === undefined || sinAnimar) {
    return valor;
  }
  return mostrado;
}
