import type { SolicitudTitular } from '@oasis/shared';
import { useState } from 'react';
import { toast } from 'sonner';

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
import { ApiError } from '@/lib/api-client';

import { ETIQUETAS_TIPO } from '../etiquetas';
import { useResolverSolicitud } from '../hooks';

const MINIMO = 5;
const MAXIMO = 500;

interface Props {
  solicitud: SolicitudTitular;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
}

/** D12: la solicitud se resuelve con una nota que queda en la bitácora. */
export function ResolverSolicitudDialog({ solicitud, abierto, alCambiarAbierto }: Props) {
  const resolver = useResolverSolicitud();
  const [nota, setNota] = useState('');
  const recortada = nota.trim();
  const valida = recortada.length >= MINIMO && recortada.length <= MAXIMO;

  function cerrar() {
    setNota('');
    alCambiarAbierto(false);
  }

  const error =
    resolver.error instanceof ApiError
      ? resolver.error.message
      : resolver.error
        ? 'No se pudo resolver la solicitud'
        : null;

  return (
    <Dialog open={abierto} onOpenChange={(siguiente) => (siguiente ? undefined : cerrar())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resolver la solicitud</DialogTitle>
          <DialogDescription>
            {ETIQUETAS_TIPO[solicitud.tipo]} de {solicitud.clienteNombre}. La nota queda en la
            bitácora con su nombre; el cliente no la ve.
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault();
            if (!valida) return;
            resolver.mutate(
              { id: solicitud.id, nota: recortada },
              {
                onSuccess: () => {
                  toast.success('Solicitud resuelta');
                  cerrar();
                },
              },
            );
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="nota-resolucion">Nota de la resolución</Label>
            <Textarea
              id="nota-resolucion"
              value={nota}
              maxLength={MAXIMO}
              rows={3}
              required
              aria-describedby="nota-resolucion-ayuda"
              onChange={(evento) => setNota(evento.target.value)}
            />
            <p
              id="nota-resolucion-ayuda"
              className="flex justify-between gap-3 text-caption text-muted-foreground"
            >
              <span>Entre 5 y 500 caracteres.</span>
              <span className="cifra" aria-live="polite">
                {recortada.length}/{MAXIMO}
              </span>
            </p>
          </div>

          {error ? (
            <p role="alert" className="text-caption font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="quiet" onClick={cerrar} disabled={resolver.isPending}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={resolver.isPending || !valida}
              aria-busy={resolver.isPending}
              data-testid="confirmar-resolver"
            >
              {resolver.isPending ? 'Resolviendo…' : 'Marcar resuelta'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
