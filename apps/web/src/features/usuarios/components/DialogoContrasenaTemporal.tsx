import { Check, Copy, KeyRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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

/** La contraseña temporal vive en estado local del padre y se descarta al cerrar (D4). */
export function DialogoContrasenaTemporal({
  contrasena,
  correoEnviado,
  alCerrar,
}: {
  contrasena: string | null;
  correoEnviado?: boolean;
  alCerrar: () => void;
}) {
  const botonCopiar = useRef<HTMLButtonElement>(null);
  const [copiada, setCopiada] = useState(false);

  useEffect(() => {
    if (contrasena) {
      botonCopiar.current?.focus();
    }
  }, [contrasena]);

  useEffect(() => {
    if (!copiada) {
      return;
    }
    const reloj = window.setTimeout(() => setCopiada(false), 2400);
    return () => window.clearTimeout(reloj);
  }, [copiada]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(contrasena ?? '');
      setCopiada(true);
      toast.success('Contraseña copiada');
    } catch {
      toast.error('No se pudo copiar; selecciónela manualmente');
    }
  }

  return (
    <Dialog
      open={contrasena !== null}
      onOpenChange={(abierto) => {
        if (!abierto) {
          setCopiada(false);
          alCerrar();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <span
            aria-hidden="true"
            className="mb-1 grid size-12 place-items-center rounded-full bg-sidebar text-sidebar-primary"
          >
            <KeyRound className="size-6" />
          </span>
          <DialogTitle>Contraseña temporal</DialogTitle>
          <DialogDescription>Esta contraseña no se volverá a mostrar.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 rounded-lg bg-secondary p-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <p
            className="px-3 py-2.5 font-mono text-[18px] tracking-[0.06em] break-all select-all"
            data-testid="contrasena-temporal"
          >
            {contrasena}
          </p>
          <Button
            ref={botonCopiar}
            type="button"
            variant="secondary"
            onClick={() => void copiar()}
            data-testid="boton-copiar-contrasena"
            className="min-w-[124px]"
          >
            {copiada ? (
              <>
                <Check aria-hidden="true" className="animate-menu text-estado-exito" />
                Copiada
              </>
            ) : (
              <>
                <Copy aria-hidden="true" />
                Copiar
              </>
            )}
          </Button>
        </div>
        {correoEnviado === false ? (
          <p
            role="status"
            className="rounded-md bg-estado-aviso-fondo px-3.5 py-2.5 text-caption font-semibold text-estado-aviso"
          >
            No se pudo enviar el correo automático. Entregue esta contraseña temporal al cliente por
            un canal seguro.
          </p>
        ) : (
          <p className="text-caption text-muted-foreground">
            Entréguela a la persona por un canal seguro: con ella iniciará sesión.
          </p>
        )}
        <DialogFooter>
          <Button type="button" onClick={alCerrar}>
            Listo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
