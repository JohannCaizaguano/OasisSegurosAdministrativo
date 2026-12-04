import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useRielContraido } from './preferencia-riel';
import { useRealce } from './use-realce';

function medios(coincide: (consulta: string) => boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (consulta: string) =>
      ({
        matches: coincide(consulta),
        media: consulta,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }) as unknown as MediaQueryList,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('useRielContraido', () => {
  it('se expande en una pantalla ancha y guarda la elección al contraerlo', () => {
    medios((consulta) => consulta.includes('1280px'));
    const { result } = renderHook(() => useRielContraido());
    expect(result.current.contraido).toBe(false);

    act(() => result.current.alternar());

    expect(result.current.contraido).toBe(true);
    expect(localStorage.getItem('oasis:riel-contraido')).toBe('1');
  });

  it('recuerda la elección de otra sesión', () => {
    medios(() => false);
    localStorage.setItem('oasis:riel-contraido', '0');

    const { result } = renderHook(() => useRielContraido());

    expect(result.current.contraido).toBe(false);
  });
});

function Pildora({ valor }: { valor: number | undefined }) {
  const ref = useRealce<HTMLSpanElement>(valor, [{ transform: 'scale(1.2)' }, {}], {
    duration: 200,
  });
  return (
    <span ref={ref} data-testid="pildora">
      {valor}
    </span>
  );
}

describe('useRealce', () => {
  let animar: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    animar = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: animar,
    });
    medios(() => false);
  });

  it('no anima al montar ni cuando el dato llega por primera vez', () => {
    const { rerender } = render(<Pildora valor={undefined} />);
    rerender(<Pildora valor={3} />);

    expect(animar).not.toHaveBeenCalled();
  });

  it('anima el elemento cuando la cifra cambia', () => {
    const { rerender } = render(<Pildora valor={3} />);
    rerender(<Pildora valor={4} />);

    expect(animar).toHaveBeenCalledTimes(1);
    expect(animar.mock.contexts[0]).toBe(screen.getByTestId('pildora'));
  });

  it('con movimiento reducido no escala', () => {
    medios((consulta) => consulta.includes('reduce'));
    const { rerender } = render(<Pildora valor={3} />);
    rerender(<Pildora valor={4} />);

    expect(animar).not.toHaveBeenCalled();
  });

  it('con una condición, solo anima cuando se cumple (avisos que suben, no que bajan)', () => {
    function Punto({ valor }: { valor: number }) {
      const ref = useRealce<HTMLSpanElement, number>(
        valor,
        [{ opacity: 0.3 }, {}],
        { duration: 100 },
        (antes, ahora) => ahora > antes,
      );
      return <span ref={ref} />;
    }
    const { rerender } = render(<Punto valor={3} />);
    rerender(<Punto valor={2} />);
    expect(animar).not.toHaveBeenCalled();

    rerender(<Punto valor={5} />);
    expect(animar).toHaveBeenCalledTimes(1);
  });
});
