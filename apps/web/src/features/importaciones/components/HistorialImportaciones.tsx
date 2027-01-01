import type { ImportacionResumen } from '@oasis/shared';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';

import { AvisoError, AvisoVacio } from '@/components/DataState';
import { Paginacion } from '@/components/Paginacion';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatearFecha } from '@/lib/format';

import { useDescargarErroresImportacion, useImportaciones } from '../hooks';

const PAGE_SIZE = 8;

const ETIQUETAS_TIPO: Record<ImportacionResumen['tipo'], string> = {
  CLIENTES: 'Clientes',
  POLIZAS: 'Pólizas',
  PAGOS_ASEGURADORA: 'Pagos de aseguradora',
};

/** HU-80: lo importado queda en un historial con el reporte de errores descargable. */
export function HistorialImportaciones() {
  const [pagina, setPagina] = useState(1);
  const consulta = useImportaciones(pagina);
  const errores = useDescargarErroresImportacion();
  const importaciones = consulta.data?.data ?? [];
  const total = consulta.data?.meta.total ?? 0;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Historial de importaciones</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {consulta.isLoading ? (
          <p className="text-muted-foreground">Cargando el historial…</p>
        ) : consulta.isError ? (
          <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
        ) : importaciones.length === 0 ? (
          <AvisoVacio
            icono={FileSpreadsheet}
            descripcion="Cada archivo que confirme quedará aquí con su resultado y sus errores."
          >
            Sin importaciones todavía
          </AvisoVacio>
        ) : (
          <ul
            aria-label="Historial de importaciones"
            className="m-0 list-none divide-y divide-border p-0"
          >
            {importaciones.map((importacion) => (
              <li
                key={importacion.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="grid min-w-0 gap-0.5">
                  <p className="text-label font-semibold break-all">{importacion.nombreArchivo}</p>
                  <p className="text-caption text-muted-foreground">
                    {ETIQUETAS_TIPO[importacion.tipo]} ·{' '}
                    <span className="cifra">{formatearFecha(importacion.creadoEn)}</span> ·{' '}
                    {importacion.usuarioNombre}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    <span className="cifra">
                      {importacion.exitosas} de {importacion.totalFilas} filas importadas
                    </span>
                    {' · '}
                    <span
                      className={
                        importacion.fallidas > 0 ? 'font-semibold text-estado-error' : undefined
                      }
                    >
                      {importacion.fallidas === 0
                        ? 'Sin errores'
                        : `${importacion.fallidas} ${importacion.fallidas === 1 ? 'error' : 'errores'}`}
                    </span>
                  </p>
                </div>
                {importacion.fallidas > 0 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={errores.isPending}
                    onClick={() =>
                      errores.mutate({
                        id: importacion.id,
                        nombreArchivo: importacion.nombreArchivo,
                      })
                    }
                  >
                    <Download aria-hidden="true" />
                    Descargar errores (CSV)
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        <Paginacion
          pagina={pagina}
          pageSize={PAGE_SIZE}
          total={total}
          cargando={consulta.isFetching}
          alCambiar={setPagina}
        />
      </CardContent>
    </Card>
  );
}
