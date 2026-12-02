import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Paginacion } from './Paginacion';

afterEach(cleanup);

describe('Paginacion', () => {
  it('muestra el rango de filas que se está viendo', () => {
    render(<Paginacion pagina={2} pageSize={8} total={16} alCambiar={vi.fn()} />);

    expect(screen.getByText(/Mostrando/)).toHaveTextContent('Mostrando 9–16 de 16');
  });

  it('no se renderiza cuando no hay resultados', () => {
    const { container } = render(
      <Paginacion pagina={1} pageSize={8} total={0} alCambiar={vi.fn()} />,
    );

    expect(container.firstChild).toBeNull();
  });

  it('deshabilita los extremos en la primera y en la última página', () => {
    const { rerender } = render(
      <Paginacion pagina={1} pageSize={8} total={16} alCambiar={vi.fn()} />,
    );

    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toBeEnabled();

    rerender(<Paginacion pagina={2} pageSize={8} total={16} alCambiar={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toBeDisabled();
  });

  it('resume con elipsis y marca la página actual cuando hay más de siete páginas', () => {
    render(<Paginacion pagina={6} pageSize={8} total={96} alCambiar={vi.fn()} />);

    const actual = screen.getByRole('button', { name: 'Página 6' });
    expect(actual).toHaveAttribute('aria-current', 'page');
    expect(actual).toHaveClass('bg-primary');
    expect(screen.getByRole('button', { name: 'Página 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página 5' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página 7' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página 12' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Página 2' })).not.toBeInTheDocument();
    expect(screen.getAllByText('…')).toHaveLength(2);
    screen.getAllByText('…').forEach((separador) => {
      expect(separador).toHaveAttribute('aria-hidden', 'true');
    });
  });

  it('pinta todas las páginas cuando son siete o menos', () => {
    render(<Paginacion pagina={2} pageSize={8} total={56} alCambiar={vi.fn()} />);

    expect(screen.queryByText('…')).not.toBeInTheDocument();
    for (let numero = 1; numero <= 7; numero += 1) {
      expect(screen.getByRole('button', { name: `Página ${numero}` })).toBeInTheDocument();
    }
  });

  it('mantiene los objetivos en 40 px y no parte sus etiquetas', () => {
    render(<Paginacion pagina={2} pageSize={8} total={96} alCambiar={vi.fn()} />);

    for (const boton of screen.getAllByRole('button')) {
      expect(boton).toHaveClass('min-h-10');
      expect(boton).toHaveClass('min-w-10');
      expect(boton).toHaveClass('whitespace-nowrap');
      expect(boton).toHaveClass('shrink-0');
    }

    // El contenedor parte la paginación en dos líneas antes que desbordar.
    expect(screen.getByRole('navigation', { name: 'Paginación' })).toHaveClass('flex-wrap');
  });

  it('avisa la página elegida', () => {
    const alCambiar = vi.fn();
    render(<Paginacion pagina={1} pageSize={8} total={24} alCambiar={alCambiar} />);

    screen.getByRole('button', { name: 'Página 3' }).click();

    expect(alCambiar).toHaveBeenCalledWith(3);
  });

  it('deshabilita todos los botones mientras carga', () => {
    render(<Paginacion pagina={2} pageSize={8} total={24} cargando alCambiar={vi.fn()} />);

    screen.getAllByRole('button').forEach((boton) => {
      expect(boton).toBeDisabled();
    });
  });

  it('en el teléfono muestra «Página n de N» entre las flechas y oculta los números', () => {
    render(<Paginacion pagina={1} pageSize={8} total={128} alCambiar={vi.fn()} />);

    expect(screen.getByText('Página 1 de 16')).toHaveClass('riel:hidden');
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toHaveClass(
      'max-riel:min-h-control',
      'max-riel:min-w-control',
    );
    expect(screen.getByRole('button', { name: 'Página 2' })).toHaveClass('max-riel:hidden');
  });

  it('al cambiar de página vuelve al inicio de la lista', () => {
    const alCambiar = vi.fn();
    const scrollIntoView = vi.fn();
    const { container } = render(
      <div>
        <section>Lista</section>
        <Paginacion pagina={1} pageSize={8} total={24} alCambiar={alCambiar} />
      </div>,
    );
    const lista = container.querySelector('section') as HTMLElement;
    lista.scrollIntoView = scrollIntoView;

    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }));

    expect(alCambiar).toHaveBeenCalledWith(2);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });
});
