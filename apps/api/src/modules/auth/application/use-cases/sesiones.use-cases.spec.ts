import type { AlmacenSesionesPort } from '../ports/almacen-sesiones.port';
import {
  CerrarOtrasSesionesUseCase,
  CerrarSesionPorSidUseCase,
  ListarSesionesActivasUseCase,
} from './sesiones.use-cases';

const USUARIO_ID = '11111111-1111-1111-1111-111111111111';

function crearAlmacen(): jest.Mocked<AlmacenSesionesPort> {
  return {
    abrir: jest.fn(),
    rotar: jest.fn(),
    tocar: jest.fn(),
    cerrar: jest.fn().mockResolvedValue(undefined),
    cerrarDemas: jest.fn().mockResolvedValue(undefined),
    cerrarTodas: jest.fn().mockResolvedValue(undefined),
    listar: jest.fn().mockResolvedValue([]),
    existe: jest.fn().mockResolvedValue(true),
  };
}

describe('Casos de uso de sesiones activas (HU-64)', () => {
  it('lista sesiones activas marcando cuál es la sesión actual', async () => {
    const almacen = crearAlmacen();
    almacen.listar.mockResolvedValue([
      {
        sid: 'sid-actual',
        ipRed: '190.10.20.0/24',
        dispositivo: 'Chrome en Linux',
        creadaEn: '2026-12-07T10:00:00.000Z',
        ultimaActividadEn: '2026-12-07T11:00:00.000Z',
      },
      {
        sid: 'sid-otra',
        ipRed: '190.10.21.0/24',
        dispositivo: 'Safari en iOS',
        creadaEn: '2026-12-06T09:00:00.000Z',
        ultimaActividadEn: '2026-12-07T08:00:00.000Z',
      },
    ]);

    const caso = new ListarSesionesActivasUseCase(almacen);
    const resultado = await caso.ejecutar(USUARIO_ID, 'sid-actual');

    expect(resultado).toEqual([
      expect.objectContaining({ sid: 'sid-actual', esActual: true }),
      expect.objectContaining({ sid: 'sid-otra', esActual: false }),
    ]);
  });

  it('cierra todas las demás sesiones conservando el sid actual', async () => {
    const almacen = crearAlmacen();
    const caso = new CerrarOtrasSesionesUseCase(almacen);

    await caso.ejecutar(USUARIO_ID, 'sid-actual');

    expect(almacen.cerrarDemas).toHaveBeenCalledWith(USUARIO_ID, 'sid-actual');
  });

  it('revoca una sesión propia por sid si pertenece al usuario', async () => {
    const almacen = crearAlmacen();
    almacen.existe.mockResolvedValue(true);
    const caso = new CerrarSesionPorSidUseCase(almacen);

    await caso.ejecutar(USUARIO_ID, 'sid-otra');

    expect(almacen.existe).toHaveBeenCalledWith(USUARIO_ID, 'sid-otra');
    expect(almacen.cerrar).toHaveBeenCalledWith(USUARIO_ID, 'sid-otra');
  });

  it('responde 404 si el sid no existe o no pertenece al usuario', async () => {
    const almacen = crearAlmacen();
    almacen.existe.mockResolvedValue(false);
    const caso = new CerrarSesionPorSidUseCase(almacen);

    await expect(caso.ejecutar(USUARIO_ID, 'sid-ajeno')).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(almacen.cerrar).not.toHaveBeenCalled();
  });
});
