import type { Pago } from '@oasis/shared';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { EstadoInsignia } from '@/components/EstadoInsignia';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatearFecha } from '@/lib/format';

import { usePago } from '../hooks';
import { ResumenPago } from './ResumenPago';

interface Props {
  pago: Pago;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
}

/**
 * Vista rápida de un pago dentro de una póliza o de un cliente (ADR-034): el resumen y la salida a
 * su página, sin salir del detalle. El recibo se lee del detalle del pago, que es quien lo trae.
 */
export function VistaRapidaPago({ pago, abierto, alCambiarAbierto }: Props) {
  const consulta = usePago(abierto ? pago.id : undefined);
  const recibo = consulta.data?.recibo;

  return (
    <Dialog open={abierto} onOpenChange={alCambiarAbierto}>
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Pago del {formatearFecha(pago.fechaPago)}</DialogTitle>
          <DialogDescription>
            Resumen del pago; ábralo para ver sus cuotas, su seguimiento y su recibo.
          </DialogDescription>
        </DialogHeader>

        <ResumenPago pago={pago} />

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <EstadoInsignia dominio="pago" estado={pago.estado} />
          {recibo ? (
            <span className="inline-flex flex-wrap items-center gap-2 text-label text-muted-foreground">
              Recibo <span className="cifra font-semibold text-foreground">{recibo.codigo}</span>
              <EstadoInsignia dominio="recibo" estado={recibo.estado} />
            </span>
          ) : null}
        </div>

        <DialogFooter>
          {recibo ? (
            <Button asChild variant="secondary">
              <Link viewTransition to={`/recibos/${recibo.id}`}>
                Abrir recibo
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          ) : null}
          <Button asChild>
            <Link viewTransition to={`/pagos/${pago.id}`}>
              Abrir pago
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
