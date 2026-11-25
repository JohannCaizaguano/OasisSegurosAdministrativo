import type { ReactNode } from 'react';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface TablaDatosProps {
  titulo: string;
  cargando: boolean;
  error: unknown;
  alReintentar: () => void;
  vacio: string;
  vacioDescripcion?: string;
  hayDatos: boolean;
  children: ReactNode;
}

/** Card con los estados carga → error → vacío → tabla; las filas llegan como children. */
export function TablaDatos({
  titulo,
  cargando,
  error,
  alReintentar,
  vacio,
  vacioDescripcion,
  hayDatos,
  children,
}: TablaDatosProps) {
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-3">
        <CardTitle>{titulo}</CardTitle>
      </CardHeader>
      <CardContent>
        {cargando ? (
          <EsqueletoTabla />
        ) : error ? (
          <AvisoError error={error} alReintentar={alReintentar} />
        ) : hayDatos ? (
          children
        ) : (
          <AvisoVacio descripcion={vacioDescripcion}>{vacio}</AvisoVacio>
        )}
      </CardContent>
    </Card>
  );
}
