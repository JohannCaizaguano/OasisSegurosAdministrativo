import type { MisPoliza } from '@oasis/shared';
import { TriangleAlert } from 'lucide-react';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { RamoEtiqueta } from '@/components/RamoEtiqueta';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import { BarraAvance } from './BarraAvance';

function centavos(monto: string): number {
  return Math.round(Number(monto) * 100);
}

/** Lo pagado se deriva de la prima y el saldo (ADR-020); el API no manda las dos cifras juntas. */
function pagadoDe(poliza: MisPoliza): string {
  return ((centavos(poliza.primaTotal) - centavos(poliza.saldo)) / 100).toFixed(2);
}

/** Resumen de una póliza del portal: estado, saldo, avance, próxima cuota y mora (D25). */
export function ResumenPolizaPortal({ poliza }: { poliza: MisPoliza }) {
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <p className="text-title font-bold">
            <span className="cifra">{poliza.numero}</span>
          </p>
          <p className="flex flex-wrap items-center gap-2 text-label text-muted-foreground">
            <RamoEtiqueta codigo={poliza.ramoCodigo} nombre={poliza.ramo} />
            <span aria-hidden="true">·</span>
            <span>{poliza.aseguradoraNombre ?? 'Oasis Seguros'}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <EstadoInsignia dominio="poliza" estado={poliza.estado} />
          {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-label sm:grid-cols-3">
        <div className="grid gap-0.5">
          <dt className="text-caption text-muted-foreground">Prima total</dt>
          <dd className="cifra font-semibold">{formatearMoneda(poliza.primaTotal)}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-caption text-muted-foreground">Saldo</dt>
          <dd className="cifra font-bold">{formatearMoneda(poliza.saldo)}</dd>
        </div>
        <div className="col-span-2 grid gap-0.5 sm:col-span-1">
          <dt className="text-caption text-muted-foreground">Vigencia</dt>
          <dd className="cifra">
            {formatearFecha(poliza.fechaInicio)} – {formatearFecha(poliza.fechaFin)}
          </dd>
        </div>
      </dl>

      <BarraAvance
        pagado={pagadoDe(poliza)}
        primaTotal={poliza.primaTotal}
        etiqueta={`Avance del pago de la póliza ${poliza.numero}`}
      />

      {poliza.cuotaVencida ? (
        <p className="flex items-start gap-2 rounded-md bg-estado-error-fondo px-3 py-2.5 text-label text-estado-error">
          <TriangleAlert aria-hidden="true" className="mt-px size-4 shrink-0" />
          <span>{`Venció la cuota ${poliza.cuotaVencida.numero} el ${formatearFecha(poliza.cuotaVencida.fechaVencimiento)} · faltan ${formatearMoneda(poliza.cuotaVencida.pendiente)}`}</span>
        </p>
      ) : poliza.proximaCuota ? (
        <p className="rounded-md bg-background px-3 py-2.5 text-label">
          {`Próxima cuota: ${formatearFecha(poliza.proximaCuota.fechaVencimiento)} · ${formatearMoneda(poliza.proximaCuota.valor)}`}
        </p>
      ) : poliza.estado === 'VIGENTE' ? (
        <p className="text-label text-muted-foreground">Todas sus cuotas están pagadas.</p>
      ) : null}
    </div>
  );
}
