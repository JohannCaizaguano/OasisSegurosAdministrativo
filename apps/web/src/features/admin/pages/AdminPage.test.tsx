import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useResumenAdmin } from '../hooks';
import { AdminPage } from './AdminPage';

vi.mock('@/features/usuarios/pages/UsuariosPage', () => ({
  UsuariosPage: ({ incrustada }: { incrustada?: boolean }) => (
    <p>{`Cuentas del personal${incrustada ? ' (en el hub)' : ''}`}</p>
  ),
}));
vi.mock('@/features/auditoria/pages/BitacoraPage', () => ({
  BitacoraPage: () => <p>Registros de auditoría</p>,
}));
vi.mock('@/features/aseguradoras/pages/AseguradorasPage', () => ({
  AseguradorasPage: () => <p>Catálogo de aseguradoras</p>,
}));
vi.mock('../hooks', () => ({ useResumenAdmin: vi.fn() }));

function Ubicacion() {
  const { pathname, search } = useLocation();
  const navegar = useNavigate();
  return (
    <>
      <span data-testid="ubicacion">{`${pathname}${search}`}</span>
      <button type="button" onClick={() => void navegar(-1)}>
        Atrás
      </button>
    </>
  );
}

function montar(ruta = '/admin') {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route
          path="/admin"
          element={
            <>
              <AdminPage />
              <Ubicacion />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

function pestana(nombre: string) {
  return screen.getByRole('link', { name: new RegExp(`^${nombre}`) });
}

beforeEach(() => {
  vi.mocked(useResumenAdmin).mockReturnValue({
    usuarios: { total: 4, activos: 3 },
    eventosHoy: 12,
    eventosSemana: 57,
    aseguradoras: 6,
  });
});

afterEach(cleanup);

describe('AdminPage', () => {
  it('abre con «Admin.» y la pestaña Usuarios por defecto, incrustada en el hub', () => {
    montar();

    expect(screen.getByRole('heading', { level: 1, name: 'Admin.' })).toBeInTheDocument();
    expect(pestana('Usuarios')).toHaveAttribute('aria-current', 'page');
    expect(pestana('Bitácora')).not.toHaveAttribute('aria-current');
    expect(screen.getByText('Cuentas del personal (en el hub)')).toBeInTheDocument();
    expect(screen.queryByText('Registros de auditoría')).not.toBeInTheDocument();
  });

  it('resume el hub con cifras reales y cada pestaña lleva su contador', () => {
    montar();

    const resumen = screen.getByTestId('resumen-admin');
    expect(resumen).toHaveTextContent('3 usuarios activos de 4');
    expect(resumen).toHaveTextContent('12 eventos hoy');
    expect(resumen).toHaveTextContent('6 aseguradoras');
    expect(within(pestana('Usuarios')).getByText('4')).toBeInTheDocument();
    expect(within(pestana('Bitácora')).getByText('57')).toBeInTheDocument();
    expect(within(pestana('Aseguradoras')).getByText('6')).toBeInTheDocument();
  });

  it('sin datos todavía no muestra contadores', () => {
    vi.mocked(useResumenAdmin).mockReturnValue({});
    montar();

    expect(pestana('Usuarios')).toHaveAccessibleName('Usuarios');
  });

  it('respeta la pestaña de la URL', () => {
    montar('/admin?pestana=aseguradoras');

    expect(pestana('Aseguradoras')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Catálogo de aseguradoras')).toBeInTheDocument();
  });

  it('cambia de pestaña, la deja en la URL y «atrás» vuelve a la anterior', () => {
    montar();

    fireEvent.click(pestana('Bitácora'));

    expect(screen.getByText('Registros de auditoría')).toBeInTheDocument();
    expect(screen.queryByText(/Cuentas del personal/)).not.toBeInTheDocument();
    expect(pestana('Bitácora')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('ubicacion')).toHaveTextContent('/admin?pestana=bitacora');

    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));

    expect(screen.getByText(/Cuentas del personal/)).toBeInTheDocument();
  });

  it('con una pestaña desconocida vuelve a Usuarios', () => {
    montar('/admin?pestana=seguridad');

    expect(pestana('Usuarios')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText(/Cuentas del personal/)).toBeInTheDocument();
  });
});
