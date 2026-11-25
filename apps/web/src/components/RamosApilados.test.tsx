import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { RamosApilados } from './RamosApilados';

afterEach(cleanup);

const VIDA = { codigo: 'VIDA', nombre: 'Vida' };
const VEHICULOS = { codigo: 'VEHICULOS', nombre: 'Vehículos' };
const AEREO = { codigo: 'AEREO_DRONES', nombre: 'Aéreo y drones' };

describe('RamosApilados', () => {
  it('apila dos ramos y resume el resto en «+N»', () => {
    const { container } = render(
      <RamosApilados ramos={[VIDA, VEHICULOS, AEREO]} totalPolizas={3} />,
    );

    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-ramo]')).toHaveLength(2);
    expect(container.querySelector('[data-ramo="VIDA"]')).not.toBeNull();
    expect(container.querySelector('[data-ramo="VEHICULOS"]')).not.toBeNull();
  });

  it('nombra los ramos visibles y los que quedan fuera en la etiqueta accesible', () => {
    const { rerender } = render(<RamosApilados ramos={[VIDA, VEHICULOS, AEREO]} />);
    expect(screen.getByRole('img', { name: 'Vida, Vehículos y 1 más' })).toBeInTheDocument();

    rerender(<RamosApilados ramos={[VIDA, VEHICULOS]} />);
    expect(screen.getByRole('img', { name: 'Vida, Vehículos' })).toBeInTheDocument();
    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument();
  });

  it('oculta los círculos a los lectores de pantalla', () => {
    const { container } = render(<RamosApilados ramos={[VIDA, VEHICULOS]} />);

    expect(container.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('[data-ramo="VIDA"]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('pinta el conteo de pólizas en su casilla', () => {
    render(<RamosApilados ramos={[VIDA, VEHICULOS]} totalPolizas={12} />);

    const conteo = screen.getByText('12');
    expect(conteo).toHaveClass('size-[26px]');
  });

  it('no se monta sin ramos', () => {
    const { container } = render(<RamosApilados ramos={[]} totalPolizas={0} />);

    expect(container.firstChild).toBeNull();
  });
});
