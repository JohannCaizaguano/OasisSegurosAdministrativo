import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ErrorBoundary } from './ErrorBoundary';

function Explota(): never {
  throw new Error('Fallo de prueba');
}

afterEach(cleanup);

describe('ErrorBoundary', () => {
  it('muestra una página con identidad, el motivo y las salidas', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Explota />
        </ErrorBoundary>
      </MemoryRouter>,
    );

    expect(screen.getByRole('img', { name: 'Oasis Seguros' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Algo salió mal en la interfaz' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Fallo de prueba')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al inicio' })).toHaveAttribute('href', '/');
  });
});
