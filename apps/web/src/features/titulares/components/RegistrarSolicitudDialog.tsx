import type { ClienteDetalle, TipoSolicitudTitular } from '@oasis/shared';
import { TIPOS_SOLICITUD_TITULAR } from '@oasis/shared';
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
import { ApiError } from '@/lib/api-client';
import { formatearSoloFecha } from '@/lib/format';
import { cn } from '@/lib/utils';

import { ETIQUETAS_TIPO } from '../etiquetas';
import { useRegistrarSolicitud } from '../hooks';

const DESCRIPCIONES: Record<TipoSolicitudTitular, string> = {
  ACCESO: 'Entrega una copia de sus datos personales, sus pólizas, sus pagos y sus recibos.',
  RECTIFICACION: 'Corrige los datos personales del cliente que estén equivocados.',
  ELIMINACION: 'Anonimiza sus datos y desvincula sus recibos. Solo la resuelve un administrador.',
};

interface Props {
  cliente: ClienteDetalle;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
}

/** HU-53 (D12): registra la solicitud del titular desde su ficha y anuncia su vencimiento. */
export function RegistrarSolicitudDialog({ cliente, abierto, alCambiarAbierto }: Props) {
  const registrar = useRegistrarSolicitud();
  const [tipo, setTipo] = useState<TipoSolicitudTitular | null>(null);

  function cerrar() {
    setTipo(null);
    alCambiarAbierto(false);
  }

  const error =
    registrar.error instanceof ApiError
      ? registrar.error.message
      : registrar.error
        ? 'No se pudo registrar la solicitud'
        : null;

  return (
    <Dialog open={abierto} onOpenChange={(siguiente) => (siguiente ? undefined : cerrar())}>
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Registrar solicitud del titular</DialogTitle>
          <DialogDescription>
            Solicitud de {cliente.nombres} {cliente.apellidos}. El plazo de respuesta es de 10 días
            calendario y queda en la bitácora.
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault();
            if (!tipo) return;
            registrar.mutate(
              { clienteId: cliente.id, tipo },
              {
                onSuccess: (solicitud) => {
                  toast.success('Solicitud registrada', {
                    description: `Vence el ${formatearSoloFecha(solicitud.venceEn)}.`,
                  });
                  cerrar();
                },
              },
            );
          }}
        >
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-label font-semibold">Tipo de solicitud</legend>
            {TIPOS_SOLICITUD_TITULAR.map((opcion) => {
              const elegida = tipo === opcion;
              return (
                <label
                  key={opcion}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-md border p-3 transition-colors duration-150',
                    elegida
                      ? 'border-foreground bg-secondary'
                      : 'border-input bg-card hover:bg-secondary/50',
                  )}
                >
                  <input
                    type="radio"
                    name="tipo-solicitud"
                    value={opcion}
                    checked={elegida}
                    onChange={() => setTipo(opcion)}
                    className="mt-1 size-4 shrink-0 accent-foreground"
                  />
                  <span className="grid gap-0.5">
                    <span className="text-label font-semibold">{ETIQUETAS_TIPO[opcion]}</span>
                    <span className="text-caption text-muted-foreground">
                      {DESCRIPCIONES[opcion]}
                    </span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          {error ? (
            <p role="alert" className="text-caption font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="quiet" onClick={cerrar} disabled={registrar.isPending}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={registrar.isPending || !tipo}
              aria-busy={registrar.isPending}
              data-testid="boton-registrar-solicitud"
            >
              {registrar.isPending ? 'Registrando…' : 'Registrar solicitud'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
