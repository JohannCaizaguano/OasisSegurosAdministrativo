import {
  crearCuentaClienteSchema,
  type ClienteDetalle,
  type CuentaClienteRespuesta,
} from '@oasis/shared';
import { CircleAlert, Copy, Mail, MailX } from 'lucide-react';
import { useState } from 'react';

import { Campo } from '@/components/Campo';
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
import { ApiError } from '@/lib/api-client';

import { useCrearCuentaCliente } from '../hooks';

/** `j…@dominio`: dice a qué buzón salió el correo sin publicar la dirección entera. */
function correoResumido(email: string): string {
  const [usuario, dominio] = email.split('@');
  return `${usuario?.slice(0, 1) ?? ''}…@${dominio ?? ''}`;
}

interface Props {
  cliente: ClienteDetalle;
  abierto: boolean;
  alCambiarAbierto: (abierto: boolean) => void;
}

/**
 * HU-05 (D1): crea la cuenta del cliente con una contraseña temporal que se muestra **una sola
 * vez**, junto con el resultado del correo. Al cerrar, la contraseña se descarta.
 */
export function CrearCuentaDialog({ cliente, abierto, alCambiarAbierto }: Props) {
  const crear = useCrearCuentaCliente();
  const [email, setEmail] = useState('');
  const [errorEmail, setErrorEmail] = useState<string | null>(null);
  const [resultado, setResultado] = useState<CuentaClienteRespuesta | null>(null);
  const [copia, setCopia] = useState<'ok' | 'error' | null>(null);

  function cerrar() {
    // La contraseña temporal no sobrevive al cierre del diálogo.
    setResultado(null);
    setEmail('');
    setErrorEmail(null);
    setCopia(null);
    alCambiarAbierto(false);
  }

  function crearCuenta() {
    const validado = crearCuentaClienteSchema.safeParse({ email });
    if (!validado.success) {
      setErrorEmail(
        validado.error.issues.find((issue) => issue.path[0] === 'email')?.message ??
          'Correo electrónico inválido',
      );
      return;
    }
    setErrorEmail(null);
    crear.mutate(
      { id: cliente.id, datos: validado.data },
      { onSuccess: (respuesta) => setResultado(respuesta) },
    );
  }

  async function copiar(contrasena: string) {
    try {
      await navigator.clipboard.writeText(contrasena);
      setCopia('ok');
    } catch {
      setCopia('error');
    }
  }

  const errorGeneral =
    crear.error instanceof ApiError
      ? crear.error.message
      : crear.error
        ? 'No se pudo crear la cuenta'
        : null;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(siguiente) => (siguiente ? alCambiarAbierto(true) : cerrar())}
    >
      <DialogContent className="max-w-[560px]">
        <DialogHeader>
          <DialogTitle>Crear cuenta del cliente</DialogTitle>
          <DialogDescription>
            Se genera una contraseña temporal y el cliente deberá cambiarla en su primer ingreso.
            Solo puede tener una cuenta.
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <div className="grid gap-4" data-testid="cuenta-creada">
            <div className="grid gap-2 rounded-lg bg-background p-3.5">
              <p className="text-caption text-muted-foreground">Contraseña temporal</p>
              <code
                data-testid="contrasena-temporal"
                className="font-mono text-title font-bold break-all"
              >
                {resultado.contrasenaTemporal}
              </code>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="w-fit"
                onClick={() => void copiar(resultado.contrasenaTemporal)}
              >
                <Copy aria-hidden="true" />
                {copia === 'ok' ? 'Copiada' : 'Copiar'}
              </Button>
              <p aria-live="polite" className="text-caption">
                {copia === 'ok' ? 'Contraseña copiada al portapapeles.' : null}
                {copia === 'error'
                  ? 'No se pudo copiar: seleccione la contraseña y cópiela a mano.'
                  : null}
              </p>
            </div>

            <p
              role="note"
              className="flex items-start gap-2 rounded-md bg-estado-aviso-fondo p-3 text-label text-estado-aviso"
            >
              <CircleAlert aria-hidden="true" className="mt-px size-[18px] shrink-0" />
              <span>
                <strong>No se volverá a mostrar.</strong> Cópiela ahora y entréguesela al cliente
                por un medio seguro.
              </span>
            </p>

            <p
              data-testid="resultado-correo"
              className="flex items-start gap-2 text-label text-muted-foreground"
            >
              {resultado.correoEnviado ? (
                <Mail aria-hidden="true" className="mt-px size-[18px] shrink-0" />
              ) : (
                <MailX aria-hidden="true" className="mt-px size-[18px] shrink-0" />
              )}
              <span>
                {resultado.correoEnviado
                  ? `Enviada a ${correoResumido(resultado.usuario.email)}`
                  : 'El cliente no tiene correo: entréguela por otro medio'}
              </span>
            </p>

            <DialogFooter>
              <Button type="button" onClick={cerrar} data-testid="boton-listo-cuenta">
                Listo
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(evento) => {
              evento.preventDefault();
              crearCuenta();
            }}
          >
            <Campo
              id="cuenta-email"
              label="Correo de la cuenta (opcional)"
              ayuda={`Si lo deja vacío se usa el correo del cliente: ${cliente.email}.`}
              error={errorEmail ?? undefined}
            >
              {(atributos) => (
                <Input
                  {...atributos}
                  type="email"
                  autoComplete="off"
                  placeholder="cliente@dominio.com"
                  value={email}
                  onChange={(evento) => setEmail(evento.target.value)}
                />
              )}
            </Campo>

            {errorGeneral ? (
              <p role="alert" className="text-caption font-medium text-destructive">
                {errorGeneral}
              </p>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="quiet" onClick={cerrar} disabled={crear.isPending}>
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={crear.isPending}
                aria-busy={crear.isPending}
                data-testid="boton-crear-cuenta"
              >
                {crear.isPending ? 'Creando…' : 'Crear cuenta'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
