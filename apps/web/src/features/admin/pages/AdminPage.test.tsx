import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdminPage } from './AdminPage';

vi.mock('@/features/usuarios/pages/UsuariosPage', () => ({
  UsuariosPage: () => <p>Cuentas del personal</p>,
}));
vi.mock('@/features/auditoria/pages/BitacoraPage', () => ({
  BitacoraPage: () => <p>Registros de auditoría</p>,
}));
vi.mock('@/features/aseguradoras/pages/AseguradorasPage', () => ({
  AseguradorasPage: () => <p>Catálogo de aseguradoras</p>,
}));

function Ubicacion() {
  const { pathname, search } = useLocation();
  return <span data-testid="ubicacion">{`${pathname}${search}`}</span>;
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
  return screen.getByRole('link', { name: nombre });
}

afterEach(cleanup);

describe('AdminPage', () => {
  it('abre con «Admin.» y la pestaña Usuarios por defecto', () => {
    montar();

    expect(screen.getByRole('heading', { level: 1, name: 'Admin.' })).toBeInTheDocument();
    expect(pestana('Usuarios')).toHaveAttribute('aria-current', 'page');
    expect(pestana('Bitácora')).not.toHaveAttribute('aria-current');
    expect(screen.getByText('Cuentas del personal')).toBeInTheDocument();
    expect(screen.queryByText('Registros de auditoría')).not.toBeInTheDocument();
  });

  it('respeta la pestaña de la URL', () => {
    montar('/admin?pestana=aseguradoras');

    expect(pestana('Aseguradoras')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Catálogo de aseguradoras')).toBeInTheDocument();
  });

  it('cambia de pestaña y deja la elección en la URL', () => {
    montar();

    fireEvent.click(pestana('Bitácora'));

    expect(screen.getByText('Registros de auditoría')).toBeInTheDocument();
    expect(screen.queryByText('Cuentas del personal')).not.toBeInTheDocument();
    expect(pestana('Bitácora')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('ubicacion')).toHaveTextContent('/admin?pestana=bitacora');
  });

  it('con una pestaña desconocida vuelve a Usuarios', () => {
    montar('/admin?pestana=seguridad');

    expect(pestana('Usuarios')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Cuentas del personal')).toBeInTheDocument();
  });
});
