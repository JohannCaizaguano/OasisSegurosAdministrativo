import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Users } from 'lucide-react';

import { FranjaCifras, type CifraFiltro } from './FranjaCifras';

const CIFRAS: CifraFiltro[] = [
  { clave: 'VIGENTE', etiqueta: 'Vigentes', valor: 12 },
  { clave: 'VENCIDA', etiqueta: 'Vencidas', valor: 3 },
  { clave: 'EN_MORA', etiqueta: 'En mora', valor: 2, atencion: true },
];

afterEach(cleanup);

describe('FranjaCifras', () => {
  it('pinta el valor y la etiqueta de cada cifra; el valor llega contando', async () => {
    render(<FranjaCifras cifras={CIFRAS} activa={null} alCambiar={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Vigentes 12' })).toHaveTextContent('Vigentes');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Vigentes 12' })).toHaveTextContent('12'),
    );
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

  it('la noche sigue a la selección: solo la activa es oscura', () => {
    const { rerender } = render(<FranjaCifras cifras={CIFRAS} activa={null} alCambiar={vi.fn()} />);
    expect(document.querySelector('[data-noche]')).toBeNull();
    expect(screen.getByRole('button', { name: 'En mora 2' })).toHaveAttribute('data-atencion');

    rerender(<FranjaCifras cifras={CIFRAS} activa="VIGENTE" alCambiar={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Vigentes 12' })).toHaveAttribute('data-noche');
    expect(screen.getByRole('button', { name: 'En mora 2' })).not.toHaveAttribute('data-noche');
  });

  it('con total, cada cifra muestra su porcentaje y su barra', () => {
    render(<FranjaCifras cifras={CIFRAS} activa={null} alCambiar={vi.fn()} total={20} />);

    expect(screen.getByRole('button', { name: 'Vencidas 3' })).toHaveAccessibleDescription(
      '15 % del total',
    );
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

  it('suma icono, detalle y barra de proporción sin cambiar el nombre accesible', () => {
    const { container } = render(
      <FranjaCifras
        cifras={[
          {
            clave: 'ACTIVOS',
            etiqueta: 'Activos',
            valor: 12,
            icono: Users,
            detalle: '75 % de la cartera',
            proporcion: 0.75,
          },
        ]}
        activa={null}
        alCambiar={vi.fn()}
      />,
    );

    const boton = screen.getByRole('button', { name: 'Activos 12' });
    expect(boton).toHaveAccessibleDescription('75 % de la cartera');
    expect(boton.querySelector('svg')?.parentElement).toHaveClass('size-9');
    const barra = container.querySelector('[data-proporcion]') as HTMLElement;
    expect(barra).toHaveAttribute('aria-hidden', 'true');
    expect(barra.firstElementChild).toHaveStyle({ width: '75%' });
  });

  it('cada tarjeta se levanta al pasar el cursor y entra escalonada', () => {
    render(<FranjaCifras cifras={CIFRAS} activa="EN_MORA" alCambiar={vi.fn()} />);

    const papel = screen.getByRole('button', { name: 'Vencidas 3' });
    expect(papel).toHaveClass('tarjeta-interactiva', 'escalonado');
    expect(papel.style.getPropertyValue('--i')).toBe('1');
    expect(screen.getByRole('button', { name: 'En mora 2' })).toHaveClass(
      'tarjeta-interactiva-noche',
    );
  });
});
