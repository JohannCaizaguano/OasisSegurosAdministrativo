import type { ErrorImportacion, TipoImportacion } from '@oasis/shared';
import {
  Check,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  Upload,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';

import { AvisoError, AvisoVacio, EsqueletoTabla } from '@/components/DataState';
import { Encabezado } from '@/components/layout/Encabezado';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatearFecha } from '@/lib/format';
import { cn } from '@/lib/utils';

import type { FormatoPlantilla } from '../api';
import {
  useConfirmarImportacion,
  useDescargarPlantilla,
  useVistaPreviaImportacion,
} from '../hooks';
import { HistorialImportaciones } from '../components/HistorialImportaciones';

/** El API corta en 5 MB y solo lee .xlsx y .csv; se comprueba antes de subir nada. */
const MAX_BYTES = 5 * 1024 * 1024;
const EXTENSIONES = ['.xlsx', '.csv'];

const PASOS = ['Tipo', 'Plantilla', 'Archivo', 'Vista previa'] as const;

const TITULOS = [
  '¿Qué desea importar?',
  'Descargue la plantilla',
  'Elija el archivo',
  'Vista previa',
] as const;

const DESCRIPCIONES = [
  'La importación es para la carga inicial: lo que ya existe no se sobrescribe.',
  'La plantilla trae las columnas, una fila de ejemplo y, en Excel, una hoja con instrucciones. No cambie los encabezados.',
  'Excel (.xlsx) o CSV (.csv), hasta 5 MB y 5 000 filas de datos.',
  'Revise las filas válidas y los errores antes de importar. La vista previa caduca a los 30 minutos.',
] as const;

interface OpcionTipo {
  valor: TipoImportacion;
  titulo: string;
  descripcion: string;
  icono: LucideIcon;
}

const TIPOS: readonly OpcionTipo[] = [
  {
    valor: 'CLIENTES',
    titulo: 'Clientes',
    descripcion: 'Personas y sociedades con su identificación, su correo y su teléfono.',
    icono: Users,
  },
  {
    valor: 'POLIZAS',
    titulo: 'Pólizas',
    descripcion:
      'Pólizas de clientes ya registrados, con su aseguradora y su plan de cuotas. Sin columna de número: se asigna POL-AAAA-NNNNN automáticamente.',
    icono: ShieldCheck,
  },
];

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

/** Tabla de errores por fila: la fila y la columna del archivo, y qué corregir. */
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
            <TableHead className="w-24">Columna</TableHead>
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
 * HU-34 (D9, D10 y D11): asistente de importación de clientes y pólizas. El archivo se valida en
 * el navegador y el API lo procesa en memoria; nada se guarda hasta confirmar la vista previa.
 */
