import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { PolizaCliente } from '../portal-cliente';
import { TarjetaPolizaCliente } from './TarjetaPolizaCliente';

const POLIZA: PolizaCliente = {
  id: '55555555-5555-4555-8555-555555555555',
  numero: 'POL-0001',
  ramo: 'Vida',
  ramoCodigo: 'VIDA',
  aseguradora: 'Aseguradora del Pacífico C.A.',
  estado: 'VIGENTE',
  enMora: false,
  fechaInicio: '2026-01-01',
  fechaFin: '2027-01-01',
  primaTotal: '300.00',
  pagado: '150.00',
  cuotas: [
    {
      numero: 1,
      fechaVencimiento: '2026-06-01',
      valor: '150.00',
      pendiente: '0.00',
      estado: 'PAGADA',
    },
    {
      numero: 2,
      fechaVencimiento: '2026-12-15',
      valor: '150.00',
      pendiente: '150.00',
      estado: 'PENDIENTE',
    },
  ],
};

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  cleanup();
});

describe('TarjetaPolizaCliente', () => {
  it('permite seleccionar número, ramo y montos sin alternar cuotas al arrastrar una selección', () => {
    render(
      <ul>
        <TarjetaPolizaCliente poliza={POLIZA} />
      </ul>,
    );

    const boton = screen.getByRole('button', { name: /Vida/ });
    expect(boton).toHaveClass('select-text');
    expect(boton).not.toHaveClass('select-none');
    expect(screen.getByText('Ver cuotas (2)')).toHaveClass('select-none');
    expect(boton).toHaveAttribute('aria-expanded', 'false');

    const rango = document.createRange();
    rango.selectNodeContents(screen.getByText('POL-0001'));
    const seleccion = window.getSelection();
    seleccion?.removeAllRanges();
    seleccion?.addRange(rango);

    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'false');

    seleccion?.removeAllRanges();
    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
  });
});
