import type { Cuota } from '@oasis/shared';

import { NoEncontradoError, ReglaNegocioError } from '../../../../shared-kernel/domain-error';
import { Poliza } from '../../domain/poliza';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';
import { ReprogramarCuotasUseCase } from './cuotas.use-cases';

const POLIZA_ID = '11111111-1111-4111-8111-111111111111';

function crearPoliza(parcial: Partial<Parameters<typeof Poliza.reconstituir>[0]> = {}) {
  return Poliza.reconstituir({
    id: POLIZA_ID,
    numero: 'POL-2026-00001',
    clienteId: '22222222-2222-4222-8222-222222222222',
    aseguradoraId: '33333333-3333-4333-8333-333333333333',
    ramoId: '44444444-4444-4444-8444-444444444444',
    ramo: 'Vida',
    ramoCodigo: 'VIDA',
    primaTotal: '1000.00',
    saldo: '650.00',
    fechaInicio: '2026-01-01',
    fechaFin: '2026-12-31',
    estado: 'VIGENTE',
    cobertura: null,
    condiciones: null,
    tienePagosValidados: true,
    enMora: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...parcial,
  });
}

const CUOTAS_ACTUALES: Cuota[] = [
  {
    id: 'c1',
    numero: 1,
    valor: '250.00',
    valorPagado: '250.00',
    fechaVencimiento: '2026-01-15',
    estado: 'PAGADA',
    aplicaciones: [{ pagoId: 'p1', monto: '250.00', fecha: '2026-01-10T00:00:00.000Z' }],
  },
  {
    id: 'c2',
    numero: 2,
    valor: '250.00',
    valorPagado: '100.00',
    fechaVencimiento: '2026-03-15',
    estado: 'PARCIAL',
    aplicaciones: [{ pagoId: 'p2', monto: '100.00', fecha: '2026-03-10T00:00:00.000Z' }],
  },
  {
    id: 'c3',
    numero: 3,
    valor: '250.00',
    valorPagado: '0.00',
    fechaVencimiento: '2026-05-15',
    estado: 'PENDIENTE',
    aplicaciones: [],
  },
  {
    id: 'c4',
    numero: 4,
    valor: '250.00',
    valorPagado: '0.00',
    fechaVencimiento: '2026-07-15',
    estado: 'PENDIENTE',
    aplicaciones: [],
  },
];

function crearRepo(poliza: Poliza | null = crearPoliza(), cuotas: Cuota[] = CUOTAS_ACTUALES) {
  const repo: jest.Mocked<
    Pick<PolizasRepositoryPort, 'buscarPorId' | 'listarCuotas' | 'reprogramarCuotas'>
  > = {
    buscarPorId: jest.fn().mockResolvedValue(poliza),
    listarCuotas: jest.fn().mockResolvedValue(cuotas),
    reprogramarCuotas: jest.fn().mockResolvedValue(cuotas),
  };
  return repo;
}

describe('ReprogramarCuotasUseCase (HU-78)', () => {
  it('reprograma cuotas pendientes y parciales conservando pagadas cuando suma = primaTotal (RN-15)', async () => {
    const repo = crearRepo();
    const useCase = new ReprogramarCuotasUseCase(repo as unknown as PolizasRepositoryPort);
    const nuevas = [
      { numero: 2, valor: '350.00', fechaVencimiento: '2026-04-15' },
      { numero: 3, valor: '400.00', fechaVencimiento: '2026-08-15' },
    ];

    await useCase.ejecutar(POLIZA_ID, nuevas);

    expect(repo.reprogramarCuotas).toHaveBeenCalledWith(POLIZA_ID, nuevas);
  });

  it('404 si la póliza no existe', async () => {
    const repo = crearRepo(null);
    const useCase = new ReprogramarCuotasUseCase(repo as unknown as PolizasRepositoryPort);

    await expect(
      useCase.ejecutar(POLIZA_ID, [{ numero: 2, valor: '750.00', fechaVencimiento: '2026-06-01' }]),
    ).rejects.toThrow(NoEncontradoError);
  });

  it('422 POLIZA_NO_VIGENTE si la póliza está CANCELADA o VENCIDA', async () => {
    const repo = crearRepo(crearPoliza({ estado: 'CANCELADA' }));
    const useCase = new ReprogramarCuotasUseCase(repo as unknown as PolizasRepositoryPort);

    await expect(
      useCase.ejecutar(POLIZA_ID, [{ numero: 2, valor: '750.00', fechaVencimiento: '2026-06-01' }]),
    ).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'POLIZA_NO_VIGENTE' },
    });
  });

  it('422 PLAN_NO_CUADRA si pagadas + reprogramadas !== primaTotal (RN-15)', async () => {
    const repo = crearRepo();
    const useCase = new ReprogramarCuotasUseCase(repo as unknown as PolizasRepositoryPort);

    await expect(
      useCase.ejecutar(POLIZA_ID, [{ numero: 2, valor: '500.00', fechaVencimiento: '2026-06-01' }]),
    ).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'PLAN_NO_CUADRA' },
    });
  });

  it('422 VALOR_MENOR_A_PAGADO si reduce una cuota parcial por debajo de su valorPagado', async () => {
    const repo = crearRepo();
    const useCase = new ReprogramarCuotasUseCase(repo as unknown as PolizasRepositoryPort);

    await expect(
      useCase.ejecutar(POLIZA_ID, [
        { numero: 2, valor: '80.00', fechaVencimiento: '2026-04-15' },
        { numero: 3, valor: '670.00', fechaVencimiento: '2026-08-15' },
      ]),
    ).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'cuotas.0.valor', motivo: 'VALOR_MENOR_A_PAGADO' },
    });
  });

  it('422 CUOTA_YA_PAGADA si intenta modificar una cuota PAGADA', async () => {
    const repo = crearRepo();
    const useCase = new ReprogramarCuotasUseCase(repo as unknown as PolizasRepositoryPort);

    await expect(
      useCase.ejecutar(POLIZA_ID, [
        { numero: 1, valor: '500.00', fechaVencimiento: '2026-02-01' },
        { numero: 2, valor: '500.00', fechaVencimiento: '2026-06-01' },
      ]),
    ).rejects.toThrow(ReglaNegocioError);
  });

  it('422 PLAN_FUERA_DE_VIGENCIA si alguna fecha cae fuera de la vigencia de la póliza', async () => {
    const repo = crearRepo();
    const useCase = new ReprogramarCuotasUseCase(repo as unknown as PolizasRepositoryPort);

    await expect(
      useCase.ejecutar(POLIZA_ID, [
        { numero: 2, valor: '350.00', fechaVencimiento: '2026-04-15' },
        { numero: 3, valor: '400.00', fechaVencimiento: '2027-01-15' },
      ]),
    ).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { motivo: 'PLAN_FUERA_DE_VIGENCIA' },
    });
  });
});
