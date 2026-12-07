import type { ClockPort } from '../../../../shared-kernel/clock.port';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';
import { MarcarPolizasVencidasUseCase } from './marcar-polizas-vencidas.use-case';

describe('MarcarPolizasVencidasUseCase (HU-66)', () => {
  it('pasa la fecha de hoy en America/Guayaquil al repositorio y devuelve el conteo y duración', async () => {
    const marcarPolizasVencidas = jest.fn().mockResolvedValue(3);
    const instantes = [
      new Date('2026-12-07T04:30:00.000Z'), // 23:30 del 6 de diciembre en Guayaquil
      new Date('2026-12-07T04:30:00.015Z'),
    ];
    const clock: ClockPort = { ahora: () => instantes.shift() ?? new Date() };
    const caso = new MarcarPolizasVencidasUseCase(
      { marcarPolizasVencidas } as unknown as PolizasRepositoryPort,
      clock,
    );

    const resultado = await caso.ejecutar();

    expect(marcarPolizasVencidas).toHaveBeenCalledWith('2026-12-06');
    expect(resultado).toEqual({ actualizadas: 3, duracionMs: 15 });
  });
});
