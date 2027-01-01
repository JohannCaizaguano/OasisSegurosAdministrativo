import type {
  FilaClienteImportacion,
  FilaPagoAseguradora,
  FilaPolizaImportacion,
  TipoIdentificacion,
  TipoImportacion,
} from '@oasis/shared';
import {
  aCentavos,
  filaClienteImportacionSchema,
  filaPagoAseguradoraSchema,
  filaPolizaImportacionSchema,
  type ErrorImportacion,
} from '@oasis/shared';

import { columnasDe, type ColumnaImportacion } from './columnas';
import { columnasProhibidas, errorDeFila } from './errores';
import type { FilaValidada } from './importacion';
import { normalizarEncabezado } from './texto';

/** HU-65: el número de póliza se autogenera; el archivo no puede incluir esa columna. */
const ENCABEZADOS_PROHIBIDOS_POLIZAS = new Set([
  'numero',
  'numerodepoliza',
  'nropoliza',
  'nopoliza',
  'poliza',
]);

/** Lo que el lector de hojas entrega del archivo: la cabecera y las filas de datos. */
export interface HojaLeida {
  encabezados: readonly unknown[];
  filas: readonly unknown[][];
  /** Número de fila del archivo de `filas[0]` (la cabecera es la 1). */
  filaInicialDatos: number;
  /** Filas físicas del archivo sin contar la cabecera, aunque se hayan recortado al leer. */
  filasDeDatos: number;
}

export interface ResultadoFilasClientes {
  tipo: 'CLIENTES';
  total: number;
  filas: FilaValidada<FilaClienteImportacion>[];
  errores: ErrorImportacion[];
  faltantes: string[];
}

export interface ResultadoFilasPolizas {
  tipo: 'POLIZAS';
  total: number;
  filas: FilaValidada<FilaPolizaImportacion>[];
  errores: ErrorImportacion[];
  faltantes: string[];
}

export interface ResultadoFilasPagosAseguradora {
  tipo: 'PAGOS_ASEGURADORA';
  total: number;
  filas: FilaValidada<FilaPagoAseguradora>[];
  errores: ErrorImportacion[];
  faltantes: string[];
}

export type ResultadoFilas =
  ResultadoFilasClientes | ResultadoFilasPolizas | ResultadoFilasPagosAseguradora;

const MENSAJES_OBLIGATORIOS: Record<string, string> = {
  tipoIdentificacion: 'El tipo de identificación es obligatorio',
  identificacion: 'La identificación es obligatoria',
  email: 'El correo electrónico es obligatorio',
  identificacionCliente: 'La identificación del cliente es obligatoria',
  rucAseguradora: 'El RUC de la aseguradora es obligatorio',
  ramo: 'El ramo es obligatorio',
  primaTotal: 'La prima total es obligatoria',
  fechaInicio: 'La fecha de inicio es obligatoria',
  fechaFin: 'La fecha de fin es obligatoria',
  fechaCobro: 'La fecha de cobro es obligatoria',
  monto: 'El monto es obligatorio',
  referencia: 'La referencia es obligatoria',
};

const ALIAS_TIPO_IDENTIFICACION: Record<string, TipoIdentificacion> = {
  cedula: 'CEDULA',
  ceduladeciudadania: 'CEDULA',
  ci: 'CEDULA',
  cc: 'CEDULA',
  ruc: 'RUC',
  pasaporte: 'PASAPORTE',
  passport: 'PASAPORTE',
  pas: 'PASAPORTE',
};

/**
 * D9: la firma del archivo y el tope de filas los comprueba el lector; aquí solo se mapean los
 * encabezados, se normaliza cada celda y se valida con las mismas reglas del registro manual.
 */
export function mapearYValidar(hoja: HojaLeida, tipo: TipoImportacion): ResultadoFilas {
  if (tipo === 'POLIZAS') {
    const prohibidos = hoja.encabezados.filter(
      (valor): valor is string =>
        typeof valor === 'string' &&
        ENCABEZADOS_PROHIBIDOS_POLIZAS.has(normalizarEncabezado(valor)),
    );
    if (prohibidos.length > 0) {
      throw columnasProhibidas(prohibidos);
    }
  }

  const columnas = columnasDe(tipo);
  const indices = indicesDeEncabezados(hoja.encabezados, columnas);
  const faltantes = columnas
    .filter((columna) => columna.obligatoria && !indices.has(columna.campo))
    .map((columna) => columna.encabezado);

  const registros: { fila: number; valores: Record<string, unknown> }[] = [];
  hoja.filas.forEach((celdas, indice) => {
    if (esFilaVacia(celdas)) return;
    registros.push({
      fila: hoja.filaInicialDatos + indice,
      valores: valoresDe(celdas, indices),
    });
  });

  if (faltantes.length > 0) {
    return { tipo, total: registros.length, filas: [], errores: [], faltantes };
  }
  switch (tipo) {
    case 'CLIENTES':
      return validarClientes(registros);
    case 'POLIZAS':
      return validarPolizas(registros);
    case 'PAGOS_ASEGURADORA':
      return validarPagosAseguradora(registros);
  }
}

function indicesDeEncabezados(
  encabezados: readonly unknown[],
  columnas: readonly ColumnaImportacion[],
): Map<string, number> {
  const campoPorEncabezado = new Map<string, string>();
  for (const columna of columnas) {
    campoPorEncabezado.set(normalizarEncabezado(columna.encabezado), columna.campo);
    for (const alias of columna.alias) {
      campoPorEncabezado.set(normalizarEncabezado(alias), columna.campo);
    }
  }

  const indices = new Map<string, number>();
  encabezados.forEach((valor, indice) => {
    if (typeof valor !== 'string') return;
    const campo = campoPorEncabezado.get(normalizarEncabezado(valor));
    if (campo && !indices.has(campo)) {
      indices.set(campo, indice);
    }
  });
  return indices;
}

