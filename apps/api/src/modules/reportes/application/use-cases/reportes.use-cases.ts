import type {
  CarteraVencidaQuery,
  CarteraVencidaRespuesta,
  ConciliacionAseguradoraQuery,
  ConciliacionAseguradoraRespuesta,
  CuotaVencidaReporte,
  GrupoCarteraVencidaAseguradora,
  GrupoCarteraVencidaCliente,
} from '@oasis/shared';
import { aCentavos, aMonto, fechaEnGuayaquil } from '@oasis/shared';

import type { ClockPort } from '../../../../shared-kernel/clock.port';
import { NoEncontradoError } from '../../../../shared-kernel/domain-error';
import type { ReportesRepositoryPort } from '../ports/reportes.repository.port';

const MS_POR_DIA = 86_400_000;

function calcularDiasAtraso(fechaVencimiento: string, hoy: string): number {
  const diff = Date.parse(`${hoy}T00:00:00.000Z`) - Date.parse(`${fechaVencimiento}T00:00:00.000Z`);
  return Math.max(0, Math.floor(diff / MS_POR_DIA));
}

export class ObtenerConciliacionAseguradoraUseCase {
  constructor(private readonly reportes: ReportesRepositoryPort) {}

  async ejecutar(query: ConciliacionAseguradoraQuery): Promise<ConciliacionAseguradoraRespuesta> {
    const aseguradora = await this.reportes.buscarAseguradoraResumen(query.aseguradoraId);
    if (!aseguradora) {
      throw new NoEncontradoError('Aseguradora', query.aseguradoraId);
    }

    const items = await this.reportes.listarPagosConciliacion({
      aseguradoraId: query.aseguradoraId,
      desde: query.desde,
      hasta: query.hasta,
    });
    const totalCentavos = items.reduce((acc, item) => acc + aCentavos(item.monto), 0);

    return {
      aseguradora,
      desde: query.desde,
      hasta: query.hasta,
      totalPagos: items.length,
      montoTotal: aMonto(totalCentavos),
      items,
    };
  }
}

export class ObtenerCarteraVencidaUseCase {
  constructor(
    private readonly reportes: ReportesRepositoryPort,
    private readonly clock: ClockPort,
  ) {}

  async ejecutar(query: CarteraVencidaQuery): Promise<CarteraVencidaRespuesta> {
    const ahora = this.clock.ahora();
    const hoy = fechaEnGuayaquil(ahora);
    const filas = await this.reportes.listarCuotasVencidas({
      aseguradoraId: query.aseguradoraId,
      clienteId: query.clienteId,
      hoy,
    });

    const clientes = new Map<
      string,
      {
        clienteId: string;
        clienteNombre: string;
        centavos: number;
        maxDiasAtraso: number;
        cuotas: CuotaVencidaReporte[];
      }
    >();
    const aseguradoras = new Map<
      string,
      {
        aseguradoraId: string;
        aseguradoraNombre: string;
        totalCuotas: number;
        centavos: number;
      }
    >();

    let totalCentavos = 0;

    for (const fila of filas) {
      const pendienteCentavos = Math.max(0, aCentavos(fila.valor) - aCentavos(fila.valorPagado));
      const diasAtraso = calcularDiasAtraso(fila.fechaVencimiento, hoy);
      totalCentavos += pendienteCentavos;

      const cuotaReporte: CuotaVencidaReporte = {
        cuotaId: fila.cuotaId,
        polizaId: fila.polizaId,
        numeroPoliza: fila.numeroPoliza,
        aseguradoraId: fila.aseguradoraId,
        aseguradoraNombre: fila.aseguradoraNombre,
        numeroCuota: fila.numeroCuota,
        fechaVencimiento: fila.fechaVencimiento,
        diasAtraso,
        pendiente: aMonto(pendienteCentavos),
      };

      const grupoCliente = clientes.get(fila.clienteId);
      if (grupoCliente) {
        grupoCliente.centavos += pendienteCentavos;
        grupoCliente.maxDiasAtraso = Math.max(grupoCliente.maxDiasAtraso, diasAtraso);
        grupoCliente.cuotas.push(cuotaReporte);
      } else {
        clientes.set(fila.clienteId, {
          clienteId: fila.clienteId,
          clienteNombre: fila.clienteNombre,
          centavos: pendienteCentavos,
          maxDiasAtraso: diasAtraso,
          cuotas: [cuotaReporte],
        });
      }

      const grupoAseg = aseguradoras.get(fila.aseguradoraId);
      if (grupoAseg) {
        grupoAseg.totalCuotas += 1;
        grupoAseg.centavos += pendienteCentavos;
      } else {
        aseguradoras.set(fila.aseguradoraId, {
          aseguradoraId: fila.aseguradoraId,
          aseguradoraNombre: fila.aseguradoraNombre,
          totalCuotas: 1,
          centavos: pendienteCentavos,
        });
      }
    }

    const porCliente: GrupoCarteraVencidaCliente[] = Array.from(clientes.values())
      .sort((a, b) => b.centavos - a.centavos || b.maxDiasAtraso - a.maxDiasAtraso)
      .map((grupo) => ({
        clienteId: grupo.clienteId,
        clienteNombre: grupo.clienteNombre,
        totalCuotas: grupo.cuotas.length,
        montoVencido: aMonto(grupo.centavos),
        maxDiasAtraso: grupo.maxDiasAtraso,
        cuotas: grupo.cuotas,
      }));

    const porAseguradora: GrupoCarteraVencidaAseguradora[] = Array.from(aseguradoras.values())
      .sort((a, b) => b.centavos - a.centavos)
      .map((grupo) => ({
        aseguradoraId: grupo.aseguradoraId,
        aseguradoraNombre: grupo.aseguradoraNombre,
        totalCuotas: grupo.totalCuotas,
        montoVencido: aMonto(grupo.centavos),
      }));

    return {
      generadoEn: ahora.toISOString(),
      totalCuotas: filas.length,
      montoTotalVencido: aMonto(totalCentavos),
      porCliente,
      porAseguradora,
    };
  }
}
