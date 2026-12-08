import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { ColaNotificacionesPort } from '../../../notificaciones/application/ports/cola-notificaciones.port';
import type { DeduplicadorRecordatoriosPort } from '../ports/deduplicador-recordatorios.port';
import type { CuotaPorRecordar, PolizasRepositoryPort } from '../ports/polizas.repository.port';
import { EnviarRecordatoriosCuotasUseCase } from './enviar-recordatorios-cuotas.use-case';

describe('EnviarRecordatoriosCuotasUseCase (HU-40)', () => {
  // 2026-12-10 08:00 en Guayaquil (UTC-5) => 2026-12-10T13:00:00Z; +5 días = 2026-12-15
  const ahora = new Date('2026-12-10T13:00:00.000Z');
  const clock: ClockPort = { ahora: () => ahora };

  function crearSujeto(cuotas: CuotaPorRecordar[], reservadas = new Set<string>()) {
    const listarCuotasPorVencerEnFecha = jest.fn().mockResolvedValue(cuotas);
    const polizas = { listarCuotasPorVencerEnFecha } as unknown as PolizasRepositoryPort;
    const deduplicador: DeduplicadorRecordatoriosPort = {
      reservar: jest.fn(async (clave: string) => {
        if (reservadas.has(clave)) return false;
        reservadas.add(clave);
        return true;
      }),
    };
    const cola: ColaNotificacionesPort = {
      encolar: jest.fn().mockResolvedValue(undefined),
    };
    const caso = new EnviarRecordatoriosCuotasUseCase(polizas, deduplicador, cola, clock);
    return { caso, listarCuotasPorVencerEnFecha, deduplicador, cola };
  }

  it('busca cuotas que vencen en 5 días, deduplica en Redis por 48 h y encola correos', async () => {
    const { caso, listarCuotasPorVencerEnFecha, deduplicador, cola } = crearSujeto([
      {
        cuotaId: 'cuota-1',
        numeroCuota: 2,
        fechaVencimiento: '2026-12-15',
        montoPendiente: '75.50',
        numeroPoliza: 'VEH-2026-001',
        clienteNombre: 'Ana Pérez',
        clienteEmail: 'ana@correo.ec',
      },
      {
        cuotaId: 'cuota-2',
        numeroCuota: 1,
        fechaVencimiento: '2026-12-15',
        montoPendiente: '120.00',
        numeroPoliza: 'VID-2026-002',
        clienteNombre: 'Sin Correo',
        clienteEmail: null,
      },
    ]);

    const res = await caso.ejecutar();

    expect(listarCuotasPorVencerEnFecha).toHaveBeenCalledWith('2026-12-15');
    expect(deduplicador.reservar).toHaveBeenCalledWith(
      'recordatorio:cuota:cuota-1:2026-12-15',
      172_800,
    );
    expect(cola.encolar).toHaveBeenCalledTimes(1);
    expect(cola.encolar).toHaveBeenCalledWith({
      plantilla: 'recordatorio-cuota',
      para: 'ana@correo.ec',
      datos: {
        nombre: 'Ana Pérez',
        numeroPoliza: 'VEH-2026-001',
        numeroCuota: 2,
        montoPendiente: '75.50',
        fechaVencimiento: '15/12/2026',
      },
    });
    expect(res.enviados).toBe(1);
    expect(res.omitidos).toBe(1);
  });

  it('omite cuotas ya recordadas (deduplicación activa)', async () => {
    const { caso, cola } = crearSujeto(
      [
        {
          cuotaId: 'cuota-1',
          numeroCuota: 2,
          fechaVencimiento: '2026-12-15',
          montoPendiente: '75.50',
          numeroPoliza: 'VEH-2026-001',
          clienteNombre: 'Ana Pérez',
          clienteEmail: 'ana@correo.ec',
        },
      ],
      new Set(['recordatorio:cuota:cuota-1:2026-12-15']),
    );

    const res = await caso.ejecutar();

    expect(cola.encolar).not.toHaveBeenCalled();
    expect(res.enviados).toBe(0);
    expect(res.omitidos).toBe(1);
  });
});
