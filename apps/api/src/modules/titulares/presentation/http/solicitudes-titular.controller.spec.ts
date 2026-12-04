import type { Request } from 'express';

import type { UsuarioAutenticado } from '../../../../common/auth/decorators';
import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { solicitudTitularSchema } from '@oasis/shared';
import type { ExportarDatosTitularUseCase } from '../../application/use-cases/exportar-datos-titular.use-case';
import type { ListarSolicitudesUseCase } from '../../application/use-cases/listar-solicitudes.use-case';
import type { RegistrarSolicitudUseCase } from '../../application/use-cases/registrar-solicitud.use-case';
import type { ResolverSolicitudUseCase } from '../../application/use-cases/resolver-solicitud.use-case';
import { SolicitudTitular } from '../../domain/solicitud-titular';
import { SolicitudesTitularController } from './solicitudes-titular.controller';

const CLIENTE = '22222222-2222-4222-8222-222222222222';
const SOLICITUD = '11111111-1111-4111-8111-111111111111';
const ADMIN = '33333333-3333-4333-8333-333333333333';
const RECIBIDA = new Date('2026-11-16T15:00:00.000Z');

const USUARIO: UsuarioAutenticado = {
  id: ADMIN,
  email: 'admin@oasis.com',
  rol: 'ADMIN',
  clienteId: null,
  sid: 's',
  debeCambiarContrasena: false,
  politicaPendiente: false,
};

function solicitud(): SolicitudTitular {
  return SolicitudTitular.nueva({
    id: SOLICITUD,
    clienteId: CLIENTE,
    clienteNombre: 'Ana Pérez',
    tipo: 'ACCESO',
    recibidaEn: RECIBIDA,
  });
}

function crear(ahora: Date, solicitudes: SolicitudTitular[] = [solicitud()]) {
  const reloj: ClockPort = { ahora: () => ahora };
  const registrar = { ejecutar: jest.fn().mockResolvedValue(solicitudes[0]) };
  const listar = { ejecutar: jest.fn().mockResolvedValue(solicitudes) };
  const resolver = { ejecutar: jest.fn().mockResolvedValue(solicitudes[0]) };
  const exportar = {
    ejecutar: jest.fn().mockResolvedValue({
      nombreArchivo: `datos-titular-${CLIENTE}.json`,
      contenido: { generadoEn: ahora.toISOString(), cliente: { identificacion: '1710034065' } },
    }),
  };
  const controlador = new SolicitudesTitularController(
    registrar as unknown as RegistrarSolicitudUseCase,
    listar as unknown as ListarSolicitudesUseCase,
    resolver as unknown as ResolverSolicitudUseCase,
    exportar as unknown as ExportarDatosTitularUseCase,
    reloj,
  );
  return { controlador, listar, resolver, exportar };
}

describe('SolicitudesTitularController (D12 y D13)', () => {
  it('marca porVencer las solicitudes a las que les faltan dos días o menos', async () => {
    const { controlador } = crear(new Date('2026-11-24T15:00:00.000Z'));

    const { data } = await controlador.listar();

    expect(data[0].porVencer).toBe(true);
    expect(solicitudTitularSchema.safeParse(data[0]).success).toBe(true);
  });

  it('no marca porVencer una solicitud que aún tiene días de plazo', async () => {
    const { controlador } = crear(new Date('2026-11-20T15:00:00.000Z'));

    const { data } = await controlador.listar();

    expect(data[0].porVencer).toBe(false);
  });

  it('la resolución pasa el usuario, su rol y la IP a la que registra la bitácora', async () => {
    const { controlador, resolver } = crear(RECIBIDA);

    await controlador.resolver({ id: SOLICITUD }, { nota: 'Se entregó el archivo' }, USUARIO, {
      ip: '10.0.0.7',
    } as Request);

    expect(resolver.ejecutar).toHaveBeenCalledWith(SOLICITUD, {
      nota: 'Se entregó el archivo',
      usuarioId: ADMIN,
      rol: 'ADMIN',
      ip: '10.0.0.7',
    });
  });

  it('la exportación es un JSON descargable con su nombre de archivo', async () => {
    const { controlador } = crear(RECIBIDA);

    const archivo = await controlador.exportacion({ id: SOLICITUD });

    const cabeceras = archivo.getHeaders();
    expect(cabeceras.type).toBe('application/json; charset=utf-8');
    expect(cabeceras.disposition).toBe(`attachment; filename="datos-titular-${CLIENTE}.json"`);

    const trozos: Buffer[] = [];
    for await (const trozo of archivo.getStream()) {
      trozos.push(Buffer.from(trozo as Uint8Array));
    }
    const json = JSON.parse(Buffer.concat(trozos).toString('utf8')) as Record<string, unknown>;
    expect(json).toMatchObject({ cliente: { identificacion: '1710034065' } });
    expect(JSON.stringify(json)).not.toContain('sal');
  });
});
