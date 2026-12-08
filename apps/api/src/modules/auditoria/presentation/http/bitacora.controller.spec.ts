import { listarBitacoraQuerySchema } from '@oasis/shared';

import type {
  ListarBitacoraUseCase,
  ListarUsuariosBitacoraUseCase,
} from '../../application/use-cases/auditoria.use-cases';
import { BitacoraController } from './bitacora.controller';

const REGISTRO = {
  id: '11111111-1111-4111-8111-111111111111',
  usuarioId: null,
  usuarioEmail: null,
  usuario: null,
  accion: 'CAMBIAR_ESTADO',
  entidad: 'Poliza',
  entidadId: '22222222-2222-4222-8222-222222222222',
  ip: null,
  detalle: { origen: 'SISTEMA' },
  creadoEn: '2026-12-05T05:05:00.000Z',
};

function crear(listar = jest.fn().mockResolvedValue({ items: [REGISTRO], total: 1 })) {
  const controlador = new BitacoraController(
    { ejecutar: listar } as unknown as ListarBitacoraUseCase,
    { ejecutar: jest.fn() } as unknown as ListarUsuariosBitacoraUseCase,
  );
  return { controlador, listar };
}

describe('BitacoraController.exportar (HU-85)', () => {
  it('respeta los filtros del listado y exporta como CSV seguro', async () => {
    const { controlador, listar } = crear();

    const csv = await controlador.exportar(
      listarBitacoraQuerySchema.parse({
        accion: 'CAMBIAR_ESTADO',
        entidad: 'Poliza',
        desde: '2026-12-01',
        hasta: '2026-12-07',
      }),
    );

    expect(listar).toHaveBeenCalledWith({
      pagina: 1,
      porPagina: 10_000,
      usuarioId: undefined,
      accion: 'CAMBIAR_ESTADO',
      entidad: 'Poliza',
      entidadId: undefined,
      desde: '2026-12-01',
      hasta: '2026-12-07',
    });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Fecha;Usuario;Acción;Entidad');
    expect(csv).toContain(';Sistema;CAMBIAR_ESTADO;Poliza;');
  });

  it('neutraliza una celda que Excel interpretaría como fórmula', async () => {
    const { controlador } = crear(
      jest.fn().mockResolvedValue({
        items: [
          {
            ...REGISTRO,
            usuarioEmail: '=HYPERLINK("x")',
          },
        ],
        total: 1,
      }),
    );

    const csv = await controlador.exportar(listarBitacoraQuerySchema.parse({}));

    expect(csv).toContain(`'=HYPERLINK`);
  });
});
