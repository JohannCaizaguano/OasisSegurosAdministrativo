import { POLITICA_DATOS_VERSION } from '@oasis/shared';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { toast } from 'sonner';

import { PaginaObligatoria } from '@/components/layout/PaginaObligatoria';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useAceptarPolitica, useSesionActual } from '@/features/auth/hooks';
import { ApiError } from '@/lib/api-client';
import { formatearSoloFecha } from '@/lib/format';

import { PoliticaV1 } from './PoliticaV1';

/**
 * HU-33 (D4 y D5): el texto de la política y su aceptación. Con `politicaPendiente` es un paso
 * obligatorio —la guarda trae aquí antes que al portal—; sin él se puede leer igual y se recuerda
 * la fecha en que se aceptó.
 */
export function PoliticaPage() {
  const sesion = useSesionActual();
  const aceptar = useAceptarPolitica();
  const [acepta, setAcepta] = useState(false);
  const [enviada, setEnviada] = useState(false);

  const pendiente = sesion.data?.politicaPendiente === true;
  const aceptadaEn = sesion.data?.politicaAceptadaEn ?? null;

  // Al aceptar, los avisos se vuelven a pedir: hasta que no llegan, esta página no manda a nadie.
  if (enviada && sesion.data && !pendiente) {
    return <Navigate to="/" replace />;
  }

  function aceptarPolitica() {
    aceptar.mutate(
      { version: POLITICA_DATOS_VERSION },
      {
        onSuccess: () => {
          setEnviada(true);
          toast.success('Política aceptada. Gracias.');
        },
        onError: (error) => {
          toast.error(
            error instanceof ApiError ? error.message : 'No fue posible registrar la aceptación',
          );
        },
      },
    );
  }

  return (
    <PaginaObligatoria
      titulo="Política de tratamiento de datos personales"
      descripcion={
        pendiente
          ? 'Antes de usar el portal necesita conocer y aceptar esta política. Puede leerla completa aquí abajo.'
          : 'Así tratamos sus datos personales en Oasis Seguros.'
      }
    >
      <article
        aria-label="Texto de la política de tratamiento de datos"
        className="rounded-xl bg-card p-5 shadow-sm riel:p-6"
      >
        <PoliticaV1 />
      </article>

      {pendiente ? (
        <form
          noValidate
          data-testid="aceptar-politica"
          className="grid gap-3 rounded-xl bg-card p-4 shadow-sm"
          onSubmit={(evento) => {
            evento.preventDefault();
            if (acepta) {
              aceptarPolitica();
            }
          }}
        >
          <div className="flex items-start gap-3 rounded-md bg-secondary p-3.5 transition-colors has-[:checked]:bg-estado-exito-fondo">
            <input
              id="acepto-politica"
              type="checkbox"
              checked={acepta}
              onChange={(evento) => setAcepta(evento.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-foreground"
            />
            <Label htmlFor="acepto-politica" className="cursor-pointer leading-snug">
              He leído y acepto la política de tratamiento de datos
            </Label>
          </div>
          <Button
            type="submit"
            disabled={!acepta || aceptar.isPending}
            aria-describedby="motivo-aceptar"
            data-testid="boton-aceptar-politica"
          >
            <ShieldCheck aria-hidden="true" />
            {aceptar.isPending ? 'Guardando…' : 'Aceptar y continuar'}
          </Button>
          <p id="motivo-aceptar" aria-live="polite" className="text-caption text-muted-foreground">
            {acepta
              ? 'Al continuar, el sistema registra la fecha y la versión aceptada.'
              : 'Marque la casilla para poder continuar.'}
          </p>
        </form>
      ) : (
        <div className="grid gap-3 rounded-xl bg-card p-4 shadow-sm">
          <p className="text-caption text-muted-foreground">
            {aceptadaEn ? (
              <>
                Usted aceptó esta versión el{' '}
                <span className="cifra">{formatearSoloFecha(aceptadaEn)}</span>.
              </>
            ) : (
              'Esta versión todavía no está registrada como aceptada en su cuenta.'
            )}
          </p>
          <Button asChild variant="secondary">
            <Link viewTransition to="/" data-testid="volver-del-politica">
              <ArrowLeft aria-hidden="true" />
              Volver al inicio
            </Link>
          </Button>
        </div>
      )}
    </PaginaObligatoria>
  );
}
