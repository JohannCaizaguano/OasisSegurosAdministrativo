import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { BotonVolver } from './BotonVolver';

const HISTORIAL = window.history;

function conHistorial(largo: number) {
  Object.defineProperty(window, 'history', { configurable: true, value: { length: largo } });
}

function RutaActual() {
  const { pathname } = useLocation();
  return <output data-testid="ruta">{pathname}</output>;
}

function montar(entradas: string[]) {
  render(
    <MemoryRouter initialEntries={entradas} initialIndex={entradas.length - 1}>
      <Routes>
        <Route path="/otra" element={<p>Otra vista</p>} />
        <Route path="/clientes" element={<p>Lista de clientes</p>} />
        <Route
          path="/clientes/:id"
          element={
            <>
              <p>Detalle del cliente</p>
              <BotonVolver a="/clientes" />
            </>
          }
        />
      </Routes>
      <RutaActual />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  Object.defineProperty(window, 'history', { configurable: true, value: HISTORIAL });
});

describe('BotonVolver (ADR-034)', () => {
  it('vuelve a la vista anterior cuando se llegó desde la aplicación', () => {
    conHistorial(3);
    montar(['/otra', '/clientes/1']);

    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));

    expect(screen.getByTestId('ruta')).toHaveTextContent('/otra');
  });

  it('por enlace directo, sin historial de la aplicación, va a su lista', () => {
    conHistorial(1);
    montar(['/clientes/1']);

    const boton = screen.getByRole('button', { name: 'Volver' });
    expect(boton).toHaveClass('max-riel:size-control');
    fireEvent.click(boton);

    expect(screen.getByTestId('ruta')).toHaveTextContent('/clientes');
    expect(screen.getByText('Lista de clientes')).toBeInTheDocument();
  });
});
