import type { PagoCliente } from '@oasis/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { HistorialPagos } from './HistorialPagos';

const PAGO: PagoCliente = {
  id: '7c1e5a90-2b3d-4f6a-9e8c-1d2b3a4c5d6e',
  polizaId: '55555555-5555-4555-8555-555555555555',
  numeroPoliza: 'POL-0001',
  monto: '120.50',
  fechaPago: '2026-10-20',
  metodo: 'DEBITO_BANCARIO',
  referencia: 'DB-0009',
  estado: 'VALIDADO',
  motivoRechazo: null,
  createdAt: '2026-10-20T10:00:00.000Z',
  updatedAt: '2026-10-21T10:00:00.000Z',
  recibo: { id: '9b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e', codigo: 'RC-0123456789AB' },
};

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  cleanup();
});

describe('HistorialPagos', () => {
  it('permite seleccionar los datos de la fila y no alterna el despliegue al arrastrar una selección', () => {
    render(
      <MemoryRouter>
        <HistorialPagos pagos={[PAGO]} />
      </MemoryRouter>,
    );

    const fila = screen.getByRole('button', { name: /POL-0001.*Validado/ });
    expect(fila).toHaveClass('select-text');
    expect(fila).not.toHaveClass('select-none');
    expect(fila).toHaveAttribute('aria-expanded', 'false');

    const rango = document.createRange();
    rango.selectNodeContents(screen.getByText('POL-0001'));
    const seleccion = window.getSelection();
    seleccion?.removeAllRanges();
    seleccion?.addRange(rango);

    fireEvent.click(fila);
    expect(fila).toHaveAttribute('aria-expanded', 'false');

    seleccion?.removeAllRanges();
    fireEvent.click(fila);
    expect(fila).toHaveAttribute('aria-expanded', 'true');
  });
});
