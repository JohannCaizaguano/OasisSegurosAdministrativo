import type { Poliza } from '@oasis/shared';
import { ArrowRight, Building2 } from 'lucide-react';
import { Link } from 'react-router-dom';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { Plazo } from '@/components/Plazo';
import { RamoEtiqueta } from '@/components/RamoEtiqueta';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatearFecha, formatearMoneda } from '@/lib/format';

/** Vista rápida de una póliza dentro de la ficha del cliente (ADR-034), con salida a su página. */
export function VistaRapidaPoliza({
  poliza,
  abierto,
  alCambiarAbierto,
}: {
  poliza: Poliza;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
}) {
  return (
    <Dialog open={abierto} onOpenChange={alCambiarAbierto}>
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>
            Póliza <span className="cifra">{poliza.numero}</span>
          </DialogTitle>
          <DialogDescription>
            Resumen de la póliza; ábrala para ver sus cuotas y sus pagos.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <EstadoInsignia dominio="poliza" estado={poliza.estado} />
            {poliza.enMora ? <EstadoInsignia dominio="poliza" estado="EN_MORA" /> : null}
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-md bg-secondary p-3.5">
            <dt className="text-muted-foreground">Ramo</dt>
            <dd className="text-right font-semibold">
              <RamoEtiqueta codigo={poliza.ramoCodigo} nombre={poliza.ramo} className="gap-1" />
            </dd>
            <dt className="text-muted-foreground">Aseguradora</dt>
            <dd className="flex items-center justify-end gap-1.5 text-right font-semibold">
              <Building2 aria-hidden="true" className="size-4 text-muted-foreground" />
              {poliza.aseguradoraNombre ?? '—'}
            </dd>
            <dt className="text-muted-foreground">Prima</dt>
            <dd className="cifra text-right font-semibold">{formatearMoneda(poliza.primaTotal)}</dd>
            <dt className="text-muted-foreground">Vigencia</dt>
            <dd className="cifra text-right font-semibold">
              {formatearFecha(poliza.fechaInicio)} – {formatearFecha(poliza.fechaFin)}
            </dd>
          </dl>
          {poliza.estado === 'VIGENTE' ? <Plazo fecha={poliza.fechaFin} /> : null}
        </div>

        <DialogFooter>
          <Button asChild>
            <Link viewTransition to={`/polizas/${poliza.id}`}>
              Abrir póliza
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
