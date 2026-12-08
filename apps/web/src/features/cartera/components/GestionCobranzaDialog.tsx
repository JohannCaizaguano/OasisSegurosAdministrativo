import type { CrearGestionCobranzaInput, FilaCartera } from '@oasis/shared';
import { crearGestionCobranzaSchema } from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { MessageSquare, PhoneCall, PhoneOff } from 'lucide-react';
import { useForm, type Resolver } from 'react-hook-form';

import { Campo } from '@/components/Campo';
import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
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
import { formatearFecha, formatearFechaHoraEcuador, formatearMoneda } from '@/lib/format';

import { useCrearGestionCobranza, useGestionesCobranza } from '../hooks';

interface Props {
  fila: FilaCartera;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
}

/** HU-77: historial y registro de gestiones de cobranza sobre una cuota. */
export function GestionCobranzaDialog({ fila, abierto, alCambiarAbierto }: Props) {
  const gestionesQuery = useGestionesCobranza(abierto ? fila.cuotaId : undefined);
  const crear = useCrearGestionCobranza(fila.cuotaId);

  const formulario = useForm<CrearGestionCobranzaInput>({
    resolver: zodResolver(crearGestionCobranzaSchema) as Resolver<CrearGestionCobranzaInput>,
    mode: 'onTouched',
    defaultValues: {
      contactado: true,
      nota: '',
      promesaPagoFecha: undefined,
    },
  });

  const errores = formulario.formState.errors;
  const gestiones = gestionesQuery.data ?? [];

  return (
    <Dialog open={abierto} onOpenChange={alCambiarAbierto}>
      <DialogContent className="max-w-[640px]">
        <DialogHeader>
          <DialogTitle>Seguimiento de cobranza</DialogTitle>
          <DialogDescription>
            {fila.cliente.nombre} · Póliza {fila.poliza.numero} · Cuota {fila.numero} · Pendiente{' '}
            {formatearMoneda(fila.pendiente)} (vence {formatearFecha(fila.fechaVencimiento)})
          </DialogDescription>
        </DialogHeader>

        <form
          noValidate
          className="grid gap-4 rounded-lg bg-background p-4"
          onSubmit={formulario.handleSubmit((datos) => {
            crear.mutate(
              {
                contactado: datos.contactado,
                nota: datos.nota.trim(),
                promesaPagoFecha: datos.promesaPagoFecha || undefined,
              },
              {
                onSuccess: () => {
                  formulario.reset({
                    contactado: true,
                    nota: '',
                    promesaPagoFecha: undefined,
                  });
                },
              },
            );
          })}
        >
          <div className="flex min-h-control items-center gap-2.5">
            <input
              id="gestion-contactado"
              type="checkbox"
              className="size-5 shrink-0 accent-foreground"
              {...formulario.register('contactado')}
            />
            <Label htmlFor="gestion-contactado" className="cursor-pointer">
              Se logró contactar al cliente
            </Label>
          </div>

          <Campo
            id="gestion-nota"
            label="Nota de gestión"
            ayuda="Resuma lo acordado con el cliente (máximo 500 caracteres)."
            error={errores.nota?.message}
          >
            {(atributos) => (
              <Textarea
                {...atributos}
                rows={3}
                maxLength={500}
                placeholder="Ej.: Cliente indicó que transferirá el viernes"
                {...formulario.register('nota')}
              />
            )}
          </Campo>

          <Campo
            id="gestion-promesa"
            label="Fecha de promesa de pago (opcional)"
            error={errores.promesaPagoFecha?.message}
          >
            {(atributos) => (
              <Input {...atributos} type="date" {...formulario.register('promesaPagoFecha')} />
            )}
          </Campo>

          <DialogFooter>
            <Button type="submit" disabled={crear.isPending}>
              {crear.isPending ? 'Registrando…' : 'Registrar gestión'}
            </Button>
          </DialogFooter>
        </form>

        <section aria-label="Historial de gestiones" className="grid gap-2.5">
          <h3 className="text-label font-semibold">Historial de gestiones ({gestiones.length})</h3>
          {gestionesQuery.isLoading ? (
            <EsqueletoTabla filas={2} />
          ) : gestionesQuery.isError ? (
            <AvisoError
              error={gestionesQuery.error}
              alReintentar={() => void gestionesQuery.refetch()}
            />
          ) : gestiones.length === 0 ? (
            <AvisoVacio
              icono={MessageSquare}
              descripcion="Las llamadas, mensajes y promesas de pago quedarán registrados aquí."
            >
              Sin gestiones registradas todavía
            </AvisoVacio>
          ) : (
            <ul className="m-0 grid max-h-64 list-none gap-2 overflow-y-auto p-0">
              {gestiones.map((gestion) => (
                <li
                  key={gestion.id}
                  className="grid gap-1 rounded-md border border-border bg-card p-3 text-caption"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      {gestion.contactado ? (
                        <>
                          <PhoneCall aria-hidden="true" className="size-3.5 text-estado-exito" />
                          Contactado
                        </>
                      ) : (
                        <>
                          <PhoneOff aria-hidden="true" className="size-3.5 text-estado-aviso" />
                          Sin contacto
                        </>
                      )}
                      {gestion.registradoPorNombre ? ` · ${gestion.registradoPorNombre}` : ''}
                    </span>
                    <span className="cifra text-muted-foreground">
                      {formatearFechaHoraEcuador(gestion.creadoEn)}
                    </span>
                  </div>
                  <p className="text-cuerpo text-foreground">{gestion.nota}</p>
                  {gestion.promesaPagoFecha ? (
                    <p className="cifra font-medium text-muted-foreground">
                      Promesa de pago: {formatearFecha(gestion.promesaPagoFecha)}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
