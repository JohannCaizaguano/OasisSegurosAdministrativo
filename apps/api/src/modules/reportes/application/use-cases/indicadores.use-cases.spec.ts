import {
  indicadoresClienteSchema,
  indicadoresPersonalSchema,
  type IndicadoresCliente,
} from '@oasis/shared';

import { ProhibidoError } from '../../../../shared-kernel/domain-error';
import type {
  DatosIndicadoresPersonal,
  IndicadoresRepositoryPort,
} from '../ports/indicadores.repository.port';
import { ObtenerIndicadoresClienteUseCase } from './obtener-indicadores-cliente.use-case';
import { ObtenerIndicadoresPersonalUseCase } from './obtener-indicadores-personal.use-case';

const meses = Array.from({ length: 12 }, (_, i) => ({
  mes: `2026-${String(i + 1).padStart(2, '0')}`,
  monto: '0.00',
  pagos: 0,
}));

const personal: DatosIndicadoresPersonal = {
  porValidar: { total: 0, monto: '0.00', antiguos: [] },
  cobranza: {
    meses,
    mesActual: '0.00',
    mesAnterior: '0.00',
    esperadoMes: '0.00',
    cubiertoMes: '0.00',
  },
  cartera: {
    alDia: '0.00',
    porVencer: '0.00',
    vencida: '0.00',
    cuotasPorVencer: 0,
    cuotasVencidas: 0,
  },
  polizas: { vigentes: 0, enMora: 0, primaVigente: '0.00', clientesActivos: 0 },
  polizasPorVencer30Dias: 0,
  recibos: { anclados: 0, enProceso: 0, fallidos: 0 },
  porAseguradora: [],
  porRamo: [],
  proximasCuotas: [],
};
const cliente: IndicadoresCliente = { polizas: [], pagosPorMes: meses };

function repoSimulado(): jest.Mocked<IndicadoresRepositoryPort> {
  return {
    indicadoresPersonal: jest.fn().mockResolvedValue(personal),
    indicadoresCliente: jest.fn().mockResolvedValue(cliente),
  };
}

describe('ObtenerIndicadoresPersonalUseCase', () => {
  it('consulta con la fecha de Guayaquil y sella generadoEn con el reloj', async () => {
    const repo = repoSimulado();
    // 03:00 UTC del 26/11 sigue siendo el 25/11 en Guayaquil (UTC-5).
    const ahora = new Date('2026-11-26T03:00:00.000Z');
    const casoDeUso = new ObtenerIndicadoresPersonalUseCase(repo, { ahora: () => ahora });

    const resultado = await casoDeUso.ejecutar();

    expect(repo.indicadoresPersonal).toHaveBeenCalledWith('2026-11-25', undefined);
    expect(resultado.generadoEn).toBe('2026-11-26T03:00:00.000Z');
    expect(indicadoresPersonalSchema.safeParse(resultado).success).toBe(true);
  });

  it('pasa el rango de fechas al repositorio cuando el panel lo elige (HU-30)', async () => {
    const repo = repoSimulado();
    const ahora = new Date('2026-11-26T03:00:00.000Z');
    const casoDeUso = new ObtenerIndicadoresPersonalUseCase(repo, { ahora: () => ahora });

    await casoDeUso.ejecutar({ desde: '2026-11-01', hasta: '2026-11-30' });

    expect(repo.indicadoresPersonal).toHaveBeenCalledWith('2026-11-25', {
      desde: '2026-11-01',
      hasta: '2026-11-30',
    });
  });
});

describe('ObtenerIndicadoresClienteUseCase', () => {
  it('consulta solo las pólizas del cliente con la fecha de Guayaquil', async () => {
    const repo = repoSimulado();
    const casoDeUso = new ObtenerIndicadoresClienteUseCase(repo, {
      ahora: () => new Date('2026-11-26T03:00:00.000Z'),
    });

    const resultado = await casoDeUso.ejecutar('c-1');

    expect(repo.indicadoresCliente).toHaveBeenCalledWith('c-1', '2026-11-25');
    expect(indicadoresClienteSchema.safeParse(resultado).success).toBe(true);
  });

  it.each([null, undefined])('rechaza al usuario sin cliente asociado (%s)', (clienteId) => {
    const repo = repoSimulado();
    const casoDeUso = new ObtenerIndicadoresClienteUseCase(repo, { ahora: () => new Date() });

    expect(() => casoDeUso.ejecutar(clienteId)).toThrow(ProhibidoError);
    expect(repo.indicadoresCliente).not.toHaveBeenCalled();
  });
});
