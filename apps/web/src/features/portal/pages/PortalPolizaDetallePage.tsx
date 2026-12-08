import type { MiPolizaDetalle } from '@oasis/shared';
import { SearchX } from 'lucide-react';
import { useParams } from 'react-router-dom';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { BotonVolver } from '@/components/layout/BotonVolver';
import { Encabezado } from '@/components/layout/Encabezado';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DocumentosPolizaCard } from '@/features/polizas/components/DocumentosPolizaCard';
import { ApiError } from '@/lib/api-client';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import { ResumenPolizaPortal } from '../components/ResumenPolizaPortal';
import { useMiPolizaPortal } from '../hooks';

function ListaCuotas({ poliza }: { poliza: MiPolizaDetalle }) {
  return (
    <ul
      aria-label={`Cuotas de la póliza ${poliza.numero}`}
      className="m-0 list-none divide-y divide-border p-0"
    >
      {poliza.cuotas.map((cuota) => (
        <li
          key={cuota.id}
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3"
        >
          <span className="grid gap-0.5">
            <span className="text-label font-semibold">Cuota {cuota.numero}</span>
            <span className="text-caption text-muted-foreground">
              Vence el <span className="cifra">{formatearFecha(cuota.fechaVencimiento)}</span>
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <span className="cifra text-label font-semibold">{formatearMoneda(cuota.valor)}</span>
            <EstadoInsignia dominio="cuota" estado={cuota.estado} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function NoEncontrado() {
  return (
    <div className="grid gap-4">
      <div>
        <BotonVolver a="/portal/polizas" />
      </div>
      <AvisoVacio
        icono={SearchX}
        descripcion="La póliza no existe o no pertenece a su cuenta. Revise el enlace."
      >
        No encontrado
      </AvisoVacio>
    </div>
  );
}

/** `/portal/polizas/:id` (D19): saldo, cuotas y cobertura de una póliza propia. */
export function PortalPolizaDetallePage() {
  const { id } = useParams<{ id: string }>();
  const consulta = useMiPolizaPortal(id);

  if (consulta.isLoading) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-56 w-full rounded-lg" />
        <Skeleton className="h-40 w-full rounded-lg" />
      </div>
    );
  }

  if (consulta.error instanceof ApiError && consulta.error.statusCode === 404) {
    return <NoEncontrado />;
  }

  if (!consulta.data) {
    return (
      <div className="grid gap-4">
        <BotonVolver a="/portal/polizas" />
        <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
      </div>
    );
  }

  const poliza = consulta.data;
  const detalles = [
    poliza.bienAsegurado
      ? { etiqueta: 'Bien o persona asegurada', valor: poliza.bienAsegurado }
      : null,
    poliza.beneficiarios ? { etiqueta: 'Beneficiarios', valor: poliza.beneficiarios } : null,
    poliza.deducible ? { etiqueta: 'Deducible', valor: poliza.deducible } : null,
  ].filter((item): item is { etiqueta: string; valor: string } => item !== null);

  return (
    <div className="grid gap-5">
      <div>
        <BotonVolver a="/portal/polizas" />
      </div>
      <Encabezado
        titulo={`Póliza ${poliza.numero}`}
        descripcion={`${poliza.ramo} · ${poliza.aseguradoraNombre ?? 'Oasis Seguros'}`}
      />

      <Card>
        <CardContent className="pt-5">
          <ResumenPolizaPortal poliza={poliza} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cobertura</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {detalles.length > 0 ? (
            <dl className="grid gap-3 rounded-md bg-background p-3 sm:grid-cols-2">
              {detalles.map(({ etiqueta, valor }) => (
                <div key={etiqueta} className="grid min-w-0 gap-0.5">
                  <dt className="text-caption font-semibold text-muted-foreground">{etiqueta}</dt>
                  <dd className="text-label break-words">{valor}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {poliza.cobertura ? (
            <p className="whitespace-pre-line text-cuerpo">{poliza.cobertura}</p>
          ) : (
            <p className="text-muted-foreground">Sin cobertura registrada.</p>
          )}
          {poliza.condiciones ? (
            <details className="rounded-md bg-secondary px-4">
              <summary className="flex min-h-control cursor-pointer list-none items-center font-semibold">
                Condiciones de la póliza
              </summary>
              <p className="pb-4 whitespace-pre-line text-cuerpo">{poliza.condiciones}</p>
            </details>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cuotas</CardTitle>
        </CardHeader>
        <CardContent>
          <ListaCuotas poliza={poliza} />
        </CardContent>
      </Card>

      <DocumentosPolizaCard polizaId={poliza.id} modo="portal" />
    </div>
  );
}
