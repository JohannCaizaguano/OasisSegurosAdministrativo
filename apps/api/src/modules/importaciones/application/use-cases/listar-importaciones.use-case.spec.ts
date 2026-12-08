import type { ImportacionResumen } from '@oasis/shared';

import type {
  ImportacionesRepositoryPort,
  ImportacionConErrores,
} from '../ports/importaciones.repository.port';
import { ExportarErroresImportacionUseCase } from './exportar-errores-importacion.use-case';
import { ListarImportacionesUseCase } from './listar-importaciones.use-case';

const ID = '11111111-1111-4111-8111-111111111111';

const RESUMEN: ImportacionResumen = {
  id: ID,
  tipo: 'CLIENTES',
  nombreArchivo: 'clientes.xlsx',
  totalFilas: 10,
  exitosas: 8,
  fallidas: 2,
  creadoEn: '2026-12-02T12:00:00.000Z',
  usuarioNombre: 'Admin Oasis',
};

describe('ListarImportacionesUseCase (HU-80)', () => {
  it('devuelve la página del repositorio con sus filtros', async () => {
    const importaciones = {
      listar: jest.fn().mockResolvedValue({ items: [RESUMEN], total: 1 }),
    } as unknown as ImportacionesRepositoryPort;
    const caso = new ListarImportacionesUseCase(importaciones);

    const pagina = await caso.ejecutar({ tipo: 'CLIENTES', pagina: 2, porPagina: 20 });

    expect(importaciones.listar).toHaveBeenCalledWith({
      tipo: 'CLIENTES',
      pagina: 2,
      porPagina: 20,
    });
    expect(pagina).toEqual({ items: [RESUMEN], total: 1 });
  });
});

describe('ExportarErroresImportacionUseCase (HU-80)', () => {
  const conErrores: ImportacionConErrores = {
    nombreArchivo: 'clientes.xlsx',
    errores: [{ fila: 2, columna: 'email', mensaje: 'Correo inválido' }],
  };

  it('devuelve el nombre del archivo y solo las filas fallidas', async () => {
    const importaciones = {
      buscarErrores: jest.fn().mockResolvedValue(conErrores),
    } as unknown as ImportacionesRepositoryPort;
    const caso = new ExportarErroresImportacionUseCase(importaciones);

    await expect(caso.ejecutar(ID)).resolves.toEqual(conErrores);
  });

  it('una importación inexistente responde 404', async () => {
    const importaciones = {
      buscarErrores: jest.fn().mockResolvedValue(null),
    } as unknown as ImportacionesRepositoryPort;
    const caso = new ExportarErroresImportacionUseCase(importaciones);

    await expect(caso.ejecutar(ID)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });
});
