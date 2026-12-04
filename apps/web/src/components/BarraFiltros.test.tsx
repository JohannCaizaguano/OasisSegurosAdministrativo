import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BarraFiltros } from './BarraFiltros';

function simularTelefono(esTelefono: boolean) {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: esTelefono,
    media: consulta,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function montar(propiedades: Partial<Parameters<typeof BarraFiltros>[0]> = {}) {
  const alLimpiar = vi.fn();
  render(
    <BarraFiltros
      conteo={<p>27 pólizas</p>}
      buscador={<input aria-label="Buscar" />}
      activos={2}
      hayFiltros
      resultados={27}
      alLimpiar={alLimpiar}
      {...propiedades}
    >
      <label>
        Estado
        <select />
      </label>
    </BarraFiltros>,
  );
  return alLimpiar;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('BarraFiltros', () => {
  it('en escritorio deja el conteo, el buscador y los filtros en línea y limpia con un botón', () => {
    const alLimpiar = montar();

    expect(screen.getByText('27 pólizas')).toBeInTheDocument();
    expect(screen.getByLabelText('Estado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Filtros/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(alLimpiar).toHaveBeenCalledOnce();
  });

  it('en escritorio «Limpiar filtros» solo aparece con filtros activos', () => {
    montar({ hayFiltros: false });

    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument();
  });

  it('en el teléfono pliega los filtros en un botón con su número y abre la hoja', () => {
    simularTelefono(true);
    const alLimpiar = montar();

    expect(screen.getByLabelText('Buscar')).toBeInTheDocument();
    expect(screen.queryByLabelText('Estado')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Filtros, 2 activos' }));

    const hoja = screen.getByRole('dialog', { name: 'Filtros' });
    expect(hoja).toContainElement(screen.getByLabelText('Estado'));

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    expect(alLimpiar).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Ver 27 resultados' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sin campos de filtro no ofrece el botón «Filtros»', () => {
    simularTelefono(true);
    render(
      <BarraFiltros conteo={<p>9 recibos</p>} activos={0} hayFiltros={false} alLimpiar={vi.fn()} />,
    );

    expect(screen.queryByRole('button', { name: /Filtros/ })).not.toBeInTheDocument();
  });

  it('muestra un chip por filtro activo que se quita con su «×» y «Limpiar todo»', () => {
    const quitarEstado = vi.fn();
    const alLimpiar = montar({
      chips: [
        { clave: 'estado', etiqueta: 'Estado: Vigente', alQuitar: quitarEstado },
        { clave: 'cliente', etiqueta: 'Cliente: Ana Pérez', alQuitar: vi.fn() },
      ],
    });

    const lista = screen.getByRole('list', { name: 'Filtros aplicados' });
    expect(lista.querySelectorAll('li')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtro Estado: Vigente' }));
    expect(quitarEstado).toHaveBeenCalledOnce();

    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar todo' }));
    expect(alLimpiar).toHaveBeenCalledOnce();
  });

  it('sin chips no pinta la lista de filtros aplicados', () => {
    montar({ chips: [] });

    expect(screen.queryByRole('list', { name: 'Filtros aplicados' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeInTheDocument();
  });
});
