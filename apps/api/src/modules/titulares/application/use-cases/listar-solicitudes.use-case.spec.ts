import type { SolicitudesTitularRepositoryPort } from '../ports/solicitudes-titular.repository.port';
import { SolicitudTitular } from '../../domain/solicitud-titular';
import { ListarSolicitudesUseCase } from './listar-solicitudes.use-case';

const CLIENTE = '22222222-2222-4222-8222-222222222222';

function solicitud(id: string, tipo: 'ACCESO' | 'ELIMINACION' = 'ACCESO') {
  return SolicitudTitular.nueva({
    id,
    clienteId: CLIENTE,
    clienteNombre: 'Ana Pérez',
    tipo,
    recibidaEn: new Date('2026-12-01T15:00:00.000Z'),
  });
}

describe('ListarSolicitudesUseCase (HU-81 y HU-84)', () => {
  it('pasa paginación y filtros al repositorio', async () => {
    const page = { items: [solicitud('11111111-1111-4111-8111-111111111111')], total: 1 };
    const solicitudes = {
      listar: jest.fn().mockResolvedValue(page),
    } as unknown as SolicitudesTitularRepositoryPort;
    const caso = new ListarSolicitudesUseCase(solicitudes);

    const resultado = await caso.ejecutar({
      tipo: 'ACCESO',
      estado: 'PENDIENTE',
      q: 'Pérez',
      pagina: 2,
      porPagina: 10,
    });

    expect(solicitudes.listar).toHaveBeenCalledWith({
      tipo: 'ACCESO',
      estado: 'PENDIENTE',
      q: 'Pérez',
      pagina: 2,
      porPagina: 10,
    });
    expect(resultado.total).toBe(1);
  });

  it('filtra por cliente cuando el que consulta es un CLIENTE (RN-07)', async () => {
    const solicitudes = {
      listar: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    } as unknown as SolicitudesTitularRepositoryPort;
    const caso = new ListarSolicitudesUseCase(solicitudes);

    await caso.ejecutar({ clienteId: CLIENTE, pagina: 1, porPagina: 20 });

    expect(solicitudes.listar).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: CLIENTE }),
    );
  });
});
