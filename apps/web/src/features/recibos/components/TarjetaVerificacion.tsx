import { QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { acortarHash } from '@/lib/format';

/** Tarjeta con el QR y el enlace a la verificación del recibo (exige sesión, ADR-015). */
export function TarjetaVerificacion({
  codigo,
  hashRecibo,
}: {
  codigo: string;
  hashRecibo: string;
}) {
  const urlVerificacion = `${window.location.origin}/recibos/verificar/${codigo}`;

  return (
    <Card className="animate-panel content-start [animation-delay:180ms]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-foreground">
            <QrCode aria-hidden="true" className="size-4" />
          </span>
          Verificación del recibo
        </CardTitle>
        <CardDescription>
          Quien escanee el QR debe iniciar sesión para ver el resultado.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid justify-items-center gap-4">
        <div className="rounded-lg bg-background p-4 tarjeta-interactiva" data-testid="qr-recibo">
          <QRCodeSVG
            value={urlVerificacion}
            size={180}
            bgColor="transparent"
            title={`Verificación de ${codigo}`}
          />
        </div>
        <p className="text-center font-mono text-caption break-all text-muted-foreground">
          {urlVerificacion}
        </p>
        <Button asChild size="lg" className="w-full">
          <Link
            viewTransition
            to={`/recibos/verificar/${codigo}`}
            data-testid="enlace-verificacion"
          >
            Abrir verificación
          </Link>
        </Button>
        <p className="text-center text-caption text-muted-foreground">
          Hash: {acortarHash(hashRecibo)}
        </p>
      </CardContent>
    </Card>
  );
}
