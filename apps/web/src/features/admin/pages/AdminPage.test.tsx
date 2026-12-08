import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useIndicadores, useSaldoOperadora } from '@/features/dashboard/hooks';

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
vi.mock('@/features/catalogos/CatalogosTab', () => ({
  CatalogosTab: () => <p>Catálogos del sistema</p>,
}));
vi.mock('@/features/sistema/SistemaTab', () => ({
  SistemaTab: () => <p>Salud del sistema</p>,
}));
vi.mock('@/features/dashboard/components/SaludAnclaje', () => ({
  SaludAnclaje: () => <p>Salud del anclaje</p>,
}));
vi.mock('@/features/dashboard/components/RecibosAnclaje', () => ({
  RecibosAnclaje: () => <p>Recibos en la cadena</p>,
}));
vi.mock('@/features/dashboard/hooks', () => ({
  useIndicadores: vi.fn(),
  useSaldoOperadora: vi.fn(),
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

function navAdmin() {
  return within(screen.getByRole('navigation', { name: 'Secciones de administración' }));
}

beforeEach(() => {
  vi.mocked(useResumenAdmin).mockReturnValue({
    usuarios: { total: 4, activos: 3 },
    eventosHoy: 12,
    eventosSemana: 57,
    aseguradoras: 6,
  });
  vi.mocked(useIndicadores).mockReturnValue({
    data: { recibos: { anclados: 8, enProceso: 1, fallidos: 0 } },
  } as unknown as ReturnType<typeof useIndicadores>);
  vi.mocked(useSaldoOperadora).mockReturnValue({
    data: { disponible: true, pol: '120', umbralPol: '50', bajoUmbral: false },
  } as unknown as ReturnType<typeof useSaldoOperadora>);
});

afterEach(cleanup);

describe('AdminPage', () => {
  it('abre con «Admin.» y la pestaña Usuarios por defecto, incrustada en el hub', async () => {
    montar();

    expect(screen.getByRole('heading', { level: 1, name: 'Admin.' })).toBeInTheDocument();
    expect(pestana('Usuarios')).toHaveAttribute('aria-current', 'page');
    expect(pestana('Bitácora')).not.toHaveAttribute('aria-current');
    expect(await screen.findByText('Cuentas del personal (en el hub)')).toBeInTheDocument();
    expect(screen.queryByText('Registros de auditoría')).not.toBeInTheDocument();
  });

  it('tiene seis pestañas: Usuarios, Bitácora, Aseguradoras, Catálogos, Anclaje y Sistema', () => {
    montar();

    expect(navAdmin().getAllByRole('link')).toHaveLength(6);
    for (const texto of [
      'Usuarios',
      'Bitácora',
      'Aseguradoras',
      'Catálogos',
      'Anclaje',
      'Sistema',
    ]) {
      expect(navAdmin().getByRole('link', { name: new RegExp(`^${texto}`) })).toBeInTheDocument();
    }
    expect(
      navAdmin().queryByRole('link', { name: new RegExp('Seguridad') }),
    ).not.toBeInTheDocument();
  });

  it('monta la pestaña Sistema desde la URL', async () => {
    montar('/admin?pestana=sistema');

    expect(pestana('Sistema')).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('Salud del sistema')).toBeInTheDocument();
  });

  it('monta la pestaña Catálogos desde la URL', async () => {
    montar('/admin?pestana=catalogos');

    expect(pestana('Catálogos')).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('Catálogos del sistema')).toBeInTheDocument();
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

  it('respeta la pestaña de la URL', async () => {
    montar('/admin?pestana=aseguradoras');

    expect(pestana('Aseguradoras')).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('Catálogo de aseguradoras')).toBeInTheDocument();
  });

  it('cambia de pestaña, la deja en la URL y «atrás» vuelve a la anterior', async () => {
    montar();
    await screen.findByText(/Cuentas del personal/);

    fireEvent.click(pestana('Bitácora'));

    expect(await screen.findByText('Registros de auditoría')).toBeInTheDocument();
    expect(screen.queryByText(/Cuentas del personal/)).not.toBeInTheDocument();
    expect(pestana('Bitácora')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('ubicacion')).toHaveTextContent('/admin?pestana=bitacora');

    fireEvent.click(screen.getByRole('button', { name: 'Atrás' }));

    expect(await screen.findByText(/Cuentas del personal/)).toBeInTheDocument();
  });

  it('con una pestaña desconocida vuelve a Usuarios', async () => {
    montar('/admin?pestana=seguridad');

    expect(pestana('Usuarios')).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText(/Cuentas del personal/)).toBeInTheDocument();
  });
});

describe('AdminPage · anclaje', () => {
  it('monta la salud del anclaje y los recibos de la cadena', async () => {
    montar('/admin?pestana=anclaje');

    expect(pestana('Anclaje')).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('Salud del anclaje')).toBeInTheDocument();
    expect(await screen.findByText('Recibos en la cadena')).toBeInTheDocument();
  });

  it('dice sus alertas en el texto de la píldora, no solo con color', () => {
    vi.mocked(useIndicadores).mockReturnValue({
      data: { recibos: { anclados: 8, enProceso: 1, fallidos: 2 } },
    } as unknown as ReturnType<typeof useIndicadores>);
    vi.mocked(useSaldoOperadora).mockReturnValue({
      data: { disponible: true, pol: '10', umbralPol: '50', bajoUmbral: true },
    } as unknown as ReturnType<typeof useSaldoOperadora>);
    montar();

    expect(screen.getByRole('link', { name: /^Anclaje/ })).toHaveAccessibleName(
      /2 recibos fallidos · saldo bajo/,
    );
  });

  it('sin alertas la píldora se llama solo «Anclaje»', () => {
    montar();

    expect(pestana('Anclaje')).toHaveAccessibleName('Anclaje');
  });
});
