import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { EstadoInsignia } from './EstadoInsignia';
import { ListaDatos, type ColumnaLista, type FilaLista } from './ListaDatos';
import { Plazo } from './Plazo';

afterEach(cleanup);

const COLUMNAS: ColumnaLista[] = [
  { clave: 'ramo', encabezado: 'Ramo' },
  { clave: 'aseguradora', encabezado: 'Aseguradora', oculta: 'medio' },
  { clave: 'vigencia', encabezado: 'Vigencia', oculta: 'angosta' },
  { clave: 'estado', encabezado: 'Estado' },
  { clave: 'prima', encabezado: 'Prima', alineacion: 'derecha' },
];

const FILAS: FilaLista[] = [
  {
    id: 'poliza-1',
    identidad: {
      titulo: 'POL-2026-0001',
      apoyo: 'María Guaman',
      avatar: { texto: 'MG' },
    },
    celdas: [
      'Vehículos',
      'Seguros Sucre',
      <Plazo key="vigencia" fecha="2020-01-01" />,
      <EstadoInsignia key="estado" dominio="poliza" estado="EN_MORA" />,
      '$120,00',
    ],
  },
];

describe('ListaDatos', () => {
  it('nombra la tabla con su etiqueta accesible', () => {
    render(<ListaDatos columnas={COLUMNAS} filas={FILAS} etiqueta="Pólizas" />);

    expect(screen.getByRole('table', { name: 'Pólizas' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Ramo' })).toBeInTheDocument();
  });

  it('pinta la identidad con avatar e iniciales', () => {
    render(<ListaDatos columnas={COLUMNAS} filas={FILAS} etiqueta="Pólizas" />);

    expect(screen.getByText('POL-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('María Guaman')).toBeInTheDocument();

    const avatar = screen.getByText('MG');
    expect(avatar).toHaveAttribute('aria-hidden', 'true');
    expect(avatar).toHaveClass('rounded-full');
    expect(avatar).toHaveClass('size-10');
  });

  it('usa la esquina del avatar cuadrado cuando se pide', () => {
    const filas: FilaLista[] = [
      {
        id: 'poliza-2',
        identidad: {
          titulo: 'Transportes Ilaló S.A.',
          avatar: { texto: 'TI', forma: 'cuadrado' },
        },
        celdas: ['Equipos', '—', '—', '—', '$0,00'],
      },
    ];

    render(<ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Pólizas" />);

    expect(screen.getByText('TI')).toHaveClass('rounded-sm');
  });

  it('pinta sin avatar cuando la fila no lo trae', () => {
    const filas: FilaLista[] = [
      {
        id: 'poliza-3',
        identidad: { titulo: 'POL-2026-0003' },
        celdas: ['Vida', 'Sucre', '—', 'Vigente', '$10,00'],
      },
    ];

    render(<ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Pólizas" />);

    expect(screen.getByText('POL-2026-0003')).toBeInTheDocument();
    expect(screen.queryByText('MG')).not.toBeInTheDocument();
  });

  it('pinta las celdas: ramo, estado «En mora» y plazo', () => {
    render(<ListaDatos columnas={COLUMNAS} filas={FILAS} etiqueta="Pólizas" />);

    expect(screen.getByText('Vehículos')).toBeInTheDocument();
    expect(screen.getByText('En mora')).toBeInTheDocument();
    expect(screen.getByText(/Venció hace/)).toBeInTheDocument();
  });

  it('oculta las columnas secundarias con su clase de punto de quiebre', () => {
    render(<ListaDatos columnas={COLUMNAS} filas={FILAS} etiqueta="Pólizas" />);

    const aseguradora = screen.getByRole('columnheader', { name: 'Aseguradora' });
    expect(aseguradora).toHaveClass('hidden');
    expect(aseguradora).toHaveClass('riel:table-cell');
    expect(screen.getByText('Seguros Sucre').closest('td')).toHaveClass('riel:table-cell');

    const vigencia = screen.getByRole('columnheader', { name: 'Vigencia' });
    expect(vigencia).toHaveClass('hidden');
    expect(vigencia).toHaveClass('min-[980px]:table-cell');
    expect(screen.getByText(/Venció hace/).closest('td')).toHaveClass('min-[980px]:table-cell');
  });

  it('alinea a la derecha las columnas que lo piden', () => {
    render(<ListaDatos columnas={COLUMNAS} filas={FILAS} etiqueta="Pólizas" />);

    expect(screen.getByRole('columnheader', { name: 'Prima' })).toHaveClass('text-right');
    expect(screen.getByText('$120,00').closest('td')).toHaveClass('text-right');
  });

  it('expone el orden de la columna y admite un encabezado interactivo', () => {
    const columnas: ColumnaLista[] = [
      {
        clave: 'vigencia',
        encabezado: <button type="button">Vigencia</button>,
        ariaSort: 'ascending',
      },
    ];

    render(
      <ListaDatos
        columnas={columnas}
        filas={[{ id: 'p1', identidad: { titulo: 'POL-1' }, celdas: ['—'] }]}
        etiqueta="Pólizas"
      />,
    );

    expect(screen.getByRole('columnheader', { name: 'Vigencia' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    expect(screen.getByRole('button', { name: 'Vigencia' })).toBeInTheDocument();
  });

  it('no se monta sin filas', () => {
    const { container } = render(<ListaDatos columnas={COLUMNAS} filas={[]} etiqueta="Pólizas" />);

    expect(container.firstChild).toBeNull();
  });

  it('da el ancho sobrante a la identidad y trunca título y apoyo con su texto completo', () => {
    render(<ListaDatos columnas={COLUMNAS} filas={FILAS} etiqueta="Pólizas" />);

    const celda = screen.getByText('POL-2026-0001').closest('td') as HTMLElement;
    expect(celda).toHaveClass('w-full');
    expect(celda).toHaveClass('min-w-0');
    expect(celda).toHaveClass('col-span-2');
    // En escritorio la identidad no ensancha la tabla: toma el sobrante y trunca.
    expect(celda).toHaveClass('riel:max-w-0');

    const titulo = screen.getByText('POL-2026-0001');
    expect(titulo).toHaveClass('truncate');
    expect(titulo).toHaveAttribute('title', 'POL-2026-0001');

    const apoyo = screen.getByText('María Guaman');
    expect(apoyo).toHaveClass('truncate');
    expect(apoyo).toHaveAttribute('title', 'María Guaman');

    // Las columnas de dato no se estiran: su ancho es el de su contenido.
    expect(screen.getByText('Vehículos').closest('td')).toHaveClass('riel:w-px');
  });

  it('usa el texto explícito como title cuando el título es un nodo', () => {
    const filas: FilaLista[] = [
      {
        id: 'poliza-4',
        identidad: {
          titulo: <a href="/polizas/4">POL-2026-0004</a>,
          tituloTexto: 'POL-2026-0004',
        },
        celdas: ['Vida', 'Sucre', '—', 'Vigente', '$10,00'],
      },
    ];

    render(<ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Pólizas" />);

    const enlace = screen.getByRole('link', { name: 'POL-2026-0004' });
    expect(enlace.closest('[title]')).toHaveAttribute('title', 'POL-2026-0004');
  });

  it('en el teléfono la fila es una tarjeta de dos líneas y desde 760 px vuelve a ser tabla', () => {
    const { container } = render(
      <ListaDatos columnas={COLUMNAS} filas={FILAS} etiqueta="Pólizas" />,
    );

    const tabla = screen.getByRole('table', { name: 'Pólizas' });
    expect(tabla).toHaveClass('block');
    expect(tabla).toHaveClass('riel:table');
    expect(tabla).toHaveClass('w-full');

    const cabecera = container.querySelector('thead') as HTMLElement;
    expect(cabecera).toHaveClass('hidden');
    expect(cabecera).toHaveClass('riel:table-header-group');

    const cuerpo = container.querySelector('tbody') as HTMLElement;
    expect(cuerpo).toHaveClass('block');
    expect(cuerpo).toHaveClass('riel:table-row-group');

    const fila = screen.getByText('POL-2026-0001').closest('tr') as HTMLElement;
    expect(fila).toHaveClass('grid');
    expect(fila).toHaveClass('riel:table-row');
    expect(fila).not.toHaveClass('h-16');
    expect(fila).toHaveClass('riel:h-16');
  });

  it('deja tres celdas en el teléfono: identidad, estado y acción', () => {
    const columnas: ColumnaLista[] = [
      { clave: 'vigencia', encabezado: 'Vigencia', oculta: 'escritorio' },
      { clave: 'estado', encabezado: 'Estado' },
      { clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' },
    ];
    const filas: FilaLista[] = [
      {
        id: 'poliza-5',
        identidad: { titulo: 'POL-2026-0005' },
        celdas: [
          '01/01/2026',
          <EstadoInsignia key="estado" dominio="poliza" estado="CANCELADA" />,
          <button key="acciones" type="button">
            Cuotas
          </button>,
        ],
      },
    ];

    render(<ListaDatos columnas={columnas} filas={filas} etiqueta="Pólizas" />);

    // La columna que solo existe en escritorio se oculta por debajo de 760 px.
    const vigencia = screen.getByRole('columnheader', { name: 'Vigencia' });
    expect(vigencia).toHaveClass('hidden');
    expect(vigencia).toHaveClass('riel:table-cell');
    expect(screen.getByText('01/01/2026').closest('td')).toHaveClass('hidden');

    const celdas = [...(screen.getByText('POL-2026-0005').closest('tr') as HTMLElement).children];
    const visibles = celdas.filter((celda) => !celda.className.includes('hidden'));
    expect(visibles).toHaveLength(3);
    expect(visibles[1]).toHaveTextContent('Cancelada');
    expect(visibles[2]).toHaveTextContent('Cuotas');
    expect(visibles[2]).toHaveClass('justify-self-end');
  });
});
