import type { BusquedaGlobalRespuesta } from '@oasis/shared';

import type { BusquedaRepositoryPort } from '../ports/busqueda.repository.port';
import { BuscarGlobalUseCase } from './buscar-global.use-case';

const CLIENTE = '22222222-2222-4222-8222-222222222222';

const VACIA: BusquedaGlobalRespuesta = { clientes: [], polizas: [], recibos: [] };

function crear(resultado: BusquedaGlobalRespuesta = VACIA) {
  const busqueda = { buscar: jest.fn().mockResolvedValue(resultado) };
  return {
    caso: new BuscarGlobalUseCase(busqueda as unknown as BusquedaRepositoryPort),
    busqueda,
  };
}

describe('BuscarGlobalUseCase (HU-57)', () => {
  it('busca el término sin tildes y en minúsculas', async () => {
    const { caso, busqueda } = crear();

    await caso.ejecutar('Pérez', { rol: 'ADMIN' });

    expect(busqueda.buscar).toHaveBeenCalledWith('perez', { clienteId: undefined });
  });

  it('el CLIENTE solo busca dentro de sus propios datos (RN-07)', async () => {
    const { caso, busqueda } = crear();

    await caso.ejecutar('Ana', { rol: 'CLIENTE', clienteId: CLIENTE });

    expect(busqueda.buscar).toHaveBeenCalledWith('ana', { clienteId: CLIENTE });
  });

  it('un CLIENTE sin cliente asociado no consulta y recibe grupos vacíos', async () => {
    const { caso, busqueda } = crear();

    await expect(caso.ejecutar('Ana', { rol: 'CLIENTE', clienteId: null })).resolves.toEqual(VACIA);
    expect(busqueda.buscar).not.toHaveBeenCalled();
  });

  it('el personal no filtra por cliente aunque el token traiga uno', async () => {
    const { caso, busqueda } = crear();

    await caso.ejecutar('Ana', { rol: 'OPERADOR', clienteId: CLIENTE });

    expect(busqueda.buscar).toHaveBeenCalledWith('ana', { clienteId: undefined });
  });
});
