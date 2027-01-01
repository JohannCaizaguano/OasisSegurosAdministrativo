import {
  confirmarTotpSchema,
  desactivarTotpSchema,
  regenerarCodigosTotpSchema,
  type ConfirmarTotpInput,
  type DesactivarTotpInput,
  type RegenerarCodigosTotpInput,
} from '@oasis/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  TriangleAlert,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { CampoContrasena } from '@/components/CampoContrasena';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { ApiError } from '@/lib/api-client';
import { useAuthStore } from '@/lib/auth-store';

import type { IniciarTotpRespuesta } from '../api';
import {
  useConfirmarTotp,
  useDesactivarTotp,
  useIniciarTotp,
  useRegenerarCodigosTotp,
} from '../hooks';

function PanelCodigosRecuperacion({
  codigos,
  alCerrar,
}: {
  codigos: string[];
  alCerrar: () => void;
}) {
  const [copiados, setCopiados] = useState(false);

  async function copiarTodos() {
    try {
      await navigator.clipboard.writeText(codigos.join('\n'));
      setCopiados(true);
      toast.success('Códigos de recuperación copiados');
    } catch {
      toast.error('No fue posible copiar los códigos');
    }
  }

  return (
    <div className="grid gap-4" data-testid="panel-codigos-recuperacion">
      <div
        role="status"
        className="flex items-start gap-2.5 rounded-md bg-estado-aviso-fondo px-3.5 py-3 text-caption font-medium text-estado-aviso"
      >
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          Guarde estos {codigos.length} códigos de recuperación en un lugar seguro. No se volverán a
          mostrar.
        </span>
      </div>

      <ul
        aria-label="Códigos de recuperación"
        className="grid grid-cols-2 gap-2 rounded-md bg-secondary p-3.5 font-mono text-label font-semibold text-foreground"
      >
        {codigos.map((codigo) => (
          <li key={codigo} className="cifra rounded-sm bg-card px-3 py-2 text-center shadow-sm">
            {codigo}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={() => void copiarTodos()}
          data-testid="boton-copiar-codigos"
        >
          {copiados ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copiados ? 'Copiados' : 'Copiar códigos'}
        </Button>
        <Button type="button" onClick={alCerrar} data-testid="boton-cerrar-codigos">
          Ya los guardé
        </Button>
      </div>
    </div>
  );
}

function DialogoRegenerarCodigos({
  abierto,
  alCerrar,
  alRegenerar,
}: {
  abierto: boolean;
  alCerrar: () => void;
  alRegenerar: (codigos: string[]) => void;
}) {
  const regenerar = useRegenerarCodigosTotp();
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const formulario = useForm<RegenerarCodigosTotpInput>({
    resolver: zodResolver(regenerarCodigosTotpSchema),
    defaultValues: { contrasenaActual: '', codigo: '' },
  });
  const errores = formulario.formState.errors;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(next) => {
        if (!next && !regenerar.isPending) {
          formulario.reset();
          setErrorApi(null);
          alCerrar();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Regenerar códigos de recuperación</DialogTitle>
          <DialogDescription>
            Los códigos anteriores dejarán de funcionar y recibirá 8 códigos nuevos que solo se
            mostrarán una vez.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={formulario.handleSubmit((datos) => {
            setErrorApi(null);
            regenerar.mutate(datos, {
              onSuccess: ({ codigosRecuperacion }) => {
                formulario.reset();
                alCerrar();
                alRegenerar(codigosRecuperacion);
              },
              onError: (error) => {
                setErrorApi(
                  error instanceof ApiError
                    ? error.message
                    : 'No fue posible regenerar los códigos',
                );
              },
            });
          })}
        >
          {errorApi ? (
            <p
              role="alert"
              className="rounded-md bg-estado-error-fondo px-3 py-2.5 text-caption font-medium text-estado-error"
            >
              {errorApi}
            </p>
          ) : null}

          <div className="grid gap-1.5">
            <Label htmlFor="regenerar-contrasena">Contraseña actual</Label>
            <CampoContrasena
              id="regenerar-contrasena"
              autoComplete="current-password"
              aria-invalid={errores.contrasenaActual ? true : undefined}
              aria-describedby={errores.contrasenaActual ? 'regenerar-contrasena-error' : undefined}
              {...formulario.register('contrasenaActual')}
            />
            {errores.contrasenaActual ? (
              <p
                id="regenerar-contrasena-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.contrasenaActual.message}
              </p>
            ) : null}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="regenerar-codigo">Código TOTP</Label>
            <Input
              id="regenerar-codigo"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              className="cifra"
              aria-invalid={errores.codigo ? true : undefined}
              aria-describedby={errores.codigo ? 'regenerar-codigo-error' : undefined}
              {...formulario.register('codigo')}
            />
            {errores.codigo ? (
              <p
                id="regenerar-codigo-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.codigo.message}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="quiet" disabled={regenerar.isPending} onClick={alCerrar}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={regenerar.isPending}
              data-testid="confirmar-regenerar-totp"
            >
              {regenerar.isPending ? 'Regenerando…' : 'Regenerar códigos'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DialogoDesactivarTotp({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const desactivar = useDesactivarTotp();
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const formulario = useForm<DesactivarTotpInput>({
    resolver: zodResolver(desactivarTotpSchema),
    defaultValues: { contrasenaActual: '', codigo: '' },
  });
  const errores = formulario.formState.errors;

  return (
    <Dialog
      open={abierto}
      onOpenChange={(next) => {
        if (!next && !desactivar.isPending) {
          formulario.reset();
          setErrorApi(null);
          alCerrar();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Desactivar segundo factor</DialogTitle>
          <DialogDescription>
            Su cuenta de administrador dejará de pedir un código adicional al iniciar sesión y sus
            códigos de recuperación serán eliminados.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={formulario.handleSubmit((datos) => {
            setErrorApi(null);
            desactivar.mutate(datos, {
              onSuccess: () => {
                formulario.reset();
                alCerrar();
              },
              onError: (error) => {
                setErrorApi(
                  error instanceof ApiError
                    ? error.message
                    : 'No fue posible desactivar el segundo factor',
                );
              },
            });
          })}
        >
          {errorApi ? (
            <p
              role="alert"
              className="rounded-md bg-estado-error-fondo px-3 py-2.5 text-caption font-medium text-estado-error"
            >
              {errorApi}
            </p>
          ) : null}

          <div className="grid gap-1.5">
            <Label htmlFor="desactivar-contrasena">Contraseña actual</Label>
            <CampoContrasena
              id="desactivar-contrasena"
              autoComplete="current-password"
              aria-invalid={errores.contrasenaActual ? true : undefined}
              aria-describedby={
                errores.contrasenaActual ? 'desactivar-contrasena-error' : undefined
              }
              {...formulario.register('contrasenaActual')}
            />
            {errores.contrasenaActual ? (
              <p
                id="desactivar-contrasena-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.contrasenaActual.message}
              </p>
            ) : null}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="desactivar-codigo">Código TOTP o de recuperación</Label>
            <Input
              id="desactivar-codigo"
              type="text"
              autoComplete="one-time-code"
              placeholder="000000 o XXXX-XXXX"
              className="cifra"
              aria-invalid={errores.codigo ? true : undefined}
              aria-describedby={errores.codigo ? 'desactivar-codigo-error' : undefined}
              {...formulario.register('codigo')}
            />
            {errores.codigo ? (
              <p
                id="desactivar-codigo-error"
                role="alert"
                className="text-caption font-medium text-destructive"
              >
                {errores.codigo.message}
              </p>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="quiet"
              disabled={desactivar.isPending}
              onClick={alCerrar}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={desactivar.isPending}
              data-testid="confirmar-desactivar-totp"
            >
              {desactivar.isPending ? 'Desactivando…' : 'Desactivar segundo factor'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * HU-52: gestión del segundo factor (TOTP) para cuentas ADMIN.
 * Permite activar con QR + clave secreta, ver los 8 códigos de recuperación una sola vez,
 * regenerar códigos y desactivar con confirmación de contraseña y código.
 */
export function SegundoFactorCard() {
  const totpActivo = useAuthStore((estado) => Boolean(estado.usuario?.totpActivo));
  const iniciar = useIniciarTotp();
  const confirmar = useConfirmarTotp();

  const [configuracion, setConfiguracion] = useState<IniciarTotpRespuesta | null>(null);
  const [codigosRecuperacion, setCodigosRecuperacion] = useState<string[] | null>(null);
  const [secretoCopiado, setSecretoCopiado] = useState(false);
  const [errorConfirmar, setErrorConfirmar] = useState<string | null>(null);
  const [dialogoRegenerar, setDialogoRegenerar] = useState(false);
  const [dialogoDesactivar, setDialogoDesactivar] = useState(false);

  const formularioConfirmar = useForm<ConfirmarTotpInput>({
    resolver: zodResolver(confirmarTotpSchema),
    defaultValues: { codigo: '' },
  });
  const erroresConfirmar = formularioConfirmar.formState.errors;

  function comenzarActivacion() {
    setErrorConfirmar(null);
    setSecretoCopiado(false);
    iniciar.mutate(undefined, {
      onSuccess: (datos) => {
        setConfiguracion(datos);
        formularioConfirmar.reset({ codigo: '' });
      },
      onError: (error) => {
        toast.error(
          error instanceof ApiError
            ? error.message
            : 'No fue posible iniciar la configuración del segundo factor',
        );
      },
    });
  }

  async function copiarSecreto() {
    if (!configuracion) {
      return;
    }
    try {
      await navigator.clipboard.writeText(configuracion.secreto);
      setSecretoCopiado(true);
      toast.success('Clave secreta copiada');
    } catch {
      toast.error('No fue posible copiar la clave secreta');
    }
  }

  return (
    <Card className="animate-panel min-w-0" data-testid="tarjeta-segundo-factor">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-foreground"
          >
            <ShieldCheck className="size-6" />
          </span>
          <div className="grid min-w-0 gap-1">
            <CardTitle>Segundo factor (TOTP)</CardTitle>
            <CardDescription>
              Proteja su cuenta de administrador con un código temporal de 6 dígitos.
            </CardDescription>
          </div>
        </div>
        <span
          data-testid="estado-totp"
          className={
            totpActivo
              ? 'inline-flex items-center gap-1.5 rounded-full bg-estado-exito-fondo px-3 py-1 text-caption font-semibold text-estado-exito'
              : 'inline-flex items-center gap-1.5 rounded-full bg-estado-aviso-fondo px-3 py-1 text-caption font-semibold text-estado-aviso'
          }
        >
          {totpActivo ? (
            <>
              <ShieldCheck aria-hidden="true" className="size-3.5" />
              Activo
            </>
          ) : (
            <>
              <ShieldAlert aria-hidden="true" className="size-3.5" />
              Por activar
            </>
          )}
        </span>
      </CardHeader>

      <CardContent className="grid gap-4">
        {codigosRecuperacion ? (
          <PanelCodigosRecuperacion
            codigos={codigosRecuperacion}
            alCerrar={() => setCodigosRecuperacion(null)}
          />
        ) : totpActivo ? (
          <div className="grid gap-4">
            <p className="text-cuerpo text-muted-foreground">
              El segundo factor está activo. Cada vez que inicie sesión se le pedirá un código de su
              aplicación de autenticación o uno de sus códigos de recuperación.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDialogoRegenerar(true)}
                data-testid="boton-regenerar-codigos"
              >
                <RefreshCw aria-hidden="true" />
                Regenerar códigos de recuperación
              </Button>
              <Button
                type="button"
                variant="danger-outline"
                onClick={() => setDialogoDesactivar(true)}
                data-testid="boton-desactivar-totp"
              >
                <ShieldOff aria-hidden="true" />
                Desactivar segundo factor
              </Button>
            </div>
          </div>
        ) : configuracion ? (
          <div className="grid gap-5" data-testid="paso-configurar-totp">
            <p className="text-cuerpo text-muted-foreground">
              Escanee el código QR con su aplicación de autenticación (Google Authenticator, Authy o
              similar) o copie la clave secreta manualmente.
            </p>

            <div className="flex flex-col items-center gap-4 rounded-lg bg-background p-4 sm:flex-row sm:items-start">
              <div
                className="shrink-0 rounded-md bg-card p-3 shadow-sm"
                aria-label="Código QR para aplicación de autenticación"
              >
                <QRCodeSVG value={configuracion.otpauthUrl} size={180} />
              </div>
              <div className="grid min-w-0 flex-1 gap-2">
                <p className="text-label font-semibold">Clave secreta</p>
                <code
                  data-testid="secreto-totp"
                  className="cifra break-all rounded-md bg-card px-3 py-2 font-mono text-caption text-foreground shadow-sm"
                >
                  {configuracion.secreto}
                </code>
                <div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void copiarSecreto()}
                    data-testid="boton-copiar-secreto"
                  >
                    {secretoCopiado ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                    {secretoCopiado ? 'Copiada' : 'Copiar clave'}
                  </Button>
                </div>
              </div>
            </div>

            <form
              className="grid gap-4"
              noValidate
              onSubmit={formularioConfirmar.handleSubmit((datos) => {
                setErrorConfirmar(null);
                confirmar.mutate(datos, {
                  onSuccess: ({ codigosRecuperacion: nuevos }) => {
                    setConfiguracion(null);
                    setCodigosRecuperacion(nuevos);
                    formularioConfirmar.reset();
                    toast.success('Segundo factor activado');
                  },
                  onError: (error) => {
                    setErrorConfirmar(
                      error instanceof ApiError
                        ? error.message
                        : 'El código ingresado no es válido',
                    );
                  },
                });
              })}
            >
              {errorConfirmar ? (
                <p
                  role="alert"
                  className="rounded-md bg-estado-error-fondo px-3 py-2.5 text-caption font-medium text-estado-error"
                >
                  {errorConfirmar}
                </p>
              ) : null}

              <div className="grid gap-1.5">
                <Label htmlFor="codigo-confirmar-totp">Código de 6 dígitos</Label>
                <Input
                  id="codigo-confirmar-totp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  className="cifra h-[60px] max-w-[260px] text-center font-heading text-[26px] tracking-[0.4em]"
                  aria-invalid={erroresConfirmar.codigo ? true : undefined}
                  aria-describedby={
                    erroresConfirmar.codigo ? 'codigo-confirmar-totp-error' : undefined
                  }
                  {...formularioConfirmar.register('codigo')}
                />
                {erroresConfirmar.codigo ? (
                  <p
                    id="codigo-confirmar-totp-error"
                    role="alert"
                    className="text-caption font-medium text-destructive"
                  >
                    {erroresConfirmar.codigo.message}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={confirmar.isPending}
                  data-testid="boton-confirmar-totp"
                >
                  <KeyRound aria-hidden="true" />
                  {confirmar.isPending ? 'Confirmando…' : 'Confirmar y activar'}
                </Button>
                <Button
                  type="button"
                  variant="quiet"
                  disabled={confirmar.isPending}
                  onClick={() => {
                    setConfiguracion(null);
                    setErrorConfirmar(null);
                  }}
                >
                  Cancelar
                </Button>
              </div>
            </form>
          </div>
        ) : (
          <div className="grid gap-4">
            <p className="text-cuerpo text-muted-foreground">
              Añada una capa adicional de seguridad a su cuenta de administrador usando una
              aplicación de autenticación compatible con TOTP.
            </p>
            <div>
              <Button
                type="button"
                variant="secondary"
                disabled={iniciar.isPending}
                onClick={comenzarActivacion}
                data-testid="boton-activar-totp"
              >
                <ShieldCheck aria-hidden="true" />
                {iniciar.isPending ? 'Preparando…' : 'Activar segundo factor'}
              </Button>
            </div>
          </div>
        )}
      </CardContent>

      <DialogoRegenerarCodigos
        abierto={dialogoRegenerar}
        alCerrar={() => setDialogoRegenerar(false)}
        alRegenerar={(nuevos) => {
          setCodigosRecuperacion(nuevos);
          toast.success('Códigos de recuperación regenerados');
        }}
      />

      <DialogoDesactivarTotp
        abierto={dialogoDesactivar}
        alCerrar={() => setDialogoDesactivar(false)}
      />
    </Card>
  );
}