function valoresDe(
  celdas: readonly unknown[],
  indices: ReadonlyMap<string, number>,
): Record<string, unknown> {
  const valores: Record<string, unknown> = {};
  for (const [campo, indice] of indices) {
    valores[campo] = normalizarValor(campo, celdas[indice]);
  }
  return valores;
}

/**
 * La plantilla escribe fechas como `dd/mm/aaaa` y montos como `1234.50`, pero Excel puede
 * entregarlos como número de serie o como texto; el esquema de `@oasis/shared` completa el resto.
 */
function normalizarValor(campo: string, valor: unknown): unknown {
  if (typeof valor !== 'string') return valor;
  const texto = valor.trim();
  if (campo === 'tipoIdentificacion' && texto !== '') {
    return ALIAS_TIPO_IDENTIFICACION[normalizarEncabezado(texto)] ?? texto.toUpperCase();
  }
  if (
    (campo === 'fechaInicio' || campo === 'fechaFin' || campo === 'fechaCobro') &&
    /^\d{4,6}$/.test(texto)
  ) {
    return Number(texto);
  }
  if (campo === 'numeroCuotas' && /^\d+$/.test(texto)) {
    return Number(texto);
  }
  return texto;
}

function esFilaVacia(celdas: readonly unknown[]): boolean {
  return celdas.every(
    (valor) =>
      valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === ''),
  );
}

function vacio(valor: unknown): boolean {
  return (
    valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === '')
  );
}

function erroresObligatorios(
  fila: number,
  valores: Record<string, unknown>,
  columnas: readonly ColumnaImportacion[],
): ErrorImportacion[] {
  return columnas
    .filter((columna) => columna.obligatoria && vacio(valores[columna.campo]))
    .map((columna) =>
      errorDeFila(fila, columna.campo, MENSAJES_OBLIGATORIOS[columna.campo] ?? 'Campo obligatorio'),
    );
}

function erroresDeParseo(
  fila: number,
  issues: readonly { path: PropertyKey[]; message: string }[],
): ErrorImportacion[] {
  return issues.map((issue) =>
    errorDeFila(fila, typeof issue.path[0] === 'string' ? issue.path[0] : '', issue.message),
  );
}

function validarClientes(
  registros: readonly { fila: number; valores: Record<string, unknown> }[],
): ResultadoFilasClientes {
  const columnas = columnasDe('CLIENTES');
  const filas: FilaValidada<FilaClienteImportacion>[] = [];
  const errores: ErrorImportacion[] = [];

  for (const { fila, valores } of registros) {
    const obligatorios = erroresObligatorios(fila, valores, columnas);
    if (obligatorios.length > 0) {
      errores.push(...obligatorios);
      continue;
    }
    const parseo = filaClienteImportacionSchema.safeParse(valores);
    if (!parseo.success) {
      errores.push(...erroresDeParseo(fila, parseo.error.issues));
      continue;
    }
    filas.push({ fila, datos: parseo.data });
  }

  return { tipo: 'CLIENTES', total: registros.length, filas, errores, faltantes: [] };
}

function validarPolizas(
  registros: readonly { fila: number; valores: Record<string, unknown> }[],
): ResultadoFilasPolizas {
  const columnas = columnasDe('POLIZAS');
  const filas: FilaValidada<FilaPolizaImportacion>[] = [];
  const errores: ErrorImportacion[] = [];

  for (const { fila, valores } of registros) {
    const obligatorios = erroresObligatorios(fila, valores, columnas);
    if (obligatorios.length > 0) {
      errores.push(...obligatorios);
      continue;
    }
    const parseo = filaPolizaImportacionSchema.safeParse(valores);
    if (!parseo.success) {
      errores.push(...erroresDeParseo(fila, parseo.error.issues));
      continue;
    }
    // `proponerPlanCuotas` exige que cada cuota valga al menos un centavo.
    if (aCentavos(parseo.data.primaTotal) < parseo.data.numeroCuotas) {
      errores.push(
        errorDeFila(fila, 'numeroCuotas', 'La prima no alcanza para ese número de cuotas'),
      );
      continue;
    }
    filas.push({ fila, datos: parseo.data });
  }

  return { tipo: 'POLIZAS', total: registros.length, filas, errores, faltantes: [] };
}

function validarPagosAseguradora(
  registros: readonly { fila: number; valores: Record<string, unknown> }[],
): ResultadoFilasPagosAseguradora {
  const columnas = columnasDe('PAGOS_ASEGURADORA');
  const filas: FilaValidada<FilaPagoAseguradora>[] = [];
  const errores: ErrorImportacion[] = [];

  for (const { fila, valores } of registros) {
    const obligatorios = erroresObligatorios(fila, valores, columnas);
    if (obligatorios.length > 0) {
      errores.push(...obligatorios);
      continue;
    }
    const parseo = filaPagoAseguradoraSchema.safeParse(valores);
    if (!parseo.success) {
      errores.push(...erroresDeParseo(fila, parseo.error.issues));
      continue;
    }
    filas.push({ fila, datos: parseo.data });
  }

  return { tipo: 'PAGOS_ASEGURADORA', total: registros.length, filas, errores, faltantes: [] };
}
