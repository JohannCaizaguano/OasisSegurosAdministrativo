import type { ErrorImportacion, FilaImportacion, FilaPagoAseguradora } from '@oasis/shared';
import { Check, CircleCheck, CircleX, FileSpreadsheet, FileText, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';

import { Campo } from '@/components/Campo';
import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { BotonVolver } from '@/components/layout/BotonVolver';
import { Encabezado } from '@/components/layout/Encabezado';
import { Migas } from '@/components/layout/Migas';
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
import { Card, CardContent, CardHeader } from '@/components/ui/card';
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
import type { FormatoPlantilla } from '@/features/importaciones/api';
import {
  useConfirmarImportacion,
  useDescargarPlantilla,
  useValidarPagosDeCarga,
  useVistaPreviaImportacion,
} from '@/features/importaciones/hooks';
import { useCatalogoAseguradoras } from '@/features/polizas/hooks';
import { formatearFecha, formatearMoneda } from '@/lib/format';
import { cn } from '@/lib/utils';

const PAGOS = { a: '/pagos', texto: 'Pagos' };
const MAX_BYTES = 5 * 1024 * 1024;
const EXTENSIONES = ['.xlsx', '.csv'];

const PASOS = ['Archivo', 'Vista previa', 'Confirmación', 'Resultado'] as const;

const TITULOS = [
  'Elija aseguradora y archivo',
  'Vista previa de pagos',
  'Carga confirmada',
  'Resultado de la validación',
] as const;

const DESCRIPCIONES = [
  'Seleccione la aseguradora que notifica los cobros, descargue la plantilla si la necesita y suba el archivo Excel o CSV.',
  'Revise las filas válidas, resuelva coincidencias múltiples y corrija errores antes de registrar los pagos.',
  'Los pagos válidos quedaron registrados como Débito bancario (por validar). Puede validarlos ahora en bloque.',
  'Detalle de los recibos emitidos y los pagos que no se pudieron validar.',
] as const;

function errorLocal(archivo: File): string | null {
  const nombre = archivo.name.toLowerCase();
  if (!EXTENSIONES.some((extension) => nombre.endsWith(extension))) {
    return 'El archivo debe ser .xlsx o .csv.';
  }
  if (archivo.size > MAX_BYTES) {
    return 'El archivo supera los 5 MB. Divídalo en partes más pequeñas.';
  }
  return null;
}

function esFilaPagoAseguradora(fila: FilaImportacion): fila is FilaPagoAseguradora {
  return 'fechaCobro' in fila && 'monto' in fila && 'referencia' in fila;
}

/**
 * Reconstruye el número de fila del archivo (base 2 por encabezado) correspondiente a cada fila
 * válida devuelta por la vista previa, saltando las filas reportadas con error.
 */
function calcularNumerosFilaValidas(
  total: number,
  cantidadValidas: number,
  errores: readonly ErrorImportacion[],
): number[] {
  const filasConError = new Set(errores.map((error) => error.fila));
  const limite = Math.max(total + 1, cantidadValidas + filasConError.size + 1);
  const numeros: number[] = [];
  for (let fila = 2; numeros.length < cantidadValidas && fila <= limite; fila++) {
    if (!filasConError.has(fila)) {
      numeros.push(fila);
    }
  }
  return numeros;
}

function TablaErrores({ errores }: { errores: ErrorImportacion[] }) {
  if (errores.length === 0) {
    return null;
  }
  return (
    <section className="grid gap-2">
      <h3 className="text-label font-semibold">Errores por fila</h3>
      <Table region="Errores por fila" aria-label="Errores por fila">
        <TableHeader>
          <TableRow>
            <TableHead className="w-14">Fila</TableHead>
            <TableHead className="w-28">Columna</TableHead>
            <TableHead>Mensaje</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {errores.map((error, indice) => (
            <TableRow key={`${error.fila}-${error.columna}-${indice}`}>
              <TableCell className="cifra font-semibold">{error.fila}</TableCell>
              <TableCell className="break-words">{error.columna || '—'}</TableCell>
              <TableCell className="whitespace-normal">{error.mensaje}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

/**
 * HU-50: asistente para cargar notificaciones de pagos de una aseguradora, resolver pólizas
 * ambiguas (RN-23), registrar pagos en bloque y validarlos con una sola confirmación.
 */
export function CargaAseguradoraPage() {
  const [paso, setPaso] = useState(1);
  const [aseguradoraId, setAseguradoraId] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [resoluciones, setResoluciones] = useState<Record<string, string>>({});
  const [confirmandoValidacion, setConfirmandoValidacion] = useState(false);

  const tituloRef = useRef<HTMLHeadingElement>(null);
  const primerRender = useRef(true);

  const aseguradorasConsulta = useCatalogoAseguradoras();
  const previa = useVistaPreviaImportacion();
  const confirmar = useConfirmarImportacion();
  const validarCarga = useValidarPagosDeCarga();
  const plantilla = useDescargarPlantilla();

  const aseguradorasActivas = useMemo(
    () => (aseguradorasConsulta.data?.data ?? []).filter((a) => a.activo !== false),
    [aseguradorasConsulta.data],
  );

  const filasValidas = useMemo(
    () => (previa.data?.validas ?? []).filter(esFilaPagoAseguradora),
    [previa.data],
  );

  const numerosFilaValidas = useMemo(
    () =>
      previa.data
        ? calcularNumerosFilaValidas(previa.data.total, filasValidas.length, previa.data.errores)
        : [],
    [previa.data, filasValidas.length],
  );

  const ambiguasSinResolver = useMemo(
    () =>
      filasValidas.filter((fila, indice) => {
        if (!fila.candidatas || fila.candidatas.length <= 1) {
          return false;
        }
        const clave = String(numerosFilaValidas[indice] ?? indice + 2);
        return !resoluciones[clave];
      }).length,
    [filasValidas, numerosFilaValidas, resoluciones],
  );

  const resumen = confirmar.data ?? null;
  const resultado = validarCarga.data ?? null;

  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false;
      return;
    }
    tituloRef.current?.focus();
  }, [paso]);

  function elegirArchivo(evento: ChangeEvent<HTMLInputElement>) {
    const elegido = evento.target.files?.[0] ?? null;
    setArchivo(elegido);
    setErrorArchivo(elegido ? errorLocal(elegido) : null);
    setResoluciones({});
    previa.reset();
  }

  function descargarPlantilla(formato: FormatoPlantilla) {
    plantilla.mutate({ tipo: 'PAGOS_ASEGURADORA', formato });
  }

  function revisarArchivo() {
    if (!aseguradoraId || !archivo || errorArchivo) {
      return;
    }
    confirmar.reset();
    validarCarga.reset();
    setResoluciones({});
    setPaso(2);
    previa.mutate({ tipo: 'PAGOS_ASEGURADORA', archivo, aseguradoraId });
  }

  function confirmarCarga() {
    if (!previa.data || filasValidas.length === 0 || ambiguasSinResolver > 0) {
      return;
    }
    confirmar.mutate(
      { id: previa.data.id, resoluciones },
      {
        onSuccess: () => {
          setPaso(3);
        },
      },
    );
  }

  function ejecutarValidacion() {
    if (!resumen) {
      return;
    }
    setConfirmandoValidacion(false);
    validarCarga.mutate(resumen.id, {
      onSuccess: () => {
        setPaso(4);
      },
    });
  }

  function reiniciar() {
    setPaso(1);
    setAseguradoraId('');
    setArchivo(null);
    setErrorArchivo(null);
    setResoluciones({});
    setConfirmandoValidacion(false);
    previa.reset();
    confirmar.reset();
    validarCarga.reset();
  }

  const motivoPaso1 = !aseguradoraId
    ? 'Seleccione una aseguradora para continuar.'
    : !archivo
      ? 'Elija un archivo .xlsx o .csv para continuar.'
      : null;

  const motivoPaso2 =
    previa.data && previa.data.total > 0 && filasValidas.length === 0
      ? 'No hay filas válidas: corrija el archivo y vuelva a subirlo.'
      : ambiguasSinResolver > 0
        ? `Seleccione la póliza correspondiente en ${ambiguasSinResolver === 1 ? 'la fila con varias coincidencias' : `las ${ambiguasSinResolver} filas con varias coincidencias`} antes de confirmar.`
        : null;

  return (
    <div className="grid gap-5">
      <div className="lg:hidden">
        <Migas anterior={PAGOS} actual="Cargar notificación" />
      </div>

      <Encabezado
        titulo="Cargar notificación de pagos"
        icono={FileSpreadsheet}
        descripcion="Suba el archivo de cobros notificados por la aseguradora. Cada pago válido queda registrado con Débito bancario y puede validarse en bloque."
      >
        <div>
          <BotonVolver a="/pagos" />
        </div>
      </Encabezado>

      <ol
        aria-label="Pasos de la carga de pagos"
        className="grid grid-cols-4 gap-1.5 rounded-lg bg-card p-2 shadow-sm max-riel:grid-cols-2"
      >
        {PASOS.map((titulo, indice) => {
          const numero = indice + 1;
          const actual = numero === paso;
          const hecho = numero < paso;
          return (
            <li
              key={titulo}
              aria-current={actual ? 'step' : undefined}
              className={cn(
                'flex min-w-0 items-center gap-2 rounded-md px-2.5 py-2',
                actual && 'bg-secondary',
              )}
            >
              <span
                className={cn(
                  'grid size-6 shrink-0 place-items-center rounded-full text-mini font-semibold',
                  actual
                    ? 'bg-primary text-primary-foreground'
                    : hecho
                      ? 'bg-foreground text-background'
                      : 'bg-secondary text-muted-foreground',
                )}
              >
                {hecho ? <Check aria-hidden="true" className="size-3.5" /> : numero}
              </span>
              <span className="min-w-0 text-label font-semibold">{titulo}</span>
              <span className="sr-only">
                {actual ? ' (paso actual)' : hecho ? ' (completado)' : ''}
              </span>
            </li>
          );
        })}
      </ol>

      <Card className="min-w-0">
        <CardHeader className="gap-1.5">
          <h2 ref={tituloRef} tabIndex={-1} className="text-title font-bold outline-none">
            {TITULOS[paso - 1]}
          </h2>
          <p className="text-caption text-muted-foreground">{DESCRIPCIONES[paso - 1]}</p>
        </CardHeader>

        <CardContent className="grid gap-5">
          {paso === 1 ? (
            <div className="grid gap-5">
              <Campo
                id="carga-aseguradora"
                label="Aseguradora"
                ayuda="Solo aparecen aseguradoras activas. Todas las filas del archivo se cotejan contra sus pólizas vigentes."
              >
                {(atributos) => (
                  <Select value={aseguradoraId} onValueChange={setAseguradoraId}>
                    <SelectTrigger {...atributos} data-testid="select-aseguradora-carga">
                      <SelectValue placeholder="Seleccione una aseguradora" />
                    </SelectTrigger>
                    <SelectContent>
                      {aseguradorasActivas.map((aseguradora) => (
                        <SelectItem key={aseguradora.id} value={aseguradora.id}>
                          {aseguradora.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Campo>

              <div className="grid gap-2">
                <p className="text-label font-semibold">Plantilla de notificación</p>
                <p className="text-caption text-muted-foreground">
                  Columnas esperadas: identificación del cliente, ramo, fecha de cobro, monto y
                  referencia.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => descargarPlantilla('xlsx')}
                    disabled={plantilla.isPending}
                  >
                    <FileSpreadsheet aria-hidden="true" />
                    Descargar Excel (.xlsx)
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => descargarPlantilla('csv')}
                    disabled={plantilla.isPending}
                  >
                    <FileText aria-hidden="true" />
                    Descargar CSV (.csv)
                  </Button>
                </div>
              </div>

              <div className="grid gap-2">
                <label className="relative grid cursor-pointer justify-items-center gap-2 rounded-lg bg-secondary px-4 py-6 text-center transition-colors duration-150 hover:brightness-97 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring">
                  <span className="grid size-11 place-items-center rounded-md bg-card text-foreground shadow-sm">
                    <Upload aria-hidden="true" className="size-5" />
                  </span>
                  <span className="max-w-full text-label font-semibold break-all">
                    {archivo ? archivo.name : 'Ningún archivo elegido'}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    Excel (.xlsx) o CSV (.csv) · máximo 5 MB
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.csv"
                    aria-label="Archivo de notificación de pagos"
                    onChange={elegirArchivo}
                    className="sr-only"
                  />
                </label>
                {errorArchivo ? (
                  <p role="alert" className="text-label font-semibold text-estado-error">
                    {errorArchivo}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-2">
                {motivoPaso1 ? (
                  <p className="text-caption text-muted-foreground">{motivoPaso1}</p>
                ) : null}
                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <Button
                    type="button"
                    onClick={revisarArchivo}
                    disabled={!aseguradoraId || !archivo || errorArchivo !== null}
                  >
                    Revisar archivo
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {paso === 2 ? (
            <div className="grid gap-5">
              {previa.isPending ? (
                <EsqueletoTabla filas={4} />
              ) : previa.error ? (
                <AvisoError error={previa.error} alReintentar={revisarArchivo} />
              ) : previa.data && previa.data.total === 0 ? (
                <AvisoVacio
                  icono={FileSpreadsheet}
                  descripcion="Revise que el archivo tenga al menos una fila debajo de los encabezados."
                  accion={
                    <Button type="button" variant="quiet" onClick={() => setPaso(1)}>
                      Elegir otro archivo
                    </Button>
                  }
                >
                  El archivo no tiene filas de datos
                </AvisoVacio>
              ) : previa.data ? (
                <div className="grid gap-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="cifra text-title font-bold">
                      {`${filasValidas.length} ${filasValidas.length === 1 ? 'fila válida' : 'filas válidas'} de ${previa.data.total}`}
                    </p>
                    {previa.data.errores.length > 0 ? (
                      <p className="text-label font-semibold text-estado-error">
                        {previa.data.errores.length === 1
                          ? '1 error'
                          : `${previa.data.errores.length} errores`}
                      </p>
                    ) : null}
                  </div>

                  {filasValidas.length > 0 ? (
                    <section className="grid gap-2">
                      <h3 className="text-label font-semibold">Filas válidas</h3>
                      <Table region="Filas válidas" aria-label="Filas válidas">
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-14">Fila</TableHead>
                            <TableHead>Identificación</TableHead>
                            <TableHead>Ramo</TableHead>
                            <TableHead>Fecha cobro</TableHead>
                            <TableHead className="text-right">Monto</TableHead>
                            <TableHead>Referencia</TableHead>
                            <TableHead>Póliza</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filasValidas.map((fila, indice) => {
                            const numeroFila = numerosFilaValidas[indice] ?? indice + 2;
                            const claveFila = String(numeroFila);
                            const tieneCandidatas =
                              Array.isArray(fila.candidatas) && fila.candidatas.length > 1;
                            return (
                              <TableRow key={`${numeroFila}-${fila.referencia}`}>
                                <TableCell className="cifra font-semibold">{numeroFila}</TableCell>
                                <TableCell className="cifra">
                                  {fila.identificacionCliente}
                                </TableCell>
                                <TableCell>{fila.ramo}</TableCell>
                                <TableCell className="cifra">
                                  {formatearFecha(fila.fechaCobro)}
                                </TableCell>
                                <TableCell className="cifra text-right font-semibold">
                                  {formatearMoneda(fila.monto)}
                                </TableCell>
                                <TableCell className="font-mono text-caption tabular-nums">
                                  {fila.referencia}
                                </TableCell>
                                <TableCell>
                                  {tieneCandidatas ? (
                                    <Select
                                      value={resoluciones[claveFila] ?? ''}
                                      onValueChange={(valor) =>
                                        setResoluciones((actual) => ({
                                          ...actual,
                                          [claveFila]: valor,
                                        }))
                                      }
                                    >
                                      <SelectTrigger
                                        aria-label={`Póliza para la fila ${numeroFila}`}
                                        data-testid={`select-poliza-fila-${numeroFila}`}
                                        className="min-w-52"
                                      >
                                        <SelectValue placeholder="Elegir póliza…" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {fila.candidatas!.map((candidata) => (
                                          <SelectItem key={candidata.id} value={candidata.id}>
                                            {`${candidata.numero} (${formatearFecha(candidata.fechaInicio)} – ${formatearFecha(candidata.fechaFin)})`}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  ) : (
                                    <span className="text-caption text-muted-foreground">
                                      Coincidencia única
                                    </span>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </section>
                  ) : null}

                  <TablaErrores errores={previa.data.errores} />
                </div>
              ) : null}

              {confirmar.error ? (
                <div
                  role="alert"
                  className="grid gap-2 rounded-lg bg-estado-error-fondo p-4 text-estado-error"
                >
                  <p className="font-semibold">No se pudo confirmar la carga</p>
                  <p>{confirmar.error.message}</p>
                  <div>
                    <Button type="button" variant="secondary" size="sm" onClick={() => setPaso(1)}>
                      Volver a subir el archivo
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className="grid gap-2">
                {motivoPaso2 ? (
                  <p className="text-caption text-muted-foreground">{motivoPaso2}</p>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={() => setPaso(1)}
                    disabled={confirmar.isPending}
                  >
                    Atrás
                  </Button>
                  {previa.data && previa.data.total > 0 ? (
                    <Button
                      type="button"
                      onClick={confirmarCarga}
                      disabled={
                        filasValidas.length === 0 || ambiguasSinResolver > 0 || confirmar.isPending
                      }
                    >
                      {confirmar.isPending
                        ? 'Confirmando…'
                        : `Confirmar ${filasValidas.length} ${filasValidas.length === 1 ? 'pago' : 'pagos'}`}
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {paso === 3 && resumen ? (
            <div className="grid gap-5">
              <dl className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1 rounded-lg bg-secondary p-4">
                  <dt className="text-caption text-muted-foreground">Pagos registrados</dt>
                  <dd className="cifra text-cifra font-bold" data-testid="carga-resumen-importadas">
                    {resumen.importadas}
                  </dd>
                </div>
                <div className="grid gap-1 rounded-lg bg-secondary p-4">
                  <dt className="text-caption text-muted-foreground">Con error</dt>
                  <dd className="cifra text-cifra font-bold" data-testid="carga-resumen-con-error">
                    {resumen.conError}
                  </dd>
                </div>
                <div className="grid gap-1 rounded-lg bg-secondary p-4">
                  <dt className="text-caption text-muted-foreground">Archivo</dt>
                  <dd className="text-label font-semibold break-all">{resumen.archivoNombre}</dd>
                  <dd className="cifra text-caption text-muted-foreground">
                    {formatearFecha(resumen.creadoEn)}
                  </dd>
                </div>
              </dl>

              <TablaErrores errores={resumen.resumen.errores} />

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="quiet" onClick={reiniciar}>
                    Cargar otro archivo
                  </Button>
                  <Button asChild variant="secondary">
                    <Link viewTransition to="/pagos">
                      Ver pagos
                    </Link>
                  </Button>
                </div>

                {resumen.importadas > 0 ? (
                  <Button
                    type="button"
                    disabled={validarCarga.isPending}
                    onClick={() => setConfirmandoValidacion(true)}
                    data-testid="boton-validar-carga"
                  >
                    {validarCarga.isPending
                      ? 'Validando…'
                      : resumen.importadas === 1
                        ? 'Validar 1 pago'
                        : `Validar los ${resumen.importadas} pagos`}
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {paso === 4 && resultado ? (
            <div className="grid gap-5">
              <dl className="grid grid-cols-2 gap-3">
                <div className="grid gap-1 rounded-lg bg-estado-exito-fondo p-4 text-estado-exito">
                  <dt className="text-caption font-semibold">Validados</dt>
                  <dd className="cifra text-cifra font-bold" data-testid="carga-validados-total">
                    {resultado.validados.length}
                  </dd>
                </div>
                <div className="grid gap-1 rounded-lg bg-estado-error-fondo p-4 text-estado-error">
                  <dt className="text-caption font-semibold">Fallidos</dt>
                  <dd className="cifra text-cifra font-bold" data-testid="carga-fallidos-total">
                    {resultado.fallidos.length}
                  </dd>
                </div>
              </dl>

              {resultado.validados.length > 0 ? (
                <section className="grid gap-2" aria-label="Pagos validados">
                  <h3 className="text-label font-semibold">Recibos emitidos</h3>
                  <ul className="m-0 grid list-none gap-2 p-0">
                    {resultado.validados.map((item) => (
                      <li
                        key={item.pagoId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-background px-3.5 py-2.5 text-label"
                      >
                        <span className="flex items-center gap-2">
                          <CircleCheck
                            aria-hidden="true"
                            className="size-4 shrink-0 text-estado-exito"
                          />
                          <span className="cifra font-semibold">{item.codigo}</span>
                        </span>
                        <div className="flex items-center gap-3">
                          <Link
                            viewTransition
                            to={`/recibos/${item.reciboId}`}
                            className="font-semibold text-link underline underline-offset-3"
                          >
                            Ver recibo
                          </Link>
                          <Link
                            viewTransition
                            to={`/pagos/${item.pagoId}`}
                            className="font-semibold text-link underline underline-offset-3"
                          >
                            Ver pago
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {resultado.fallidos.length > 0 ? (
                <section className="grid gap-2" aria-label="Pagos fallidos">
                  <h3 className="text-label font-semibold text-estado-error">No se validaron</h3>
                  <ul className="m-0 grid list-none gap-2 p-0">
                    {resultado.fallidos.map((item) => (
                      <li
                        key={item.pagoId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-estado-error-fondo px-3.5 py-2.5 text-label text-estado-error"
                      >
                        <span className="grid gap-0.5">
                          <span className="flex items-center gap-2 font-semibold">
                            <CircleX aria-hidden="true" className="size-4 shrink-0" />
                            <span>{item.motivo}</span>
                          </span>
                          <span className="text-caption">{item.mensaje}</span>
                        </span>
                        <Link
                          viewTransition
                          to={`/pagos/${item.pagoId}`}
                          className="shrink-0 font-semibold text-link underline underline-offset-3"
                        >
                          Ver pago
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <Button type="button" variant="quiet" onClick={reiniciar}>
                  Cargar otro archivo
                </Button>
                <Button asChild>
                  <Link viewTransition to="/pagos">
                    Ver pagos
                  </Link>
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <AlertDialog open={confirmandoValidacion} onOpenChange={setConfirmandoValidacion}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Validar pagos de la carga</AlertDialogTitle>
            <AlertDialogDescription>
              {resumen
                ? `Se validarán ${resumen.importadas} ${resumen.importadas === 1 ? 'pago' : 'pagos'} y se emitirá un recibo verificable por cada uno. El cliente lo verá en su portal. La acción no se puede deshacer.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={validarCarga.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={ejecutarValidacion}
              disabled={validarCarga.isPending}
              data-testid="confirmar-validar-carga"
            >
              Confirmar validación
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
