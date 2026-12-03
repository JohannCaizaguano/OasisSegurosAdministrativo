import * as XLSX from 'xlsx';

import { mapearYValidar } from '../../domain/filas';
import { plantillaDe } from '../../domain/plantilla';
import { SheetJsLectorHojasAdapter } from './lector-hojas-sheetjs.adapter';

const lector = new SheetJsLectorHojasAdapter();

function csv(filas: string[]): Buffer {
  return Buffer.from(`${filas.join('\n')}\n`, 'utf8');
}

function libroXlsx(filas: unknown[][]): Buffer {
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), 'Hoja1');
  const salida: unknown = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' });
  return Buffer.isBuffer(salida) ? salida : Buffer.from(salida as Uint8Array);
}

const ENCABEZADOS =
  'tipoIdentificacion,identificacion,nombres,apellidos,razonSocial,email,telefono';

describe('SheetJsLectorHojasAdapter (HU-34, D9)', () => {
  it('lee un CSV real con 3 filas válidas y 2 inválidas y las deja listas para validar', async () => {
    const archivo = {
      nombre: 'clientes.csv',
      contenido: csv([
        ENCABEZADOS,
        'CEDULA,1710034065,Ana,Pérez,,ana@example.com,0991234567',
        'RUC,1790000001001,,,Acme S.A.,ventas@acme.com,',
        'PASAPORTE,ab123,Luis,Mora,,luis@example.com,',
        'CEDULA,1710034065,Ana,Pérez,,no-es-correo,',
        'OTRO,1710034065,Ana,Pérez,,ana@example.com,',
      ]),
    };

    const hoja = await lector.leer(archivo);
    const resultado = mapearYValidar(hoja, 'CLIENTES');

    expect(hoja.filasDeDatos).toBe(5);
    expect(resultado.total).toBe(5);
    if (resultado.tipo !== 'CLIENTES') throw new Error('tipo inesperado');
    expect(resultado.filas).toHaveLength(3);
    expect(resultado.errores).toEqual([
      expect.objectContaining({ fila: 5, columna: 'email' }),
      expect.objectContaining({ fila: 6, columna: 'tipoIdentificacion' }),
    ]);
  });

  it('conserva las fechas dd/mm/aaaa del CSV sin convertirlas a número de serie', async () => {
    const archivo = {
      nombre: 'polizas.csv',
      contenido: csv([
        'numero,identificacionCliente,rucAseguradora,ramo,primaTotal,fechaInicio,fechaFin,numeroCuotas',
        'POL-001,1710034065,1790000001001,VIDA,1200.00,01/02/2026,31/12/2026,1',
      ]),
    };

    const resultado = mapearYValidar(await lector.leer(archivo), 'POLIZAS');

    if (resultado.tipo !== 'POLIZAS') throw new Error('tipo inesperado');
    expect(resultado.filas[0].datos.fechaInicio).toBe('2026-02-01');
  });

  it('cuenta 5 001 filas de datos en un CSV grande aunque la lectura se recorte', async () => {
    const filas = [ENCABEZADOS];
    for (let indice = 0; indice < 5001; indice += 1) {
      filas.push(`CEDULA,1710034065,Ana,Pérez,,ana${indice}@example.com,`);
    }

    const hoja = await lector.leer({ nombre: 'grande.csv', contenido: csv(filas) });

    expect(hoja.filasDeDatos).toBe(5001);
    expect(hoja.filas).toHaveLength(5000);
  });

  it('detecta más de 5 000 filas en un .xlsx con el rango completo', async () => {
    const filas: unknown[][] = [['numero']];
    for (let indice = 0; indice < 5001; indice += 1) {
      filas.push([`POL-${indice}`]);
    }

    const hoja = await lector.leer({ nombre: 'polizas.xlsx', contenido: libroXlsx(filas) });

    expect(hoja.filasDeDatos).toBe(5001);
  });

  it('genera la plantilla .xlsx con encabezados, ejemplo y hoja «Instrucciones»', async () => {
    const plantilla = plantillaDe('POLIZAS', 'xlsx');
    const contenido = await lector.escribir(plantilla.hojas, 'xlsx');

    expect(plantilla.nombre).toBe('plantilla-polizas.xlsx');
    const libro = XLSX.read(contenido, { type: 'buffer' });
    expect(libro.SheetNames).toEqual(['Polizas', 'Instrucciones']);

    const hoja = await lector.leer({ nombre: plantilla.nombre, contenido });
    expect(hoja.encabezados).toEqual(plantilla.hojas[0].filas[0]);
    expect(hoja.filas[0]).toEqual(plantilla.hojas[0].filas[1]);
    expect(hoja.filasDeDatos).toBe(1);
  });

  it('genera la plantilla .csv con una sola hoja', async () => {
    const plantilla = plantillaDe('CLIENTES', 'csv');
    const contenido = await lector.escribir(plantilla.hojas, 'csv');

    expect(plantilla.nombre).toBe('plantilla-clientes.csv');
    expect(contenido.toString('utf8')).toContain('tipoIdentificacion');
    expect(contenido.toString('utf8')).toContain('1710034065');
  });

  it('rechaza un archivo que no es .xlsx ni .csv', async () => {
    await expect(
      lector.leer({ nombre: 'clientes.txt', contenido: Buffer.from('hola') }),
    ).rejects.toMatchObject({ codigo: 'REGLA_NEGOCIO', detalles: { motivo: 'ARCHIVO_INVALIDO' } });
  });

  it('rechaza un .xlsx sin la firma ZIP', async () => {
    await expect(
      lector.leer({ nombre: 'clientes.xlsx', contenido: Buffer.from('no es un libro') }),
    ).rejects.toMatchObject({ codigo: 'REGLA_NEGOCIO' });
  });

  it('rechaza un .xlsx con macros', async () => {
    const contenido = Buffer.concat([libroXlsx([['numero']]), Buffer.from('vbaProject.bin')]);

    await expect(lector.leer({ nombre: 'clientes.xlsx', contenido })).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      message: expect.stringContaining('macros'),
    });
  });

  it('rechaza un .csv que no está en UTF-8', async () => {
    await expect(
      lector.leer({ nombre: 'clientes.csv', contenido: Buffer.from([0xff, 0xfe, 0x00, 0x41]) }),
    ).rejects.toMatchObject({ codigo: 'REGLA_NEGOCIO' });
  });
});
