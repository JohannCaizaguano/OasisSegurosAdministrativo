import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Plazo } from './Plazo';

beforeEach(() => {
  vi.useFakeTimers();
  // 10:00 en Guayaquil: el «hoy» del sistema es el 22/11/2026.
  vi.setSystemTime(new Date('2026-11-22T15:00:00Z'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Plazo', () => {
  it('dice que vence hoy', () => {
    render(<Plazo fecha="2026-11-22" />);

    const plazo = screen.getByText('Vence hoy');
    expect(plazo).toHaveClass('text-estado-aviso');
    expect(plazo.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('cuenta los días que faltan con su plural', () => {
    const { rerender } = render(<Plazo fecha="2026-11-23" />);
    expect(screen.getByText('Vence en 1 día')).toHaveClass('text-estado-aviso');

    rerender(<Plazo fecha="2026-11-24" />);
    expect(screen.getByText('Vence en 2 días')).toBeInTheDocument();

    rerender(<Plazo fecha="2026-12-10" />);
    expect(screen.getByText('Vence en 18 días')).toBeInTheDocument();
  });

  it('cuenta el atraso en rojo de error', () => {
    const { rerender } = render(<Plazo fecha="2026-11-21" />);
    expect(screen.getByText('Venció hace 1 día')).toHaveClass('text-estado-error');

    rerender(<Plazo fecha="2026-11-18" />);
    expect(screen.getByText('Venció hace 4 días')).toBeInTheDocument();
  });

  it('expresa en meses lo que pasa de treinta días, redondeando hacia arriba', () => {
    const { rerender } = render(<Plazo fecha="2026-12-23" />);
    expect(screen.getByText('Vence en 2 meses')).toHaveClass('text-muted-foreground');

    rerender(<Plazo fecha="2027-01-06" />);
    expect(screen.getByText('Vence en 2 meses')).toBeInTheDocument();

    rerender(<Plazo fecha="2027-01-22" />);
    expect(screen.getByText('Vence en 3 meses')).toBeInTheDocument();
  });
});
