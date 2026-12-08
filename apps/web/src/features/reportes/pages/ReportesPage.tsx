import { fechaEnGuayaquil, type ConciliacionAseguradoraQuery } from '@oasis/shared';
import { BarChart3, Download, FileSpreadsheet, FileText, Search } from 'lucide-react';
import { useState } from 'react';

import { Campo } from '@/components/Campo';
import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SelectorCliente } from '@/features/clientes/components/SelectorCliente';
import { useCatalogoAseguradoras } from '@/features/polizas/hooks';
import { useAuthStore } from '@/lib/auth-store';
import { formatearFecha, formatearMoneda } from '@/lib/format';

import {
  useCarteraVencida,
  useConciliacionAseguradora,
  useDescargarCarteraVencida,
  useDescargarConciliacion,
} from '../hooks';

const TODAS = 'TODAS';

function inicioDeMesGuayaquil(): string {
  const hoy = fechaEnGuayaquil(new Date());
  return `${hoy.slice(0, 7)}-01`;
}

function SeccionConciliacion() {
  const aseguradorasQuery = useCatalogoAseguradoras();
  const aseguradoras = aseguradorasQuery.data?.data ?? [];

  const [aseguradoraId, setAseguradoraId] = useState('');
  const [desde, setDesde] = useState(inicioDeMesGuayaquil);
  const [hasta, setHasta] = useState(() => fechaEnGuayaquil(new Date()));
  const [consultaActiva, setConsultaActiva] = useState<ConciliacionAseguradoraQuery | null>(null);

  const aseguradoraEfectiva = aseguradoraId || aseguradoras[0]?.id || '';
  const rangoInvalido = !!desde && !!hasta && desde > hasta;
  const parametrosValidos = Boolean(aseguradoraEfectiva && desde && hasta && !rangoInvalido);

  const conciliacion = useConciliacionAseguradora(consultaActiva);
  const descargar = useDescargarConciliacion();

  function consultar() {
    if (!parametrosValidos) return;
    setConsultaActiva({ aseguradoraId: aseguradoraEfectiva, desde, hasta });
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Conciliación por aseguradora</CardTitle>
        <CardDescription>
          Pagos validados en un rango de fechas para cuadrar cobros con la aseguradora.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="grid gap-2">
            <Label htmlFor="reporte-conciliacion-aseguradora">Aseguradora</Label>
            <Select value={aseguradoraEfectiva} onValueChange={setAseguradoraId}>
              <SelectTrigger id="reporte-conciliacion-aseguradora">
                <SelectValue placeholder="Seleccione una aseguradora" />
              </SelectTrigger>
              <SelectContent>
                {aseguradoras.map((aseguradora) => (
                  <SelectItem key={aseguradora.id} value={aseguradora.id}>
                    {aseguradora.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Campo id="reporte-conciliacion-desde" label="Desde">
            {(atributos) => (
              <Input
                {...atributos}
                type="date"
                value={desde}
                onChange={(evento) => setDesde(evento.target.value)}
              />
            )}
          </Campo>

          <Campo
            id="reporte-conciliacion-hasta"
            label="Hasta"
            error={rangoInvalido ? 'La fecha «hasta» no puede ser anterior a «desde»' : undefined}
          >
            {(atributos) => (
              <Input
                {...atributos}
                type="date"
                value={hasta}
                min={desde}
                onChange={(evento) => setHasta(evento.target.value)}
              />
            )}
          </Campo>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="button" disabled={!parametrosValidos} onClick={consultar}>
            <Search aria-hidden="true" />
            Consultar conciliación
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-label="Descargar CSV de conciliación"
            disabled={!parametrosValidos || descargar.isPending}
            onClick={() =>
              descargar.mutate({ aseguradoraId: aseguradoraEfectiva, desde, hasta, formato: 'csv' })
            }
          >
            <FileSpreadsheet aria-hidden="true" />
            Exportar CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-label="Descargar PDF de conciliación"
            disabled={!parametrosValidos || descargar.isPending}
            onClick={() =>
              descargar.mutate({ aseguradoraId: aseguradoraEfectiva, desde, hasta, formato: 'pdf' })
            }
          >
            <FileText aria-hidden="true" />
            Exportar PDF
          </Button>
        </div>

        {conciliacion.isLoading ? (
          <EsqueletoTabla filas={3} />
        ) : conciliacion.isError ? (
          <AvisoError error={conciliacion.error} alReintentar={() => void conciliacion.refetch()} />
        ) : conciliacion.data ? (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3 rounded-lg bg-secondary px-4 py-3">
              <span className="text-label font-semibold">
                {conciliacion.data.aseguradora.nombre} · {conciliacion.data.totalPagos}{' '}
                {conciliacion.data.totalPagos === 1 ? 'pago validado' : 'pagos validados'}
              </span>
              <span className="cifra text-title font-bold">
                {formatearMoneda(conciliacion.data.montoTotal)}
              </span>
            </div>

            {conciliacion.data.items.length === 0 ? (
              <AvisoVacio descripcion="No hay pagos validados para esta aseguradora en el rango seleccionado.">
                Sin movimientos en el periodo
              </AvisoVacio>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Póliza</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Referencia</TableHead>
                      <TableHead>Recibo</TableHead>
                      <TableHead className="text-right">Monto</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {conciliacion.data.items.map((item) => (
                      <TableRow key={item.pagoId}>
                        <TableCell className="cifra whitespace-nowrap">
                          {formatearFecha(item.fechaPago)}
                        </TableCell>
                        <TableCell className="cifra font-semibold">{item.numeroPoliza}</TableCell>
                        <TableCell>{item.clienteNombre}</TableCell>
                        <TableCell className="font-mono text-caption">
                          {item.referencia ?? '—'}
                        </TableCell>
                        <TableCell className="cifra font-mono text-caption">
                          {item.codigoRecibo ?? '—'}
                        </TableCell>
                        <TableCell className="cifra text-right font-semibold whitespace-nowrap">
                          {formatearMoneda(item.monto)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function SeccionCarteraVencida() {
  const aseguradorasQuery = useCatalogoAseguradoras();
  const aseguradoras = aseguradorasQuery.data?.data ?? [];

  const [aseguradoraId, setAseguradoraId] = useState(TODAS);
  const [clienteId, setClienteId] = useState<string | undefined>(undefined);

  const filtros = {
    aseguradoraId: aseguradoraId === TODAS ? undefined : aseguradoraId,
    clienteId,
  };
  const consulta = useCarteraVencida(filtros, true);
  const descargar = useDescargarCarteraVencida();

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Cartera vencida</CardTitle>
        <CardDescription>
          Morosidad consolidada agrupada por cliente y por aseguradora (solo administradores).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="reporte-vencida-aseguradora">Aseguradora</Label>
            <Select value={aseguradoraId} onValueChange={setAseguradoraId}>
              <SelectTrigger id="reporte-vencida-aseguradora">
                <SelectValue placeholder="Todas las aseguradoras" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS}>Todas las aseguradoras</SelectItem>
                {aseguradoras.map((aseguradora) => (
                  <SelectItem key={aseguradora.id} value={aseguradora.id}>
                    {aseguradora.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="reporte-vencida-cliente">Cliente</Label>
            <SelectorCliente
              id="reporte-vencida-cliente"
              valorInicial={clienteId}
              onChange={setClienteId}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            aria-label="Descargar CSV de cartera vencida"
            disabled={descargar.isPending}
            onClick={() => descargar.mutate({ ...filtros, formato: 'csv' })}
          >
            <Download aria-hidden="true" />
            Exportar CSV
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-label="Descargar PDF de cartera vencida"
            disabled={descargar.isPending}
            onClick={() => descargar.mutate({ ...filtros, formato: 'pdf' })}
          >
            <FileText aria-hidden="true" />
            Exportar PDF
          </Button>
        </div>

        {consulta.isLoading ? (
          <EsqueletoTabla filas={3} />
        ) : consulta.isError ? (
          <AvisoError error={consulta.error} alReintentar={() => void consulta.refetch()} />
        ) : consulta.data ? (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3 rounded-lg bg-secondary px-4 py-3">
              <span className="text-label font-semibold">
                {consulta.data.totalCuotas}{' '}
                {consulta.data.totalCuotas === 1 ? 'cuota vencida' : 'cuotas vencidas'}
              </span>
              <span className="cifra text-title font-bold text-estado-error">
                {formatearMoneda(consulta.data.montoTotalVencido)}
              </span>
            </div>

            {consulta.data.porCliente.length === 0 ? (
              <AvisoVacio descripcion="No existen cuotas vencidas con los filtros aplicados.">
                Sin cartera vencida
              </AvisoVacio>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="grid content-start gap-2">
                  <h3 className="text-label font-semibold">Por cliente</h3>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Cliente</TableHead>
                          <TableHead className="text-right">Cuotas</TableHead>
                          <TableHead className="text-right">Máx. atraso</TableHead>
                          <TableHead className="text-right">Vencido</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {consulta.data.porCliente.map((grupo) => (
                          <TableRow key={grupo.clienteId}>
                            <TableCell className="font-semibold">{grupo.clienteNombre}</TableCell>
                            <TableCell className="cifra text-right">{grupo.totalCuotas}</TableCell>
                            <TableCell className="cifra text-right">
                              {grupo.maxDiasAtraso} d
                            </TableCell>
                            <TableCell className="cifra text-right font-semibold whitespace-nowrap">
                              {formatearMoneda(grupo.montoVencido)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                <div className="grid content-start gap-2">
                  <h3 className="text-label font-semibold">Por aseguradora</h3>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Aseguradora</TableHead>
                          <TableHead className="text-right">Cuotas</TableHead>
                          <TableHead className="text-right">Vencido</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {consulta.data.porAseguradora.map((grupo) => (
                          <TableRow key={grupo.aseguradoraId}>
                            <TableCell className="font-semibold">
                              {grupo.aseguradoraNombre}
                            </TableCell>
                            <TableCell className="cifra text-right">{grupo.totalCuotas}</TableCell>
                            <TableCell className="cifra text-right font-semibold whitespace-nowrap">
                              {formatearMoneda(grupo.montoVencido)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** HU-43 y HU-44: reportes operativos de conciliación y morosidad. */
export function ReportesPage() {
  const esAdmin = useAuthStore((estado) => estado.usuario?.rol === 'ADMIN');

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Reportes"
        icono={BarChart3}
        descripcion="Conciliación de cobros por aseguradora y seguimiento consolidado de morosidad."
      />

      <SeccionConciliacion />
      {esAdmin ? <SeccionCarteraVencida /> : null}
    </div>
  );
}
