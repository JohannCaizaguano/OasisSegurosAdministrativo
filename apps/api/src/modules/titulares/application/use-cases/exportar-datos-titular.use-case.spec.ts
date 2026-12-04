import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { SolicitudTitular } from '../../domain/solicitud-titular';
import type {
  ExportacionTitular,
  SolicitudesTitularRepositoryPort,
} from '../ports/solicitudes-titular.repository.port';
import { ExportarDatosTitularUseCase } from './exportar-datos-titular.use-case';

const CLIENTE = '22222222-2222-2222-2222-222222222222';
const SOLICITUD = '11111111-1111-1111-1111-111111111111';
const ADMIN = '33333333-3333-3333-3333-333333333333';
const AHORA = new Date('2026-11-20T10:00:00.000Z');
const reloj: ClockPort = { ahora: () => AHORA };

const DATOS: ExportacionTitular = {
  cliente: {
    id: CLIENTE,
    tipoIdentificacion: 'CEDULA',
    identificacion: '1710034065',
    nombres: 'Ana',
    apellidos: 'Pérez',
    razonSocial: null,
    email: 'ana@example.com',
    telefono: null,
    activo: true,
    creadoEn: '2026-01-01T00:00:00.000Z',
    actualizadoEn: '2026-01-02T00:00:00.000Z',
  },
  polizas: [
    {
      numero: 'POL-1',
      ramo: 'Vida',
      aseguradora: 'Aseguradora Uno',
      primaTotal: '518.40',
      cobertura: 'Muerte accidental',
      condiciones: null,
      fechaInicio: '2026-01-01',
      fechaFin: '2027-01-01',
      estado: 'VIGENTE',
    },
  ],
  pagos: [
    {
      numeroPoliza: 'POL-1',
      monto: '120.00',
      fechaPago: '2026-02-01',
      metodo: 'TRANSFERENCIA',
      referencia: 'TRF-1',
      estado: 'VALIDADO',
      validadoEn: '2026-02-02T00:00:00.000Z',
      rechazadoEn: null,
    },
  ],
  recibos: [
    {
      codigo: 'RC-ABC123ABC123',
      estado: 'ANCLADO',
      creadoEn: '2026-02-02T00:00:00.000Z',
      ancladoEn: '2026-02-02T00:01:00.000Z',
      anuladoEn: null,
    },
  ],
};

function solicitud(estado: 'PENDIENTE' | 'RESUELTA' = 'RESUELTA'): SolicitudTitular {
  const creada = SolicitudTitular.nueva({
    id: SOLICITUD,
    clienteId: CLIENTE,
    clienteNombre: 'Ana Pérez',
    tipo: 'ACCESO',
    recibidaEn: new Date('2026-11-16T15:00:00.000Z'),
  });
  if (estado === 'RESUELTA') {
    creada.resolver('Se entregó el archivo', ADMIN, AHORA);
  }
  return creada;
}

function crear(encontrada: SolicitudTitular | null, datos: ExportacionTitular | null = DATOS) {
  const datosDelTitular = jest.fn().mockResolvedValue(datos);
  const repo = {
    buscarPorId: jest.fn().mockResolvedValue(encontrada),
    datosDelTitular,
  } as unknown as SolicitudesTitularRepositoryPort;
  return { caso: new ExportarDatosTitularUseCase(repo, reloj), datosDelTitular };
}

describe('ExportarDatosTitularUseCase (D13)', () => {
  it('devuelve el archivo de una solicitud de acceso resuelta con sus pólizas, pagos y recibos', async () => {
    const { caso } = crear(solicitud());

    const archivo = await caso.ejecutar(SOLICITUD);

    expect(archivo.nombreArchivo).toBe(`datos-titular-${CLIENTE}.json`);
    expect(archivo.contenido.generadoEn).toBe(AHORA.toISOString());
    expect(archivo.contenido.solicitud).toMatchObject({ id: SOLICITUD, tipo: 'ACCESO' });
    expect(archivo.contenido.cliente.identificacion).toBe('1710034065');
    expect(archivo.contenido.polizas[0].cobertura).toBe('Muerte accidental');
    expect(archivo.contenido.pagos).toHaveLength(1);
    expect(archivo.contenido.recibos[0]).toMatchObject({
      codigo: 'RC-ABC123ABC123',
      estado: 'ANCLADO',
    });
  });

  it('no incluye la sal ni el payload canónico de los recibos', async () => {
    const { caso } = crear(solicitud());

    const archivo = await caso.ejecutar(SOLICITUD);
    const json = JSON.stringify(archivo.contenido);

    expect(json).not.toContain('sal');
    expect(json).not.toContain('payloadCanonico');
    expect(archivo.contenido.recibos[0]).not.toHaveProperty('sal');
    expect(archivo.contenido.recibos[0]).not.toHaveProperty('payloadCanonico');
  });

  it('exige que la solicitud de acceso esté resuelta', async () => {
    const { caso, datosDelTitular } = crear(solicitud('PENDIENTE'));

    await expect(caso.ejecutar(SOLICITUD)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'SOLICITUD_NO_RESUELTA' },
    });
    expect(datosDelTitular).not.toHaveBeenCalled();
  });

  it('solo la solicitud de acceso genera el archivo', async () => {
    const rectificacion = SolicitudTitular.nueva({
      id: SOLICITUD,
      clienteId: CLIENTE,
      clienteNombre: 'Ana Pérez',
      tipo: 'RECTIFICACION',
      recibidaEn: new Date('2026-11-16T15:00:00.000Z'),
    });
    rectificacion.resolver('Datos corregidos', ADMIN, AHORA);
    const { caso } = crear(rectificacion);

    await expect(caso.ejecutar(SOLICITUD)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'SOLICITUD_NO_ES_ACCESO' },
    });
  });

  it('una solicitud inexistente es 404', async () => {
    const { caso } = crear(null);

    await expect(caso.ejecutar(SOLICITUD)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });

  it('un cliente que ya no existe es 404', async () => {
    const { caso } = crear(solicitud(), null);

    await expect(caso.ejecutar(SOLICITUD)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
  });
});
