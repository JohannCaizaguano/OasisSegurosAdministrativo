import type { ReciboDetalle } from '@oasis/shared';
import { Ban } from 'lucide-react';
import { useState } from 'react';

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
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/lib/auth-store';
import { ApiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

import { useAnularRecibo } from '../hooks';

const MINIMO = 10;
const MAXIMO = 300;

/**
 * HU-27 (D17): «Anular recibo» solo existe para el ADMIN y solo con el recibo ANCLADO. El motivo
 * es obligatorio y el cliente lo verá; la confirmación va en rojo porque no se deshace.
 */
export function AnularReciboDialog({ recibo }: { recibo: ReciboDetalle }) {
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');
  const anular = useAnularRecibo();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const recortado = motivo.trim();
  const valido = recortado.length >= MINIMO && recortado.length <= MAXIMO;

  if (!esAdmin || recibo.estado !== 'ANCLADO') {
    return null;
  }

  function cerrar() {
    setAbierto(false);
    setMotivo('');
  }

  const error =
    anular.error instanceof ApiError
      ? anular.error.message
      : anular.error
        ? 'No se pudo anular el recibo'
        : null;

  return (
    <>
      <Button type="button" variant="danger-outline" onClick={() => setAbierto(true)}>
        <Ban aria-hidden="true" />
        Anular recibo
      </Button>
      <Dialog
        open={abierto}
        onOpenChange={(siguiente) => (siguiente ? setAbierto(true) : cerrar())}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Anular el recibo {recibo.codigo}</DialogTitle>
            <DialogDescription>
              El recibo quedará anulado y el pago dejará de contar para el saldo de la póliza. El
              cliente lo verá en su portal. La acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>

          <form
            noValidate
            className="grid gap-4"
            onSubmit={(evento) => {
              evento.preventDefault();
              if (!valido) return;
              anular.mutate({ id: recibo.id, motivo: recortado }, { onSuccess: () => cerrar() });
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="motivo-anulacion">Motivo de la anulación</Label>
              <Textarea
                id="motivo-anulacion"
                value={motivo}
                maxLength={MAXIMO}
                rows={3}
                required
                aria-describedby="motivo-anulacion-ayuda"
                onChange={(evento) => setMotivo(evento.target.value)}
              />
              <p
                id="motivo-anulacion-ayuda"
                className="flex justify-between gap-3 text-caption text-muted-foreground"
              >
                <span>Entre 10 y 300 caracteres. No incluya datos personales.</span>
                <span
                  className={cn(
                    'cifra shrink-0',
                    recortado.length === 0
                      ? undefined
                      : valido
                        ? 'font-semibold text-estado-exito'
                        : 'font-semibold text-estado-aviso',
                  )}
                  aria-live="polite"
                >
                  {recortado.length}/{MAXIMO}
                </span>
              </p>
            </div>

            {error ? (
              <p role="alert" className="text-caption font-medium text-destructive">
                {error}
              </p>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="quiet" onClick={cerrar} disabled={anular.isPending}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="danger"
                disabled={anular.isPending || !valido}
                aria-busy={anular.isPending}
                data-testid="confirmar-anular"
              >
                {anular.isPending ? 'Anulando…' : 'Anular definitivamente'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
