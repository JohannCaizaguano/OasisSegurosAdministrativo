import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TablaDatos } from './TablaDatos';

afterEach(cleanup);

function montarTabla(parcial: Partial<Parameters<typeof TablaDatos>[0]> = {}) {
  return render(
    <TablaDatos
      titulo="Clientes"
      cargando={false}
      error={null}
      alReintentar={vi.fn()}
      vacio="Sin clientes registrados"
      hayDatos
      {...parcial}
    >
      <table>
        <tbody>
          <tr>
            <td>Fila</td>
          </tr>
        </tbody>
      </table>
    </TablaDatos>,
  );
}

describe('TablaDatos', () => {
  it('muestra el esqueleto mientras carga', () => {
    montarTabla({ cargando: true });

    expect(screen.queryByText('Fila')).not.toBeInTheDocument();
    expect(document.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(0);
  });

  it('muestra el aviso vacío', () => {
    montarTabla({ hayDatos: false });

    expect(screen.getByText('Sin clientes registrados')).toBeInTheDocument();
    expect(screen.queryByText('Fila')).not.toBeInTheDocument();
  });

  it('muestra la descripción del vacío', () => {
    montarTabla({ hayDatos: false, vacioDescripcion: 'Cuando haya clientes aparecerán aquí.' });

    expect(screen.getByText('Cuando haya clientes aparecerán aquí.')).toBeInTheDocument();
  });

  it('muestra el error con su reintento', () => {
    montarTabla({ error: new Error('No fue posible cargar los datos') });

    expect(screen.getByRole('alert')).toHaveTextContent('No fue posible cargar los datos');
    expect(screen.getByRole('button', { name: /Reintentar/ })).toBeInTheDocument();
  });

  it('muestra las filas cuando hay datos', () => {
    montarTabla();

    expect(screen.getByText('Fila')).toBeInTheDocument();
  });
});