export function ImportarPage() {
  const [paso, setPaso] = useState(1);
  const [tipo, setTipo] = useState<TipoImportacion | null>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const primerRender = useRef(true);

  const previa = useVistaPreviaImportacion();
  const confirmar = useConfirmarImportacion();
  const plantilla = useDescargarPlantilla();
  const resumen = confirmar.data ?? null;
  const validas = previa.data?.validas.length ?? 0;

  // El botón que cambia de paso desaparece: el foco pasa al título del paso (y del resumen).
  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false;
      return;
    }
    tituloRef.current?.focus();
  }, [paso, resumen]);

  function elegirArchivo(evento: ChangeEvent<HTMLInputElement>) {
    const elegido = evento.target.files?.[0] ?? null;
    setArchivo(elegido);
    setErrorArchivo(elegido ? errorLocal(elegido) : null);
    previa.reset();
  }

  function descargarPlantilla(formato: FormatoPlantilla) {
    if (tipo) {
      plantilla.mutate({ tipo, formato });
    }
  }

  function revisar() {
    if (!tipo || !archivo || errorArchivo) {
      return;
    }
    confirmar.reset();
    setPaso(4);
    previa.mutate({ tipo, archivo });
  }

  function importar() {
    if (previa.data) {
      confirmar.mutate(previa.data.id);
    }
  }

  function reiniciar() {
    setPaso(1);
    setTipo(null);
    setArchivo(null);
    setErrorArchivo(null);
    previa.reset();
    confirmar.reset();
  }

  const motivo =
    paso === 1 && !tipo
      ? 'Elija clientes o pólizas para continuar.'
      : paso === 4 && previa.data && previa.data.total > 0 && validas === 0
        ? 'No hay filas válidas: corrija el archivo y vuelva a subirlo.'
        : null;
  // Sin vista previa (cargando, error o archivo vacío) no hay nada que importar: manda el aviso.
  const mostrarPrimaria = paso < 4 || (previa.data !== undefined && previa.data.total > 0);

  let etiqueta = 'Continuar';
  let alPulsar = () => setPaso(paso + 1);
  let deshabilitada = false;
  if (paso === 1) {
    deshabilitada = !tipo;
  } else if (paso === 3) {
    etiqueta = 'Revisar archivo';
    alPulsar = revisar;
    deshabilitada = !archivo || errorArchivo !== null;
  } else if (paso === 4) {
    etiqueta = confirmar.isPending ? 'Importando…' : `Importar ${validas} filas válidas`;
    alPulsar = importar;
    deshabilitada = !previa.data || validas === 0 || confirmar.isPending || confirmar.isError;
  }

  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Importar"
        icono={Upload}
        descripcion="Cargue clientes o pólizas desde una plantilla de Excel o CSV. El sistema valida cada fila antes de guardar nada."
      />

      <ol
        aria-label="Pasos de la importación"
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
            {resumen ? 'Resumen de la importación' : TITULOS[paso - 1]}
          </h2>
          <p className="text-caption text-muted-foreground">
            {resumen ? 'La importación quedó registrada.' : DESCRIPCIONES[paso - 1]}
          </p>
        </CardHeader>

        <CardContent className="grid gap-5">
          {paso === 1 ? (
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only">Tipo de importación</legend>
              {TIPOS.map(({ valor, titulo, descripcion, icono: Icono }) => (
                <label
                  key={valor}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-lg bg-background p-4 transition-colors duration-150 hover:bg-secondary',
                    tipo === valor && 'bg-secondary',
                  )}
                >
                  <input
                    type="radio"
                    name="tipo-importacion"
                    value={valor}
                    checked={tipo === valor}
                    onChange={() => setTipo(valor)}
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span className="grid min-w-0 gap-1">
                    <span className="flex items-center gap-2 text-label font-semibold">
                      <Icono aria-hidden="true" className="size-[18px]" />
                      {titulo}
                    </span>
                    <span className="text-caption text-muted-foreground">{descripcion}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}

          {paso === 2 ? (
            <div className="grid gap-3">
              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="secondary"
                  className="max-riel:flex-1"
                  onClick={() => descargarPlantilla('xlsx')}
                  disabled={plantilla.isPending}
                >
                  <FileSpreadsheet aria-hidden="true" />
                  Descargar Excel (.xlsx)
                </Button>
                <Button
                  variant="secondary"
                  className="max-riel:flex-1"
                  onClick={() => descargarPlantilla('csv')}
                  disabled={plantilla.isPending}
                >
                  <FileText aria-hidden="true" />
                  Descargar CSV (.csv)
                </Button>
              </div>
              {tipo === 'POLIZAS' ? (
                <p className="rounded-md bg-secondary px-3.5 py-2.5 text-caption text-muted-foreground">
                  Las pólizas se importan sin columna de número: el sistema asigna{' '}
                  <span className="cifra font-semibold text-foreground">POL-AAAA-NNNNN</span>{' '}
                  automáticamente a cada fila válida.
                </p>
              ) : null}
            </div>
          ) : null}

          {paso === 3 ? (
            <div className="grid gap-2">
              {/* ponytail: sin arrastrar y soltar; el input nativo ya cubre ratón, teclado y lector de pantalla. */}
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
                  aria-label="Archivo para importar"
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
          ) : null}

          {paso === 4 ? (
            resumen ? (
              <div className="grid gap-5">
                <dl className="grid gap-3 sm:grid-cols-3">
                  <div className="grid gap-1 rounded-lg bg-secondary p-4">
                    <dt className="text-caption text-muted-foreground">Importadas</dt>
                    <dd className="cifra text-cifra font-bold" data-testid="resumen-importadas">
                      {resumen.importadas}
                    </dd>
                  </div>
                  <div className="grid gap-1 rounded-lg bg-secondary p-4">
                    <dt className="text-caption text-muted-foreground">Con error</dt>
                    <dd className="cifra text-cifra font-bold" data-testid="resumen-con-error">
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
              </div>
            ) : previa.isPending ? (
              <EsqueletoTabla filas={3} />
            ) : previa.error ? (
              <AvisoError error={previa.error} alReintentar={revisar} />
            ) : previa.data && previa.data.total === 0 ? (
              <AvisoVacio
                icono={FileSpreadsheet}
                descripcion="Revise que la plantilla tenga al menos una fila debajo de los encabezados."
                accion={
                  <Button type="button" variant="quiet" onClick={() => setPaso(3)}>
                    Elegir otro archivo
                  </Button>
                }
              >
                El archivo no tiene filas de datos
              </AvisoVacio>
            ) : previa.data ? (
              <div className="grid gap-5">
                <p className="cifra text-title font-bold">
                  {`${validas} filas válidas de ${previa.data.total}`}
                </p>
                {previa.data.errores.length > 0 ? (
                  <p className="text-label text-estado-error">
                    {previa.data.errores.length === 1
                      ? '1 error'
                      : `${previa.data.errores.length} errores`}
                  </p>
                ) : null}
                <TablaErrores errores={previa.data.errores} />
              </div>
            ) : null
          ) : null}

          {confirmar.error ? (
            <div
              role="alert"
              className="grid gap-2 rounded-lg bg-estado-error-fondo p-4 text-estado-error"
            >
              <p className="font-semibold">No se pudo completar la importación</p>
              <p>{confirmar.error.message}</p>
              <p className="text-caption">
                La vista previa caduca a los 30 minutos. Vuelva a subir el archivo.
              </p>
              <div>
                <Button type="button" variant="secondary" size="sm" onClick={() => setPaso(3)}>
                  Volver a subir el archivo
                </Button>
              </div>
            </div>
          ) : null}

          {resumen ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <Button variant="quiet" onClick={reiniciar}>
                Importar otro archivo
              </Button>
              <Button asChild>
                <Link viewTransition to={resumen.tipo === 'CLIENTES' ? '/clientes' : '/polizas'}>
                  {resumen.tipo === 'CLIENTES' ? 'Ver clientes' : 'Ver pólizas'}
                </Link>
              </Button>
            </div>
          ) : (
            <div className="grid gap-2">
              {motivo ? <p className="text-caption text-muted-foreground">{motivo}</p> : null}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => setPaso(paso - 1)}
                  disabled={paso === 1 || confirmar.isPending}
                >
                  Atrás
                </Button>
                {mostrarPrimaria ? (
                  <Button type="button" onClick={alPulsar} disabled={deshabilitada}>
                    {etiqueta}
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <HistorialImportaciones />
    </div>
  );
}
