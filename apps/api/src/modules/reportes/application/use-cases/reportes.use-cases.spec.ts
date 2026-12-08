import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { CuotaVencidaCruda, ReportesRepositoryPort } from '../ports/reportes.repository.port';
import {
  ObtenerCarteraVencidaUseCase,
  ObtenerConciliacionAseguradoraUseCase,
} from './reportes.use-cases';

const ASEGURADORA_ID = '11111111-1111-4111-8111-111111111111';
const CLIENTE_ID = '22222222-2222-4222-8222-222222222222';

describe('ReportesUseCases (HU-43 y HU-44)', () => {
  const clock = { ahora: () => new Date('2026-12-07T15:00:00.000Z') };

  const crearRepo = (): jest.Mocked<ReportesRepositoryPort> => ({
    buscarAseguradoraResumen: jest.fn(),
    listarPagosConciliacion: jest.fn(),
    listarCuotasVencidas: jest.fn(),
  });

  describe('ObtenerConciliacionAseguradoraUseCase (HU-43)', () => {
    it('calcula total de pagos y monto total conciliado para la aseguradora', async () => {
      const repo = crearRepo();
      repo.buscarAseguradoraResumen.mockResolvedValue({
        id: ASEGURADORA_ID,
        nombre: 'Seguros Equinoccial',
        ruc: '1790007502001',
      });
      repo.listarPagosConciliacion.mockResolvedValue([
        {
          pagoId: '33333333-3333-4333-8333-333333333333',
          fechaPago: '2026-12-01',
          numeroPoliza: 'POL-2026-00001',
          clienteNombre: 'María Pérez',
          monto: '100.50',
          metodo: 'TRANSFERENCIA',
          referencia: 'TRF-1',
          codigoRecibo: 'RC-ABCDEF123456',
        },
        {
          pagoId: '44444444-4444-4444-8444-444444444444',
          fechaPago: '2026-12-03',
          numeroPoliza: 'POL-2026-00002',
          clienteNombre: 'Juan López',
          monto: '49.50',
          metodo: 'DEPOSITO',
          referencia: 'DEP-2',
          codigoRecibo: 'RC-ABCDEF654321',
        },
      ]);

      const caso = new ObtenerConciliacionAseguradoraUseCase(repo);
      const res = await caso.ejecutar({
        aseguradoraId: ASEGURADORA_ID,
        desde: '2026-12-01',
        hasta: '2026-12-31',
      });

      expect(res.totalPagos).toBe(2);
      expect(res.montoTotal).toBe('150.00');
      expect(res.aseguradora.nombre).toBe('Seguros Equinoccial');
      expect(res.items).toHaveLength(2);
    });

    it('lanza 404 si la aseguradora no existe', async () => {
      const repo = crearRepo();
      repo.buscarAseguradoraResumen.mockResolvedValue(null);

      const caso = new ObtenerConciliacionAseguradoraUseCase(repo);
      await expect(
        caso.ejecutar({
          aseguradoraId: ASEGURADORA_ID,
          desde: '2026-12-01',
          hasta: '2026-12-31',
        }),
      ).rejects.toBeInstanceOf(NoEncontradoError);
    });
  });

  describe('ObtenerCarteraVencidaUseCase (HU-44)', () => {
    it('agrupa cuotas vencidas por cliente y por aseguradora calculando días de atraso', async () => {
      const repo = crearRepo();
      const filas: CuotaVencidaCruda[] = [
        {
          cuotaId: '55555555-5555-4555-8555-555555555555',
          polizaId: '66666666-6666-4666-8666-666666666666',
          numeroPoliza: 'POL-2026-00001',
          aseguradoraId: ASEGURADORA_ID,
          aseguradoraNombre: 'Seguros Equinoccial',
          clienteId: CLIENTE_ID,
          clienteNombre: 'María Pérez',
          numeroCuota: 1,
          fechaVencimiento: '2026-11-27',
          valor: '200.00',
          valorPagado: '50.00',
        },
        {
          cuotaId: '77777777-7777-4777-8777-777777777777',
          polizaId: '66666666-6666-4666-8666-666666666666',
          numeroPoliza: 'POL-2026-00001',
          aseguradoraId: ASEGURADORA_ID,
          aseguradoraNombre: 'Seguros Equinoccial',
          clienteId: CLIENTE_ID,
          clienteNombre: 'María Pérez',
          numeroCuota: 2,
          fechaVencimiento: '2026-12-02',
          valor: '100.00',
          valorPagado: '0.00',
        },
      ];
      repo.listarCuotasVencidas.mockResolvedValue(filas);

      const caso = new ObtenerCarteraVencidaUseCase(repo, clock);
      const res = await caso.ejecutar({});

      expect(res.totalCuotas).toBe(2);
      expect(res.montoTotalVencido).toBe('250.00');
      expect(res.porCliente).toHaveLength(1);
      expect(res.porCliente[0]?.montoVencido).toBe('250.00');
      expect(res.porCliente[0]?.maxDiasAtraso).toBe(10);
      expect(res.porAseguradora).toHaveLength(1);
      expect(res.porAseguradora[0]?.montoVencido).toBe('250.00');
    });
  });
});
