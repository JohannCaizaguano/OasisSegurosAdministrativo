import { generarCsvSeguro } from './generar-csv';

describe('generarCsvSeguro', () => {
  it('incluye BOM UTF-8 y usa punto y coma como separador', () => {
    const csv = generarCsvSeguro(
      ['Fecha', 'Monto', 'Cliente'],
      [['2026-12-01', '120.50', 'María Pérez']],
    );

    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lineas = csv.slice(1).split('\r\n');
    expect(lineas[0]).toBe('Fecha;Monto;Cliente');
    expect(lineas[1]).toBe('2026-12-01;120.50;María Pérez');
  });

  it('neutraliza inyección de fórmulas con prefijo de comilla simple', () => {
    const csv = generarCsvSeguro(
      ['Col1', 'Col2', 'Col3', 'Col4', 'Col5', 'Col6'],
      [['=SUM(A1:A2)', '+1+1', '-2+3', '@HYPERLINK("x")', '\tcmd', '\rcmd']],
    );

    const fila = csv.slice(1).split('\r\n')[1];
    expect(fila).toContain("'=SUM(A1:A2)");
    expect(fila).toContain("'+1+1");
    expect(fila).toContain("'-2+3");
    expect(fila).toContain('\'"@HYPERLINK'.replace('"', ''));
    expect(fila).toContain("'\tcmd");
    expect(fila).toContain("'\rcmd");
  });

  it('escapa comillas dobles, punto y coma y saltos de línea', () => {
    const csv = generarCsvSeguro(
      ['Nombre', 'Nota'],
      [['Empresa "Oasis"; S.A.', 'Línea 1\nLínea 2']],
    );

    const sinBom = csv.slice(1);
    expect(sinBom).toBe('Nombre;Nota\r\n"Empresa ""Oasis""; S.A.";"Línea 1\nLínea 2"');
  });

  it('convierte null y undefined en celdas vacías', () => {
    const csv = generarCsvSeguro(['A', 'B', 'C'], [[null, undefined, 42]]);

    const fila = csv.slice(1).split('\r\n')[1];
    expect(fila).toBe(';;42');
  });
});
