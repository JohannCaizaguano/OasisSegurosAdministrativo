import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { useAbiertoDesdeUrl } from './use-abierto-desde-url';

function Sonda() {
  const [abierto] = useAbiertoDesdeUrl();
  const { search } = useLocation();
  return (
    <p>
      {abierto ? 'abierto' : 'cerrado'} · «{search}»
    </p>
  );
}

function montar(ruta: string) {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Sonda />
    </MemoryRouter>,
  );
}

describe('useAbiertoDesdeUrl', () => {
  it('abre con ?nuevo=1 y consume el parámetro sin tocar los demás', async () => {
    montar('/pagos?nuevo=1&estado=REGISTRADO');
    expect(await screen.findByText('abierto · «?estado=REGISTRADO»')).toBeInTheDocument();
  });

  it('sin el parámetro queda cerrado', () => {
    montar('/pagos?estado=REGISTRADO');
    expect(screen.getByText('cerrado · «?estado=REGISTRADO»')).toBeInTheDocument();
  });
});
