import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { SolicitudTitular } from '../../domain/solicitud-titular';
import type { SolicitudesTitularRepositoryPort } from '../ports/solicitudes-titular.repository.port';
import {
  ListarMisSolicitudesUseCase,
  RegistrarMiSolicitudUseCase,
} from './mis-solicitudes.use-cases';
import { RegistrarSolicitudUseCase } from './registrar-solicitud.use-case';
import { ListarSolicitudesUseCase } from './listar-solicitudes.use-case';

const CLIENTE = '22222222-2222-4222-8222-222222222222';
const AHORA = new Date('2026-12-01T15:00:00.000Z');
const reloj: ClockPort = { ahora: () => AHORA };

function solicitud(clienteId = CLIENTE): SolicitudTitular {
  return SolicitudTitular.nueva({
    id: '11111111-1111-4111-8111-111111111111',
    clienteId,
    clienteNombre: 'Ana Pérez',
    tipo: 'ACCESO',
    recibidaEn: AHORA,
  });
}

function crear() {
  const crearSolicitud = jest.fn(async (nueva: SolicitudTitular) => nueva);
  const listar = jest.fn().mockResolvedValue({ items: [solicitud()], total: 1 });
  const repo = {
    buscarCliente: jest.fn().mockResolvedValue({ id: CLIENTE, nombre: 'Ana Pérez' }),
    crear: crearSolicitud,
    listar,
  } as unknown as SolicitudesTitularRepositoryPort;
  const registrar = new RegistrarSolicitudUseCase(repo, reloj);
  return {
    registrarMi: new RegistrarMiSolicitudUseCase(registrar),
    listarMis: new ListarMisSolicitudesUseCase(new ListarSolicitudesUseCase(repo)),
    crearSolicitud,
    listar,
  };
}

describe('RegistrarMiSolicitudUseCase (HU-84)', () => {
  it('registra la solicitud del cliente autenticado con el plazo de 10 días', async () => {
    const { registrarMi, crearSolicitud } = crear();

    const creada = await registrarMi.ejecutar(CLIENTE, {
      tipo: 'RECTIFICACION',
      detalle: 'Corregir el teléfono',
    });

    expect(crearSolicitud).toHaveBeenCalledWith(
      expect.objectContaining({
        clienteId: CLIENTE,
        detalleCliente: 'Corregir el teléfono',
        nota: null,
      }),
    );
    expect(creada.venceEn).toBe('2026-12-11T15:00:00.000Z');
  });

  it('un usuario sin cliente propio no puede registrar solicitudes (RN-07)', async () => {
    const { registrarMi, crearSolicitud } = crear();

    await expect(registrarMi.ejecutar(null, { tipo: 'ACCESO' })).rejects.toMatchObject({
      codigo: 'PROHIBIDO',
    });
    expect(crearSolicitud).not.toHaveBeenCalled();
  });
});

describe('ListarMisSolicitudesUseCase (HU-84)', () => {
  it('filtra siempre por el cliente del token (RN-07)', async () => {
    const { listarMis, listar } = crear();

    const pagina = await listarMis.ejecutar(CLIENTE, { page: 1, pageSize: 20 });

    expect(listar).toHaveBeenCalledWith({
      clienteId: CLIENTE,
      tipo: undefined,
      estado: undefined,
      q: undefined,
      pagina: 1,
      porPagina: 20,
    });
    expect(pagina.total).toBe(1);
  });

  it('un usuario sin cliente propio no puede listar (RN-07)', async () => {
    const { listarMis, listar } = crear();

    await expect(listarMis.ejecutar(null, { page: 1, pageSize: 20 })).rejects.toMatchObject({
      codigo: 'PROHIBIDO',
    });
    expect(listar).not.toHaveBeenCalled();
  });
});
