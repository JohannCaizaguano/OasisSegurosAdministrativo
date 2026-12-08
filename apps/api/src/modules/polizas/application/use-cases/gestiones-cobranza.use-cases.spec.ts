import type { GestionCobranza } from '@oasis/shared';

import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';
import {
  CrearGestionCobranzaUseCase,
  ListarGestionesCobranzaUseCase,
} from './gestiones-cobranza.use-cases';

const CUOTA_ID = '11111111-1111-4111-8111-111111111111';
const USUARIO_ID = '22222222-2222-4222-8222-222222222222';

const GESTION: GestionCobranza = {
  id: '33333333-3333-4333-8333-333333333333',
  cuotaId: CUOTA_ID,
  contactado: true,
  nota: 'Cliente promete pagar el viernes',
  promesaPagoFecha: '2026-12-11',
  registradoPorId: USUARIO_ID,
  registradoPorNombre: 'Operador Oasis',
  creadoEn: '2026-12-07T12:00:00.000Z',
};

describe('GestionesCobranzaUseCases (HU-77)', () => {
  const crearRepo = () =>
    ({
      existeCuota: jest.fn(),
      listarGestionesCobranza: jest.fn(),
      crearGestionCobranza: jest.fn(),
    }) as unknown as jest.Mocked<PolizasRepositoryPort>;

  it('lista el historial de gestiones de una cuota existente', async () => {
    const repo = crearRepo();
    repo.existeCuota.mockResolvedValue(true);
    repo.listarGestionesCobranza.mockResolvedValue([GESTION]);

    const caso = new ListarGestionesCobranzaUseCase(repo);
    const res = await caso.ejecutar(CUOTA_ID);

    expect(res).toEqual([GESTION]);
    expect(repo.listarGestionesCobranza).toHaveBeenCalledWith(CUOTA_ID);
  });

  it('lanza 404 al listar gestiones de una cuota inexistente', async () => {
    const repo = crearRepo();
    repo.existeCuota.mockResolvedValue(false);

    const caso = new ListarGestionesCobranzaUseCase(repo);
    await expect(caso.ejecutar(CUOTA_ID)).rejects.toBeInstanceOf(NoEncontradoError);
  });

  it('registra una gestión de cobranza con fecha de promesa de pago', async () => {
    const repo = crearRepo();
    repo.existeCuota.mockResolvedValue(true);
    repo.crearGestionCobranza.mockResolvedValue(GESTION);

    const caso = new CrearGestionCobranzaUseCase(repo);
    const res = await caso.ejecutar(CUOTA_ID, USUARIO_ID, {
      contactado: true,
      nota: 'Cliente promete pagar el viernes',
      promesaPagoFecha: '2026-12-11',
    });

    expect(res).toEqual(GESTION);
    expect(repo.crearGestionCobranza).toHaveBeenCalledWith({
      cuotaId: CUOTA_ID,
      creadoPorId: USUARIO_ID,
      contactado: true,
      nota: 'Cliente promete pagar el viernes',
      promesaPagoFecha: '2026-12-11',
    });
  });

  it('lanza 404 al registrar una gestión en una cuota inexistente', async () => {
    const repo = crearRepo();
    repo.existeCuota.mockResolvedValue(false);

    const caso = new CrearGestionCobranzaUseCase(repo);
    await expect(
      caso.ejecutar(CUOTA_ID, USUARIO_ID, { contactado: false, nota: 'No contestó' }),
    ).rejects.toBeInstanceOf(NoEncontradoError);
  });
});
