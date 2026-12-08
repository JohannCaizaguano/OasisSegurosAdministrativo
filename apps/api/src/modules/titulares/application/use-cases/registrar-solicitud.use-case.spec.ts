import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { SolicitudTitular } from '../../domain/solicitud-titular';
import type { SolicitudesTitularRepositoryPort } from '../ports/solicitudes-titular.repository.port';
import { RegistrarSolicitudUseCase } from './registrar-solicitud.use-case';

const CLIENTE = '22222222-2222-2222-2222-222222222222';
const AHORA = new Date('2026-11-16T15:00:00.000Z');
const reloj: ClockPort = { ahora: () => AHORA };

function crear(cliente: { id: string; nombre: string } | null) {
  const crearSolicitud = jest.fn(async (solicitud: SolicitudTitular) => solicitud);
  const repo = {
    buscarCliente: jest.fn().mockResolvedValue(cliente),
    crear: crearSolicitud,
  } as unknown as SolicitudesTitularRepositoryPort;
  return { caso: new RegistrarSolicitudUseCase(repo, reloj), crearSolicitud };
}

describe('RegistrarSolicitudUseCase (D12)', () => {
  it('registra la solicitud con su cliente, su tipo y el vencimiento a 10 días', async () => {
    const { caso, crearSolicitud } = crear({ id: CLIENTE, nombre: 'Ana Pérez' });

    const solicitud = await caso.ejecutar({ clienteId: CLIENTE, tipo: 'ACCESO' });

    expect(solicitud.estado).toBe('PENDIENTE');
    expect(solicitud.clienteNombre).toBe('Ana Pérez');
    expect(solicitud.recibidaEn).toBe(AHORA.toISOString());
    expect(solicitud.venceEn).toBe('2026-11-26T15:00:00.000Z');
    expect(crearSolicitud).toHaveBeenCalledTimes(1);
  });

  it('un cliente inexistente es 404', async () => {
    const { caso } = crear(null);

    await expect(caso.ejecutar({ clienteId: CLIENTE, tipo: 'ELIMINACION' })).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
  });

  it('guarda el detalle del cliente sin tocar la nota del personal', async () => {
    const { caso } = crear({ id: CLIENTE, nombre: 'Ana Pérez' });

    const solicitud = await caso.ejecutar({
      clienteId: CLIENTE,
      tipo: 'RECTIFICACION',
      detalle: 'Actualizar la dirección de domicilio',
    });

    expect(solicitud.detalleCliente).toBe('Actualizar la dirección de domicilio');
    expect(solicitud.nota).toBeNull();
  });
});
