import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FranjaCifras, type CifraFiltro } from './FranjaCifras';

const CIFRAS: CifraFiltro[] = [
  { clave: 'VIGENTE', etiqueta: 'Vigentes', valor: 12 },
  { clave: 'VENCIDA', etiqueta: 'Vencidas', valor: 3 },
  { clave: 'EN_MORA', etiqueta: 'En mora', valor: 2, noche: true },
];

afterEach(cleanup);

describe('FranjaCifras', () => {
  it('pinta el valor y la etiqueta de cada cifra', () => {
    render(<FranjaCifras cifras={CIFRAS} activa={null} alCambiar={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Vigentes 12' })).toHaveTextContent('Vigentes');
    expect(screen.getByRole('button', { name: 'Vigentes 12' })).toHaveTextContent('12');
    expect(screen.getByRole('button', { name: 'Vencidas 3' })).toHaveTextContent('Vencidas');
    expect(screen.getByRole('button', { name: 'En mora 2' })).toHaveTextContent('En mora');
  });

  it('marca con aria-pressed solo la cifra activa', () => {
    render(<FranjaCifras cifras={CIFRAS} activa="VENCIDA" alCambiar={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Vencidas 3' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Vigentes 12' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: 'En mora 2' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('la cifra de noche lleva data-noche y las demás no', () => {
    render(<FranjaCifras cifras={CIFRAS} activa={null} alCambiar={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'En mora 2' })).toHaveAttribute('data-noche');
    expect(screen.getByRole('button', { name: 'Vigentes 12' })).not.toHaveAttribute('data-noche');
  });

  it('solo la cifra activa muestra la marca de verificación', () => {
    const { container } = render(
      <FranjaCifras cifras={CIFRAS} activa="EN_MORA" alCambiar={vi.fn()} />,
    );

    const marca = container.querySelector('.lucide-check');
    expect(marca).not.toBeNull();
    expect(marca).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('button', { name: 'En mora 2' })).toContainElement(
      marca as HTMLElement,
    );
  });

  it('pulsar una cifra distinta avisa con su clave', () => {
    const alCambiar = vi.fn();
    render(<FranjaCifras cifras={CIFRAS} activa="VIGENTE" alCambiar={alCambiar} />);

    fireEvent.click(screen.getByRole('button', { name: 'Vencidas 3' }));

    expect(alCambiar).toHaveBeenCalledWith('VENCIDA');
  });

  it('volver a pulsar la activa quita el filtro', () => {
    const alCambiar = vi.fn();
    render(<FranjaCifras cifras={CIFRAS} activa="EN_MORA" alCambiar={alCambiar} />);

    fireEvent.click(screen.getByRole('button', { name: 'En mora 2' }));

    expect(alCambiar).toHaveBeenCalledWith(null);
  });
});
