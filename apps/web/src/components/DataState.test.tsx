import { Users } from 'lucide-react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { AvisoError, AvisoVacio, EsqueletoTabla } from './DataState';

afterEach(cleanup);

describe('AvisoVacio', () => {
  it('pinta título, descripción y acción', () => {
    render(
      <AvisoVacio descripcion="Pruebe con otro filtro." accion={<button>Quitar filtro</button>}>
        Sin datos
      </AvisoVacio>,
    );

    expect(screen.getByText('Sin datos')).toBeInTheDocument();
    expect(screen.getByText('Pruebe con otro filtro.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quitar filtro' })).toBeInTheDocument();
  });

  it('sigue funcionando solo con el título', () => {
    render(<AvisoVacio>Sin datos</AvisoVacio>);

    expect(screen.getByText('Sin datos')).toBeInTheDocument();
  });

  it('pone el icono en un círculo de fondo secundario', () => {
    const { container } = render(<AvisoVacio>Sin datos</AvisoVacio>);

    expect(container.querySelector('svg')?.parentElement).toHaveClass(
      'rounded-full',
      'bg-secondary',
    );
  });
});

describe('AvisoVacio con icono propio', () => {
  it('admite el icono de la sección en un círculo doble', () => {
    const { container } = render(<AvisoVacio icono={Users}>Sin clientes</AvisoVacio>);

    const icono = container.querySelector('svg.lucide-users');
    expect(icono).not.toBeNull();
    expect(icono?.parentElement?.parentElement).toHaveClass('rounded-full');
  });
});

describe('AvisoError', () => {
  it('anuncia el mensaje y ofrece reintentar', () => {
    render(<AvisoError error={new Error('Sin conexión')} alReintentar={() => undefined} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Sin conexión');
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});

describe('EsqueletoTabla', () => {
  it('dibuja filas con avatar y dos líneas, ocultas a los lectores', () => {
    const { container } = render(<EsqueletoTabla filas={2} />);

    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.firstChild?.childNodes).toHaveLength(2);
    expect(container.querySelectorAll('.rounded-full.size-10')).toHaveLength(2);
  });
});
