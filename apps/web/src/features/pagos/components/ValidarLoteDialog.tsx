import type { Pago } from '@oasis/shared';
import { sumarMontos } from '@oasis/shared';
import { CircleCheck, CircleX } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { formatearMoneda } from '@/lib/format';

import { useValidarPagosLote } from '../hooks';

interface ValidarLoteDialogProps {
  pagos: Pago[];
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
  alCompletar: () => void;
}

/**
 * HU-71: confirmación explícita para validar un lote de pagos REGISTRADO y resumen detallado
 * de los recibos emitidos y los pagos que no se pudieron validar.
 */
export function ValidarLoteDialog({
  pagos,
  abierto,
  alCambiarAbierto,
  alCompletar,
}: ValidarLoteDialogProps) {
  const idCasilla = useId();
  const [confirmado, setConfirmado] = useState(false);
  const validarLote = useValidarPagosLote();

  const total = sumarMontos(pagos.map((pago) => pago.monto));
  const pagosPorId = new Map(pagos.map((pago) => [pago.id, pago]));
  const resultado = validarLote.data;

  function cerrar(nuevoEstado: boolean) {
    if (validarLote.isPending) {
      return;
    }
    if (!nuevoEstado && resultado) {
      alCompletar();
      return;
    }
    alCambiarAbierto(nuevoEstado);
  }

  function enviar() {
    if (!confirmado || validarLote.isPending) {
      return;
    }
    validarLote.mutate({
      pagoIds: pagos.map((pago) => pago.id),
      confirmado: true,
    });
  }

  return (
    <Dialog open={abierto} onOpenChange={cerrar}>
      {/* Con el resultado visible, el pie «Cerrar» es la única acción de cierre (el aspa sobra). */}
      <DialogContent className="max-w-xl gap-5" mostrarCerrar={!resultado}>
        <DialogHeader>
          <DialogTitle>Validar pagos en lote</DialogTitle>
          <DialogDescription>
            {resultado
              ? 'Resultado del procesamiento del lote.'
              : 'Se emitirá un recibo verificable por cada pago validado. El cliente lo verá en su portal. La acción no se puede deshacer.'}
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="grid gap-4">
            <dl className="grid grid-cols-2 gap-3">
              <div className="grid gap-1 rounded-lg bg-estado-exito-fondo p-3.5 text-estado-exito">
                <dt className="text-caption font-semibold">Validados</dt>
                <dd className="cifra text-cifra font-bold">{resultado.validados.length}</dd>
              </div>
              <div className="grid gap-1 rounded-lg bg-estado-error-fondo p-3.5 text-estado-error">
                <dt className="text-caption font-semibold">Con error</dt>
                <dd className="cifra text-cifra font-bold">{resultado.fallidos.length}</dd>
              </div>
            </dl>

            {resultado.validados.length > 0 ? (
              <section className="grid gap-2" aria-label="Pagos validados">
                <h3 className="text-label font-semibold">Recibos emitidos</h3>
                <ul className="grid max-h-48 gap-1.5 overflow-y-auto">
                  {resultado.validados.map((item) => {
                    const pago = pagosPorId.get(item.pagoId);
                    return (
                      <li
                        key={item.pagoId}
                        className="flex items-center justify-between gap-2 rounded-md bg-background px-3 py-2 text-label"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <CircleCheck
                            aria-hidden="true"
                            className="size-4 shrink-0 text-estado-exito"
                          />
                          <span className="truncate">
                            {pago?.referencia ?? pago?.numeroPoliza ?? item.pagoId.slice(0, 8)}
                          </span>
                        </span>
                        <Link
                          viewTransition
                          to={`/recibos/${item.reciboId}`}
                          className="cifra shrink-0 font-semibold text-link underline underline-offset-3"
                        >
                          {item.codigo}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            {resultado.fallidos.length > 0 ? (
              <section className="grid gap-2" aria-label="Pagos con error">
                <h3 className="text-label font-semibold text-estado-error">No se validaron</h3>
                <ul className="grid max-h-48 gap-1.5 overflow-y-auto">
                  {resultado.fallidos.map((item) => {
                    const pago = pagosPorId.get(item.pagoId);
                    return (
                      <li
                        key={item.pagoId}
                        className="grid gap-0.5 rounded-md bg-estado-error-fondo px-3 py-2 text-label text-estado-error"
                      >
                        <span className="flex items-center gap-2 font-semibold">
                          <CircleX aria-hidden="true" className="size-4 shrink-0" />
                          {pago?.referencia ?? pago?.numeroPoliza ?? item.pagoId.slice(0, 8)}
                        </span>
                        <span className="text-caption">{item.mensaje}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            <DialogFooter>
              <Button type="button" onClick={alCompletar}>
                Cerrar
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="grid gap-4">
            <div
              data-superficie="noche"
              className="grid gap-1 rounded-lg bg-sidebar bg-[image:var(--night-glow)] p-4 text-sidebar-foreground shadow-noche"
            >
              <span className="text-label text-sidebar-muted">
                {pagos.length === 1 ? '1 pago seleccionado' : `${pagos.length} pagos seleccionados`}
              </span>
              <span className="cifra text-heroe leading-none font-bold text-sidebar-primary">
                {formatearMoneda(total)}
              </span>
            </div>

            <div className="flex min-h-control items-center gap-3 rounded-md bg-secondary px-3.5 py-2.5 transition-colors has-[:checked]:bg-estado-exito-fondo">
              <input
                id={idCasilla}
                type="checkbox"
                checked={confirmado}
                onChange={(evento) => setConfirmado(evento.target.checked)}
                className="size-5 shrink-0 accent-foreground"
              />
              <Label htmlFor={idCasilla} className="cursor-pointer leading-snug">
                Confirmo que revisé los {pagos.length}{' '}
                {pagos.length === 1 ? 'pago seleccionado' : 'pagos seleccionados'} y sus montos
              </Label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="quiet"
                onClick={() => alCambiarAbierto(false)}
                disabled={validarLote.isPending}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={enviar}
                disabled={!confirmado || validarLote.isPending}
                aria-busy={validarLote.isPending}
                data-testid="confirmar-validar-lote"
              >
                {validarLote.isPending
                  ? 'Validando…'
                  : pagos.length === 1
                    ? 'Validar 1 pago'
                    : `Validar ${pagos.length} pagos`}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
