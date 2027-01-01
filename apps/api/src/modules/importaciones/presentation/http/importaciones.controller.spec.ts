import { idUuidParamSchema, listarImportacionesQuerySchema } from '@oasis/shared';
import type { StreamableFile } from '@nestjs/common';

import type { ConfirmarImportacionUseCase } from '../../application/use-cases/confirmar-importacion.use-case';
import type { ExportarErroresImportacionUseCase } from '../../application/use-cases/exportar-errores-importacion.use-case';
import type { GenerarPlantillaUseCase } from '../../application/use-cases/generar-plantilla.use-case';
import type { ListarImportacionesUseCase } from '../../application/use-cases/listar-importaciones.use-case';
import type { ValidarCargaUseCase } from '../../application/use-cases/validar-carga.use-case';
import type { VistaPreviaImportacionUseCase } from '../../application/use-cases/vista-previa-importacion.use-case';
import { ImportacionesController } from './importaciones.controller';

const ID = '11111111-1111-4111-8111-111111111111';

function crear(exportar: jest.Mock, listar = jest.fn().mockResolvedValue({ items: [], total: 0 })) {
  const validarCarga = jest.fn().mockResolvedValue({ validados: [], fallidos: [] });
  const controlador = new ImportacionesController(
    { ejecutar: jest.fn() } as unknown as VistaPreviaImportacionUseCase,
    { ejecutar: jest.fn() } as unknown as ConfirmarImportacionUseCase,
    { ejecutar: validarCarga } as unknown as ValidarCargaUseCase,
    { ejecutar: jest.fn() } as unknown as GenerarPlantillaUseCase,
    { ejecutar: listar } as unknown as ListarImportacionesUseCase,
    { ejecutar: exportar } as unknown as ExportarErroresImportacionUseCase,
  );
  return { controlador, listar, validarCarga };
}

async function leer(archivo: StreamableFile): Promise<string> {
  const trozos: Buffer[] = [];
  for await (const trozo of archivo.getStream()) {
    trozos.push(Buffer.from(trozo as Uint8Array));
  }
  return Buffer.concat(trozos).toString('utf8');
}

describe('ImportacionesController (HU-80)', () => {
  it('lista las importaciones con su meta de paginación', async () => {
    const listar = jest.fn().mockResolvedValue({ items: [{ id: ID }], total: 21 });
    const { controlador } = crear(jest.fn(), listar);

    const respuesta = await controlador.listar(
      listarImportacionesQuerySchema.parse({ page: '2', pageSize: '10' }),
    );

    expect(listar).toHaveBeenCalledWith({ tipo: undefined, pagina: 2, porPagina: 10 });
    expect(respuesta.meta).toEqual({ page: 2, pageSize: 10, total: 21, totalPages: 3 });
  });

  it('descarga los errores como CSV seguro con BOM, punto y coma y fórmulas neutralizadas', async () => {
    const { controlador } = crear(
      jest.fn().mockResolvedValue({
        nombreArchivo: 'clientes.xlsx',
        errores: [{ fila: 2, columna: 'email', mensaje: '=HYPERLINK("x")' }],
      }),
    );

    const archivo = await controlador.errores({ id: ID });

    const csv = await leer(archivo);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Fila;Columna;Mensaje');
    expect(csv).toContain("'=HYPERLINK");
    expect(archivo.getHeaders().type).toBe('text/csv; charset=utf-8');
    expect(archivo.getHeaders().disposition).toBe('attachment; filename="errores-clientes.csv"');
  });

  it('valida el uuid del parámetro con el esquema compartido', () => {
    expect(idUuidParamSchema.safeParse({ id: ID }).success).toBe(true);
  });
});
