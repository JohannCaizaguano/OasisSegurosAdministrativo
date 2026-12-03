import type { SolicitudTitular } from '@oasis/shared';
import { ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { AvisoError } from '@/components/DataState';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCliente } from '@/features/clientes/hooks';
import { ApiError } from '@/lib/api-client';

import { useResolverSolicitud } from '../hooks';

const MINIMO_NOTA = 5;
const MAXIMO_NOTA = 500;

interface Props {
  solicitud: SolicitudTitular;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
}

/**
 * D13: la eliminación es irreversible y solo la resuelve el ADMIN. La segunda confirmación exige
 * teclear la identificación exacta; el botón rojo no se habilita por inercia.
 */
export function AnonimizarSolicitudDialog({ solicitud, abierto, alCambiarAbierto }: Props) {
  const cliente = useCliente(solicitud.clienteId);
  const resolver = useResolverSolicitud();
  const [nota, setNota] = useState('');
  const [identificacion, setIdentificacion] = useState('');

  const notaRecortada = nota.trim();
  const notaValida = notaRecortada.length >= MINIMO_NOTA && notaRecortada.length <= MAXIMO_NOTA;
  const identificacionExacta =
    !!cliente.data && identificacion.trim() === cliente.data.identificacion;

  function cerrar() {
    setNota('');
    setIdentificacion('');
    alCambiarAbierto(false);
  }

  const error =
    resolver.error instanceof ApiError
      ? resolver.error.message
      : resolver.error
        ? 'No se pudo anonimizar al titular'
        : null;

  return (
    <Dialog open={abierto} onOpenChange={(siguiente) => (siguiente ? undefined : cerrar())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Anonimizar los datos del titular</DialogTitle>
          <DialogDescription>
            Se reemplazarán los datos personales de {solicitud.clienteNombre}, se desactivará su
            cuenta y sus recibos quedarán sin contenido. La acción no se puede deshacer.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <p
            role="note"
            className="flex items-start gap-2 rounded-md bg-estado-error-fondo p-3 text-label text-estado-error"
          >
            <ShieldOff aria-hidden="true" className="mt-px size-[18px] shrink-0" />
            <span>
              Escriba la identificación exacta del titular para confirmar. No se muestra aquí:
              búsquela en su ficha.
            </span>
          </p>

          {cliente.isError ? (
            <AvisoError error={cliente.error} alReintentar={() => void cliente.refetch()} />
          ) : null}

          <div className="grid gap-1.5">
            <Label htmlFor="identificacion-titular">Identificación del titular</Label>
            <Input
              id="identificacion-titular"
              autoComplete="off"
              aria-describedby="identificacion-ayuda"
              value={identificacion}
              onChange={(evento) => setIdentificacion(evento.target.value)}
            />
            <p id="identificacion-ayuda" className="text-caption text-muted-foreground">
              {cliente.data && !identificacionExacta && identificacion.length > 0
                ? 'La identificación no coincide con la del titular.'
                : 'Escríbala tal como figura en su ficha.'}
            </p>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="nota-anonimizar">Nota de la resolución</Label>
            <Textarea
              id="nota-anonimizar"
              value={nota}
              maxLength={MAXIMO_NOTA}
              rows={3}
              required
              aria-describedby="nota-anonimizar-ayuda"
              onChange={(evento) => setNota(evento.target.value)}
            />
            <p
              id="nota-anonimizar-ayuda"
              className="flex justify-between gap-3 text-caption text-muted-foreground"
            >
              <span>Entre 5 y 500 caracteres.</span>
              <span className="cifra" aria-live="polite">
                {notaRecortada.length}/{MAXIMO_NOTA}
              </span>
            </p>
          </div>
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
            type="button"
            variant="danger"
            disabled={resolver.isPending || !identificacionExacta || !notaValida}
            aria-busy={resolver.isPending}
            data-testid="confirmar-anonimizar"
            onClick={() => {
              if (!identificacionExacta || !notaValida) return;
              resolver.mutate(
                { id: solicitud.id, nota: notaRecortada },
                {
                  onSuccess: () => {
                    toast.success('Datos del titular anonimizados', {
                      description: 'La cuenta quedó desactivada y los recibos sin contenido.',
                    });
                    cerrar();
                  },
                },
              );
            }}
          >
            {resolver.isPending ? 'Anonimizando…' : 'Anonimizar definitivamente'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
