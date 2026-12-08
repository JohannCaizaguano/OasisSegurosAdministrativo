import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service';
import { PrismaBusquedaRepository } from './prisma-busqueda.repository';

function crear() {
  const clientes = jest.fn().mockResolvedValue([
    {
      id: '11111111-1111-4111-8111-111111111111',
      identificacion: '1710034065',
      nombres: 'Ana',
      apellidos: 'Pérez',
      razonSocial: null,
    },
  ]);
  const polizas = jest.fn().mockResolvedValue([
    {
      id: '22222222-2222-4222-8222-222222222222',
      numero: 'POL-2026-00001',
      cliente: { nombres: 'Ana', apellidos: 'Pérez', razonSocial: null },
      ramo: { nombre: 'Vehículos' },
    },
  ]);
  const recibos = jest.fn().mockResolvedValue([
    {
      id: '33333333-3333-4333-8333-333333333333',
      codigo: 'RC-0123456789AB',
      pago: { monto: { toFixed: () => '120.00' }, poliza: { numero: 'POL-2026-00001' } },
    },
  ]);
  const prisma = {
    cliente: { findMany: clientes },
    poliza: { findMany: polizas },
    recibo: { findMany: recibos },
  } as unknown as PrismaService;
  return { repo: new PrismaBusquedaRepository(prisma), clientes, polizas, recibos };
}

describe('PrismaBusquedaRepository (HU-57)', () => {
  it('limita a cuatro resultados por grupo y arma las rutas del SPA', async () => {
    const { repo, clientes, polizas, recibos } = crear();

    const resultado = await repo.buscar('perez', {});

    expect(clientes).toHaveBeenCalledWith(expect.objectContaining({ take: 4 }));
    expect(polizas).toHaveBeenCalledWith(expect.objectContaining({ take: 4 }));
    expect(recibos).toHaveBeenCalledWith(expect.objectContaining({ take: 4 }));
    expect(resultado.clientes[0]).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      titulo: 'Ana Pérez',
      subtitulo: '1710034065',
      ruta: '/clientes/11111111-1111-4111-8111-111111111111',
    });
    expect(resultado.polizas[0]).toMatchObject({
      titulo: 'POL-2026-00001',
      subtitulo: 'Ana Pérez · Vehículos',
    });
    expect(resultado.recibos[0]).toMatchObject({
      titulo: 'RC-0123456789AB',
      subtitulo: 'POL-2026-00001 · $120.00',
    });
  });

  it('con clienteId restringe los tres grupos a ese cliente (RN-07)', async () => {
    const { repo, clientes, polizas, recibos } = crear();

    await repo.buscar('ana', { clienteId: 'cliente-1' });

    expect(clientes).toHaveBeenCalledWith({
      where: { id: 'cliente-1', busqueda: { contains: 'ana' } },
      take: 4,
      orderBy: { updatedAt: 'desc' },
      select: expect.any(Object),
    });
    const consultaPolizas = polizas.mock.calls[0][0] as { where: Record<string, unknown> };
    expect(consultaPolizas.where).toMatchObject({ clienteId: 'cliente-1' });
    expect(JSON.stringify(consultaPolizas.where)).toContain('contains');
    const consultaRecibos = recibos.mock.calls[0][0] as { where: Record<string, unknown> };
    expect(JSON.stringify(consultaRecibos.where)).toContain('cliente-1');
  });
});
