import {
  DIAS_VENCIMIENTO_SOLICITUD,
  SolicitudTitular,
  type DatosNuevaSolicitud,
} from './solicitud-titular';

const RECIBIDA = new Date('2026-11-16T15:00:00.000Z');

function nueva(cambios: Partial<DatosNuevaSolicitud> = {}): SolicitudTitular {
  return SolicitudTitular.nueva({
    id: '11111111-1111-1111-1111-111111111111',
    clienteId: '22222222-2222-2222-2222-222222222222',
    clienteNombre: 'Ana Pérez',
    tipo: 'ACCESO',
    recibidaEn: RECIBIDA,
    ...cambios,
  });
}

const DIA = 24 * 60 * 60 * 1000;

describe('SolicitudTitular (D12)', () => {
  it('vence a los 10 días calendario de la recepción', () => {
    const solicitud = nueva();

    expect(solicitud.estado).toBe('PENDIENTE');
    expect(solicitud.venceEn).toBe(new Date(RECIBIDA.getTime() + 10 * DIA).toISOString());
    expect(DIAS_VENCIMIENTO_SOLICITUD).toBe(10);
    expect(solicitud.diasParaVencer(RECIBIDA)).toBe(10);
  });

  it('está por vencer cuando le faltan dos días o menos', () => {
    const solicitud = nueva();
    const vence = Date.parse(solicitud.venceEn);

    expect(solicitud.porVencer(new Date(vence - 2 * DIA))).toBe(true);
    expect(solicitud.porVencer(new Date(vence - 2 * DIA - 1))).toBe(false);
    expect(solicitud.porVencer(new Date(vence - 1))).toBe(true);
  });

  it('una solicitud ya resuelta no está por vencer', () => {
    const solicitud = nueva();
    solicitud.resolver('Se entregó el archivo', 'usuario-1', new Date());

    expect(solicitud.estado).toBe('RESUELTA');
    expect(solicitud.porVencer(new Date(solicitud.venceEn))).toBe(false);
  });

  it('guarda el detalle del cliente separado de la nota del personal', () => {
    const solicitud = nueva({ detalleCliente: 'Quiero una copia de mis datos' });

    expect(solicitud.detalleCliente).toBe('Quiero una copia de mis datos');
    expect(solicitud.nota).toBeNull();
  });

  it('resolver conserva el detalle del cliente y escribe la nota', () => {
    const solicitud = nueva({ detalleCliente: 'Quiero una copia de mis datos' });

    solicitud.resolver('Se entregó el archivo', 'usuario-1', RECIBIDA);

    expect(solicitud.detalleCliente).toBe('Quiero una copia de mis datos');
    expect(solicitud.nota).toBe('Se entregó el archivo');
  });

  it('se resuelve una sola vez y guarda la nota, el autor y la fecha', () => {
    const solicitud = nueva();
    const cuando = new Date('2026-11-18T10:00:00.000Z');

    solicitud.resolver('Se entregó el archivo', 'usuario-1', cuando);

    expect(solicitud.resueltaEn).toBe(cuando.toISOString());
    expect(solicitud.resueltaPorId).toBe('usuario-1');
    expect(solicitud.nota).toBe('Se entregó el archivo');
    expect(() => solicitud.resolver('Otra nota', 'usuario-2', cuando)).toThrow(
      'La solicitud ya fue resuelta',
    );
  });

  it('solo la eliminación exige ADMIN', () => {
    expect(nueva({ tipo: 'ELIMINACION' }).soloAdmin()).toBe(true);
    expect(nueva({ tipo: 'ACCESO' }).soloAdmin()).toBe(false);
    expect(nueva({ tipo: 'RECTIFICACION' }).soloAdmin()).toBe(false);
  });
});
