import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { AlmacenSesionesPort } from '../../../auth/application/ports/almacen-sesiones.port';
import type { RegistrarAccionUseCase } from '../../../auditoria/application/use-cases/auditoria.use-cases';
import { SolicitudTitular } from '../../domain/solicitud-titular';
import type { SolicitudesTitularRepositoryPort } from '../ports/solicitudes-titular.repository.port';
import { AnonimizarClienteUseCase } from './anonimizar-cliente.use-case';

const CLIENTE = '22222222-2222-2222-2222-222222222222';
const SOLICITUD = '11111111-1111-1111-1111-111111111111';
const USUARIO = '33333333-3333-3333-3333-333333333333';
const CUENTA = '44444444-4444-4444-4444-444444444444';
const AHORA = new Date('2026-11-20T10:00:00.000Z');
const reloj: ClockPort = { ahora: () => AHORA };

function crear(usuarioId: string | null) {
  const solicitud = SolicitudTitular.nueva({
    id: SOLICITUD,
    clienteId: CLIENTE,
    clienteNombre: 'Ana Pérez',
    tipo: 'ELIMINACION',
    recibidaEn: new Date('2026-11-16T15:00:00.000Z'),
  });
  const eliminarTitular = jest.fn().mockResolvedValue({
    solicitud,
    usuarioId,
  });
  const repo = { eliminarTitular } as unknown as SolicitudesTitularRepositoryPort;
  const cerrarTodas = jest.fn().mockResolvedValue(undefined);
  const sesiones = { cerrarTodas } as unknown as AlmacenSesionesPort;
  const registrar = jest.fn().mockResolvedValue(undefined);
  const auditoria = { ejecutar: registrar } as unknown as RegistrarAccionUseCase;
  const caso = new AnonimizarClienteUseCase(repo, sesiones, auditoria, reloj);
  return { caso, solicitud, eliminarTitular, cerrarTodas, registrar };
}

describe('AnonimizarClienteUseCase (D13)', () => {
  it('anonimiza el cliente en la misma transacción que resuelve la solicitud', async () => {
    const { caso, solicitud, eliminarTitular } = crear(CUENTA);

    await caso.ejecutar(solicitud, {
      resueltaPorId: USUARIO,
      nota: 'Solicitud del titular',
      ip: null,
    });

    const datos = eliminarTitular.mock.calls[0][0];
    expect(datos.solicitudId).toBe(SOLICITUD);
    expect(datos.resueltaPorId).toBe(USUARIO);
    expect(datos.resueltaEn).toBe(AHORA);
    expect(datos.nota).toBe('Solicitud del titular');
    expect(datos.cliente).toEqual({
      tipoPersona: 'NATURAL',
      nombres: 'Titular',
      apellidos: 'anonimizado',
      razonSocial: null,
      identificacion: expect.stringMatching(/^ANON-[0-9a-f]{8}$/) as unknown as string,
      email: `anonimizado+${CLIENTE}@invalid.local`,
      telefono: null,
      direccion: null,
      contactoAlterno: null,
      representanteLegal: null,
      busqueda: null,
      activo: false,
    });
    expect(datos.usuario).toEqual({
      email: `anonimizado+${CLIENTE}@invalid.local`,
      nombre: 'Titular anonimizado',
      activo: false,
    });
  });

  it('cierra todas las sesiones de la cuenta del cliente', async () => {
    const { caso, solicitud, cerrarTodas } = crear(CUENTA);

    await caso.ejecutar(solicitud, { resueltaPorId: USUARIO, nota: 'Eliminación', ip: null });

    expect(cerrarTodas).toHaveBeenCalledWith(CUENTA);
  });

  it('sin cuenta no hay sesiones que cerrar', async () => {
    const { caso, solicitud, cerrarTodas } = crear(null);

    await caso.ejecutar(solicitud, { resueltaPorId: USUARIO, nota: 'Eliminación', ip: null });

    expect(cerrarTodas).not.toHaveBeenCalled();
  });

  it('deja la entrada ANONIMIZAR sobre Cliente, sin valores personales', async () => {
    const { caso, solicitud, registrar } = crear(CUENTA);

    await caso.ejecutar(solicitud, { resueltaPorId: USUARIO, nota: 'Eliminación', ip: '10.0.0.1' });

    expect(registrar).toHaveBeenCalledWith({
      usuarioId: USUARIO,
      accion: 'ANONIMIZAR',
      entidad: 'Cliente',
      entidadId: CLIENTE,
      ip: '10.0.0.1',
      detalle: { metodo: 'POST', ruta: '/:id/resolver', requestId: null },
    });
    expect(JSON.stringify(registrar.mock.calls[0][0])).not.toContain('Ana');
  });
});
