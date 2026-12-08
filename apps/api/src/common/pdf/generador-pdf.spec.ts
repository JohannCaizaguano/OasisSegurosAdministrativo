import type {
  CarteraVencidaRespuesta,
  ConciliacionAseguradoraRespuesta,
  ReciboImprimible,
} from '@oasis/shared';

import {
  generarPdfCarteraVencida,
  generarPdfConciliacion,
  generarPdfRecibo,
} from './generador-pdf';

describe('generador-pdf', () => {
  it('genera un PDF válido para un recibo de pago sin incluir sal ni payload', async () => {
    const recibo: ReciboImprimible = {
      codigo: 'RC-ABCDEF123456',
      estadoAnclaje: 'ANCLADO',
      emitidoEn: '2026-12-01T15:00:00.000Z',
      ancladoEn: '2026-12-01T15:05:00.000Z',
      explorerUrl: 'https://amoy.polygonscan.com/tx/0xabc',
      pago: {
        monto: '250.00',
        fechaPago: '2026-12-01',
        metodo: 'TRANSFERENCIA',
        referencia: 'TRF-001',
      },
      poliza: {
        numero: 'POL-2026-00001',
        ramo: 'Vehículos',
        aseguradora: 'Seguros Equinoccial',
      },
      cliente: {
        nombre: 'María Pérez',
        identificacionEnmascarada: '******7890',
      },
    };

    const buffer = await generarPdfRecibo(recibo);

    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(500);
    const contenido = buffer.toString('latin1');
    expect(contenido).not.toContain('payloadCanonico');
    expect(contenido).not.toContain('salSecreta');
  });

  it('genera un PDF válido para el reporte de conciliación por aseguradora', async () => {
    const reporte: ConciliacionAseguradoraRespuesta = {
      aseguradora: {
        id: '11111111-1111-4111-8111-111111111111',
        nombre: 'Seguros Equinoccial',
        ruc: '1790007502001',
      },
      desde: '2026-12-01',
      hasta: '2026-12-31',
      totalPagos: 1,
      montoTotal: '250.00',
      items: [
        {
          pagoId: '22222222-2222-4222-8222-222222222222',
          fechaPago: '2026-12-05',
          numeroPoliza: 'POL-2026-00001',
          clienteNombre: 'María Pérez',
          monto: '250.00',
          metodo: 'TRANSFERENCIA',
          referencia: 'TRF-001',
          codigoRecibo: 'RC-ABCDEF123456',
        },
      ],
    };

    const buffer = await generarPdfConciliacion(reporte);

    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(500);
  });

  it('genera un PDF válido para el reporte de cartera vencida', async () => {
    const reporte: CarteraVencidaRespuesta = {
      generadoEn: '2026-12-07T12:00:00.000Z',
      totalCuotas: 1,
      montoTotalVencido: '150.00',
      porCliente: [
        {
          clienteId: '33333333-3333-4333-8333-333333333333',
          clienteNombre: 'María Pérez',
          totalCuotas: 1,
          montoVencido: '150.00',
          maxDiasAtraso: 12,
          cuotas: [
            {
              cuotaId: '44444444-4444-4444-8444-444444444444',
              polizaId: '55555555-5555-4555-8555-555555555555',
              numeroPoliza: 'POL-2026-00001',
              aseguradoraId: '11111111-1111-4111-8111-111111111111',
              aseguradoraNombre: 'Seguros Equinoccial',
              numeroCuota: 2,
              fechaVencimiento: '2026-11-25',
              diasAtraso: 12,
              pendiente: '150.00',
            },
          ],
        },
      ],
      porAseguradora: [
        {
          aseguradoraId: '11111111-1111-4111-8111-111111111111',
          aseguradoraNombre: 'Seguros Equinoccial',
          totalCuotas: 1,
          montoVencido: '150.00',
        },
      ],
    };

    const buffer = await generarPdfCarteraVencida(reporte);

    expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(500);
  });
});
