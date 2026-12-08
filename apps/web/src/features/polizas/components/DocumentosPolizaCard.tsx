import {
  MAX_TAMANO_ARCHIVO_BYTES,
  TIPOS_MIME_DOCUMENTO_POLIZA,
  type DocumentoPoliza,
} from '@oasis/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { portalApi } from '@/features/portal/api';
import { ApiError } from '@/lib/api-client';
import { descargarBlob } from '@/lib/descarga';
import { formatearSoloFecha } from '@/lib/format';

import { polizasApi } from '../api';
import {
  useDesactivarDocumentoPoliza,
  useDocumentosPoliza,
  useSubirDocumentoPoliza,
} from '../hooks';

interface Props {
  polizaId: string;
  modo: 'personal' | 'portal';
}

const MIME_PERMITIDOS = new Set<string>(TIPOS_MIME_DOCUMENTO_POLIZA);
const ACEPTADOS = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

function formatearTamano(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** HU-70: documentos adjuntos de la póliza (personal: sube/descarga/desactiva; portal: solo lectura). */
export function DocumentosPolizaCard({ polizaId, modo }: Props) {
  const esPersonal = modo === 'personal';
  const inputRef = useRef<HTMLInputElement>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [porDesactivar, setPorDesactivar] = useState<DocumentoPoliza | null>(null);

  const consultaPersonal = useDocumentosPoliza(polizaId, esPersonal);
  const consultaPortal = useQuery({
    queryKey: ['portal', 'poliza', polizaId, 'documentos'],
    queryFn: () => portalApi.documentosPoliza(polizaId),
    enabled: !esPersonal,
  });
  const consulta = esPersonal ? consultaPersonal : consultaPortal;

  const subir = useSubirDocumentoPoliza(polizaId);
  const desactivar = useDesactivarDocumentoPoliza(polizaId);
  const descargar = useMutation({
    mutationFn: (doc: DocumentoPoliza) =>
      esPersonal
        ? polizasApi.descargarDocumento(polizaId, doc.id)
        : portalApi.descargarDocumentoPoliza(polizaId, doc.id),
    onSuccess: ({ contenido, nombre }, doc) => {
      descargarBlob(contenido, nombre ?? doc.nombreOriginal);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : 'No fue posible descargar el documento',
      );
    },
  });

  function manejarSeleccion(archivo: File | undefined) {
    setErrorArchivo(null);
    if (!archivo) return;
    if (!MIME_PERMITIDOS.has(archivo.type)) {
      setErrorArchivo('Solo se permiten archivos PDF, JPG o PNG.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (archivo.size === 0) {
      setErrorArchivo('El archivo está vacío.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (archivo.size > MAX_TAMANO_ARCHIVO_BYTES) {
      setErrorArchivo('El archivo supera el límite de 5 MB.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    subir.mutate(archivo, {
      onSuccess: () => {
        if (inputRef.current) inputRef.current.value = '';
      },
      onError: (error) => {
        setErrorArchivo(
          error instanceof ApiError ? error.message : 'No fue posible subir el documento',
        );
        if (inputRef.current) inputRef.current.value = '';
      },
    });
  }

  const documentos = consulta.data ?? [];

  return (
    <Card className="min-w-0">
      <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-2">
        <CardTitle>Documentos de la póliza</CardTitle>
        {consulta.data ? (
          <span className="text-caption text-muted-foreground">
            {documentos.length} {documentos.length === 1 ? 'documento' : 'documentos'}
          </span>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        {esPersonal ? (
          <div className="grid gap-2">
            <div className="grid gap-1.5 rounded-lg bg-secondary p-3.5 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-foreground">
              <label
                htmlFor={`doc-poliza-${polizaId}`}
                className="flex min-h-control cursor-pointer items-center gap-3"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-card text-foreground shadow-sm">
                  <Upload aria-hidden="true" className="size-4" />
                </span>
                <span className="text-label font-semibold">
                  {subir.isPending
                    ? 'Subiendo documento…'
                    : 'Adjuntar documento (PDF, JPG o PNG hasta 5 MB)'}
                </span>
              </label>
              <p id={`doc-poliza-ayuda-${polizaId}`} className="text-caption text-muted-foreground">
                Póliza emitida, endosos o anexos de cobertura.
              </p>
              <input
                ref={inputRef}
                id={`doc-poliza-${polizaId}`}
                type="file"
                accept={ACEPTADOS}
                aria-describedby={`doc-poliza-ayuda-${polizaId}`}
                disabled={subir.isPending}
                className="sr-only"
                onChange={(evento) => manejarSeleccion(evento.target.files?.[0])}
              />
            </div>
            {errorArchivo ? (
              <p
                role="alert"
                className="rounded-md bg-estado-error-fondo px-3 py-2 text-label font-medium text-estado-error"
              >
                {errorArchivo}
              </p>
            ) : null}
          </div>
        ) : null}

        {consulta.isLoading ? (
          <EsqueletoTabla filas={2} />
        ) : consulta.isError ? (
          <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
        ) : documentos.length === 0 ? (
          <AvisoVacio
            icono={FileText}
            descripcion={
              esPersonal
                ? 'Adjunte la póliza o sus endosos en PDF, JPG o PNG (máximo 5 MB).'
                : 'Cuando Oasis Seguros adjunte documentos de su póliza aparecerán aquí.'
            }
          >
            Sin documentos adjuntos todavía
          </AvisoVacio>
        ) : (
          <ul
            aria-label="Documentos de la póliza"
            className="m-0 list-none divide-y divide-border p-0"
          >
            {documentos.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-foreground">
                    <FileText aria-hidden="true" className="size-4" />
                  </span>
                  <div className="grid min-w-0 gap-0.5">
                    <span className="truncate text-label font-semibold">{doc.nombreOriginal}</span>
                    <span className="cifra text-caption text-muted-foreground">
                      {formatearTamano(doc.tamanoBytes)} · {formatearSoloFecha(doc.creadoEn)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    aria-label={`Descargar ${doc.nombreOriginal}`}
                    disabled={descargar.isPending}
                    onClick={() => descargar.mutate(doc)}
                  >
                    <Download aria-hidden="true" className="size-4" />
                    Descargar
                  </Button>
                  {esPersonal ? (
                    <Button
                      type="button"
                      variant="danger-outline"
                      aria-label={`Desactivar ${doc.nombreOriginal}`}
                      disabled={desactivar.isPending}
                      onClick={() => setPorDesactivar(doc)}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      Desactivar
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      {esPersonal ? (
        <AlertDialog
          open={porDesactivar !== null}
          onOpenChange={(abierto) => !abierto && setPorDesactivar(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Desactivar documento «{porDesactivar?.nombreOriginal}»
              </AlertDialogTitle>
              <AlertDialogDescription>
                El documento dejará de mostrarse en la póliza y en el portal del cliente. El
                registro se conserva en auditoría.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={desactivar.isPending}
                onClick={() => {
                  if (!porDesactivar) return;
                  desactivar.mutate(porDesactivar.id, {
                    onSuccess: () => setPorDesactivar(null),
                    onError: (error) =>
                      toast.error(
                        error instanceof ApiError
                          ? error.message
                          : 'No fue posible desactivar el documento',
                      ),
                  });
                }}
              >
                Desactivar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </Card>
  );
}
