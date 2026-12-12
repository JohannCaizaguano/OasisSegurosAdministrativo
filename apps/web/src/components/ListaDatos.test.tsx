import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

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
    expect(celda).toHaveClass('col-span-3');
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
    expect(cuerpo).toHaveClass('grid');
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

  it('el resumen ocupa la parte izquierda de la tarjeta del teléfono y no existe en escritorio', () => {
    render(
      <ListaDatos
        columnas={COLUMNAS}
        filas={[{ ...FILAS[0], resumen: <span>$120,00 resumen</span> }]}
        etiqueta="Pólizas"
      />,
    );

    expect(screen.getByText('$120,00 resumen').closest('td')).toHaveClass('riel:hidden');
  });

  it('las filas entran escalonadas con tope de 8 y responden al cursor y al presionar', () => {
    const filas: FilaLista[] = Array.from({ length: 10 }, (_, indice) => ({
      id: `fila-${indice}`,
      identidad: { titulo: `Fila ${indice}` },
      celdas: ['—', '—', '—', '—', '—'],
    }));

    render(<ListaDatos columnas={COLUMNAS} filas={filas} etiqueta="Pólizas" />);

    const primera = screen.getByText('Fila 0').closest('tr') as HTMLElement;
    const novena = screen.getByText('Fila 8').closest('tr') as HTMLElement;
    const decima = screen.getByText('Fila 9').closest('tr') as HTMLElement;
    expect(primera).toHaveClass('animate-fila', 'riel:hover:bg-background', 'active:bg-secondary');
    expect(primera.style.animationDelay).toBe('0ms');
    expect(novena.style.animationDelay).toBe('210ms');
    expect(decima.style.animationDelay).toBe('210ms');
  });

  it('despliega bajo la fila el detalle con un botón que expone aria-expanded', () => {
    render(
      <ListaDatos
        columnas={COLUMNAS}
        filas={[{ ...FILAS[0], identidad: { titulo: 'Ana Pérez' }, detalle: <p>Dos pólizas</p> }]}
        etiqueta="Clientes"
      />,
    );

    const boton = screen.getByRole('button', { name: /Ana Pérez/ });
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Dos pólizas')).not.toBeInTheDocument();

    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByText('Dos pólizas');
    expect(boton).toHaveAttribute('aria-controls', panel.closest('[id]')?.id);

    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'false');
  });

  it('mantiene seleccionable la identidad de una fila desplegable y no la pliega al seleccionar texto', () => {
    render(
      <ListaDatos
        columnas={COLUMNAS}
        filas={[{ ...FILAS[0], identidad: { titulo: 'Ana Pérez' }, detalle: <p>Dos pólizas</p> }]}
        etiqueta="Clientes"
      />,
    );

    const boton = screen.getByRole('button', { name: /Ana Pérez/ });
    expect(boton).toHaveClass('select-text');

    const rango = document.createRange();
    rango.selectNodeContents(screen.getByText('Ana Pérez'));
    const seleccion = window.getSelection();
    seleccion?.removeAllRanges();
    seleccion?.addRange(rango);

    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    seleccion?.removeAllRanges();
  });

  it('un clic en la fila también despliega, salvo si cae en un control', () => {
    const alAccion = vi.fn();
    render(
      <ListaDatos
        columnas={[{ clave: 'acciones', encabezado: 'Acciones' }]}
        filas={[
          {
            id: 'c1',
            identidad: { titulo: 'Ana Pérez' },
            celdas: [
              <button key="a" type="button" onClick={alAccion}>
                Editar
              </button>,
            ],
            detalle: <p>Detalle</p>,
          },
        ]}
        etiqueta="Clientes"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(alAccion).toHaveBeenCalledOnce();
    expect(screen.queryByText('Detalle')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Ana Pérez').closest('tr') as HTMLElement);
    expect(screen.getByText('Detalle')).toBeInTheDocument();
  });

  it('las acciones se atenúan en escritorio y vuelven al pasar el cursor o con el foco', () => {
    render(
      <ListaDatos
        columnas={[{ clave: 'acciones', encabezado: 'Acciones', alineacion: 'derecha' }]}
        filas={[{ id: 'c1', identidad: { titulo: 'Ana' }, celdas: ['Editar'] }]}
        etiqueta="Clientes"
      />,
    );

    const celda = screen.getByText('Editar').closest('td') as HTMLElement;
    expect(celda.firstElementChild).toHaveClass(
      'riel:[&_:is(button,a):not(.text-destructive)]:opacity-70',
      'riel:group-hover:[&_:is(button,a):not(.text-destructive)]:opacity-100',
      'riel:group-focus-within:[&_:is(button,a):not(.text-destructive)]:opacity-100',
    );
  });
});
