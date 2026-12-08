import {
  crearMiSolicitudClienteSchema,
  TIPOS_SOLICITUD_TITULAR,
  type TipoSolicitudTitular,
} from '@oasis/shared';
import { ClipboardList } from 'lucide-react';
import { useId, useState, type FocusEvent } from 'react';
import { AvisoError, AvisoVacio } from '@/components/DataState';
import { EstadoInsignia } from '@/components/EstadoInsignia';
import { Encabezado } from '@/components/layout/Encabezado';
import { Paginacion } from '@/components/Paginacion';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ETIQUETAS_TIPO } from '@/features/titulares/etiquetas';
import { VencimientoSolicitud } from '@/features/titulares/components/VencimientoSolicitud';
import { formatearSoloFecha } from '@/lib/format';
import { cn } from '@/lib/utils';

import { useCrearMiSolicitudPortal, useMisSolicitudesPortal } from '../hooks';

const PAGE_SIZE = 8;
const MAX_DETALLE = 500;

const DESCRIPCIONES: Record<TipoSolicitudTitular, string> = {
  ACCESO: 'Recibir una copia de los datos que Oasis Seguros guarda de usted.',
  RECTIFICACION: 'Corregir un dato suyo que está equivocado o desactualizado.',
  ELIMINACION: 'Pedir que se eliminen sus datos personales.',
};

/** WCAG 2.4.11: con la barra fija del portal, el control enfocado se sube si queda tapado. */
function subirSobreLaBarra(evento: FocusEvent<HTMLDivElement>) {
  if (window.matchMedia('(min-width: 760px)').matches) return;
  const campo = evento.target;
  const barra = document.querySelector('[data-barra="portal"]');
  if (!barra || !(campo instanceof HTMLElement)) return;
  if (campo.getBoundingClientRect().bottom > barra.getBoundingClientRect().top) {
    campo.scrollIntoView({ block: 'center' });
  }
}

/** HU-84: el cliente ejerce sus derechos LOPDP desde el portal; el brokér responde en 10 días. */
export function PortalSolicitudesPage() {
  const [tipo, setTipo] = useState<TipoSolicitudTitular | null>(null);
  const [detalle, setDetalle] = useState('');
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);
  const idDetalle = useId();

  const consulta = useMisSolicitudesPortal(pagina);
  const crear = useCrearMiSolicitudPortal();
  const solicitudes = consulta.data?.data ?? [];
  const total = consulta.data?.meta.total ?? 0;
  function enviar() {
    const resultado = crearMiSolicitudClienteSchema.safeParse({ tipo, detalle });
    if (!resultado.success) {
      setErrorLocal(resultado.error.issues[0]?.message ?? 'Revise los datos de la solicitud');
      return;
    }
    setErrorLocal(null);
    crear.mutate(resultado.data, {
      onSuccess: () => {
        setTipo(null);
        setDetalle('');
        setPagina(1);
      },
    });
  }

  return (
    <div className="grid gap-5" onFocus={subirSobreLaBarra}>
      <Encabezado
        titulo="Solicitudes de datos"
        icono={ClipboardList}
        descripcion="Pida acceder a sus datos, corregirlos o eliminarlos. Oasis Seguros responde en un plazo de hasta 10 días."
      />

      <Card>
        <CardHeader>
          <CardTitle>Nueva solicitud</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-label font-semibold">Tipo de solicitud</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {TIPOS_SOLICITUD_TITULAR.map((valor) => (
                <label
                  key={valor}
                  className={cn(
                    'relative flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg bg-background p-3 transition-colors duration-150 hover:bg-secondary',
                    tipo === valor && 'bg-secondary',
                  )}
                >
                  {/* El input cubre la tarjeta entera: el objetivo táctil es de 44 px y el foco
                      dibuja su contorno sobre toda la opción (WCAG 2.5.5). */}
                  <input
                    type="radio"
                    name="tipo-solicitud-portal"
                    value={valor}
                    checked={tipo === valor}
                    onChange={() => setTipo(valor)}
                    className="absolute inset-0 size-full cursor-pointer appearance-none rounded-lg bg-transparent"
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border transition-colors duration-150',
                      tipo === valor ? 'border-primary' : 'border-muted-foreground',
                    )}
                  >
                    {tipo === valor ? <span className="size-2 rounded-full bg-primary" /> : null}
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="text-label font-semibold">{ETIQUETAS_TIPO[valor]}</span>
                    <span className="text-caption text-muted-foreground">
                      {DESCRIPCIONES[valor]}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-1.5">
            <Label htmlFor={idDetalle}>Detalle (opcional)</Label>
            <Textarea
              id={idDetalle}
              value={detalle}
              maxLength={MAX_DETALLE}
              rows={3}
              aria-describedby={`${idDetalle}-ayuda`}
              onChange={(evento) => setDetalle(evento.target.value)}
              className="scroll-mb-[calc(4rem+env(safe-area-inset-bottom)+8px)]"
            />
            <p
              id={`${idDetalle}-ayuda`}
              className="flex justify-between gap-3 text-caption text-muted-foreground"
            >
              <span>Cuéntenos qué necesita. Hasta 500 caracteres.</span>
              <span className="cifra" aria-live="polite">
                {detalle.length}/{MAX_DETALLE}
              </span>
            </p>
          </div>

          {errorLocal ? (
            <p role="alert" className="text-caption font-medium text-destructive">
              {errorLocal}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <p className="text-caption text-muted-foreground">
              {tipo ? null : 'Elija el tipo de solicitud para continuar.'}
            </p>
            <Button
              type="button"
              onClick={enviar}
              disabled={!tipo || crear.isPending}
              aria-busy={crear.isPending}
            >
              {crear.isPending ? 'Enviando…' : 'Enviar solicitud'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mis solicitudes</CardTitle>
        </CardHeader>
        <CardContent>
          {consulta.isLoading ? (
            <p className="text-muted-foreground">Cargando sus solicitudes…</p>
          ) : consulta.isError ? (
            <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
          ) : solicitudes.length === 0 ? (
            <AvisoVacio descripcion="Cuando envíe una solicitud, aquí verá su avance y su plazo de respuesta.">
              Sin solicitudes todavía
            </AvisoVacio>
          ) : (
            <ul
              aria-label="Mis solicitudes de datos"
              className="m-0 list-none divide-y divide-border p-0"
            >
              {solicitudes.map((solicitud) => (
                <li
                  key={solicitud.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3"
                >
                  <div className="grid min-w-0 gap-1">
                    <p className="text-label font-semibold">{ETIQUETAS_TIPO[solicitud.tipo]}</p>
                    <p className="text-caption text-muted-foreground">
                      Recibida el{' '}
                      <span className="cifra">{formatearSoloFecha(solicitud.recibidaEn)}</span>
                    </p>
                    <VencimientoSolicitud solicitud={solicitud} />
                    {solicitud.detalleCliente ? (
                      <p className="text-caption break-words whitespace-pre-line text-muted-foreground">
                        Detalle: {solicitud.detalleCliente}
                      </p>
                    ) : null}
                    {solicitud.nota ? (
                      <p className="text-caption break-words whitespace-pre-line text-muted-foreground">
                        Respuesta: {solicitud.nota}
                      </p>
                    ) : null}
                  </div>
                  <EstadoInsignia dominio="solicitud" estado={solicitud.estado} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Paginacion
        pagina={pagina}
        pageSize={PAGE_SIZE}
        total={total}
        cargando={consulta.isFetching}
        alCambiar={setPagina}
      />
    </div>
  );
}
