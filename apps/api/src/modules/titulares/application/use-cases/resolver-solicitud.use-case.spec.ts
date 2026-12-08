import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { SolicitudTitular } from '../../domain/solicitud-titular';
import type { SolicitudesTitularRepositoryPort } from '../ports/solicitudes-titular.repository.port';
import { AnonimizarClienteUseCase } from './anonimizar-cliente.use-case';
import { ResolverSolicitudUseCase } from './resolver-solicitud.use-case';

const CLIENTE = '22222222-2222-2222-2222-222222222222';
const SOLICITUD = '11111111-1111-1111-1111-111111111111';
const ADMIN = '33333333-3333-3333-3333-333333333333';
const AHORA = new Date('2026-11-20T10:00:00.000Z');
const reloj: ClockPort = { ahora: () => AHORA };

function solicitud(
  tipo: 'ACCESO' | 'RECTIFICACION' | 'ELIMINACION',
  detalleCliente?: string,
): SolicitudTitular {
  return SolicitudTitular.nueva({
    id: SOLICITUD,
    clienteId: CLIENTE,
    clienteNombre: 'Ana Pérez',
    tipo,
    recibidaEn: new Date('2026-11-16T15:00:00.000Z'),
    detalleCliente,
  });
}

function crear(encontrada: SolicitudTitular | null) {
  const resolver = jest.fn(async () => encontrada);
  const repo = {
    buscarPorId: jest.fn().mockResolvedValue(encontrada),
    resolver,
  } as unknown as SolicitudesTitularRepositoryPort;
  const anonimizar = { ejecutar: jest.fn(async (s: SolicitudTitular) => s) };
  const caso = new ResolverSolicitudUseCase(
    repo,
    anonimizar as unknown as AnonimizarClienteUseCase,
    reloj,
  );
  return { caso, resolver, anonimizar };
}

const RESOLUCION = {
  nota: 'Se entregó el archivo',
  usuarioId: ADMIN,
  rol: 'ADMIN' as const,
  ip: null,
};

describe('ResolverSolicitudUseCase (D12)', () => {
  it('resuelve el acceso con la nota, el autor y la fecha', async () => {
    const { caso, resolver, anonimizar } = crear(solicitud('ACCESO'));

    await caso.ejecutar(SOLICITUD, RESOLUCION);

    expect(resolver).toHaveBeenCalledWith(SOLICITUD, {
      resueltaPorId: ADMIN,
      resueltaEn: AHORA,
      nota: 'Se entregó el archivo',
    });
    expect(anonimizar.ejecutar).not.toHaveBeenCalled();
  });

  it('resolver conserva el detalle del cliente y escribe la nota', async () => {
    const pendiente = solicitud('ACCESO', 'Quiero mi historial de pagos');
    const resolver = jest.fn(
      async (_id: string, datos: { resueltaPorId: string; resueltaEn: Date; nota: string }) => {
        pendiente.resolver(datos.nota, datos.resueltaPorId, datos.resueltaEn);
        return pendiente;
      },
    );
    const repo = {
      buscarPorId: jest.fn().mockResolvedValue(pendiente),
      resolver,
    } as unknown as SolicitudesTitularRepositoryPort;
    const caso = new ResolverSolicitudUseCase(
      repo,
      { ejecutar: jest.fn() } as unknown as AnonimizarClienteUseCase,
      reloj,
    );

    const resuelta = await caso.ejecutar(SOLICITUD, RESOLUCION);

    expect(resuelta.detalleCliente).toBe('Quiero mi historial de pagos');
    expect(resuelta.nota).toBe('Se entregó el archivo');
  });

  it('la rectificación se resuelve igual, con nota', async () => {
    const { caso, resolver } = crear(solicitud('RECTIFICACION'));

    await caso.ejecutar(SOLICITUD, RESOLUCION);

    expect(resolver).toHaveBeenCalledTimes(1);
  });

  it('la eliminación la resuelve la anonimización y no el repositorio', async () => {
    const { caso, resolver, anonimizar } = crear(solicitud('ELIMINACION'));

    await caso.ejecutar(SOLICITUD, RESOLUCION);

    expect(anonimizar.ejecutar).toHaveBeenCalledWith(expect.objectContaining({ id: SOLICITUD }), {
      resueltaPorId: ADMIN,
      nota: 'Se entregó el archivo',
      ip: null,
    });
    expect(resolver).not.toHaveBeenCalled();
  });

  it('el OPERADOR no puede resolver una eliminación (403) y no escribe nada', async () => {
    const { caso, resolver, anonimizar } = crear(solicitud('ELIMINACION'));

    await expect(
      caso.ejecutar(SOLICITUD, { ...RESOLUCION, rol: 'OPERADOR', usuarioId: 'op-1' }),
    ).rejects.toMatchObject({ codigo: 'PROHIBIDO' });
    expect(anonimizar.ejecutar).not.toHaveBeenCalled();
    expect(resolver).not.toHaveBeenCalled();
  });

  it('una solicitud inexistente es 404', async () => {
    const { caso } = crear(null);

    await expect(caso.ejecutar(SOLICITUD, RESOLUCION)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
  });

  it('una solicitud ya resuelta es 422 y no se vuelve a resolver', async () => {
    const resuelta = solicitud('ACCESO');
    resuelta.resolver('Primera', ADMIN, AHORA);
    const { caso, resolver } = crear(resuelta);

    await expect(caso.ejecutar(SOLICITUD, RESOLUCION)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'SOLICITUD_YA_RESUELTA' },
    });
    expect(resolver).not.toHaveBeenCalled();
  });
});
