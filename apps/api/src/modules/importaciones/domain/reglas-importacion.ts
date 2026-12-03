import type {
  ErrorImportacion,
  FilaClienteImportacion,
  FilaPolizaImportacion,
} from '@oasis/shared';

import { errorDeFila, yaExisteCliente, yaExistePoliza } from './errores';
import type {
  ClienteAImportar,
  FilaValidada,
  PolizaAImportar,
  ReferenciasImportacion,
} from './importacion';
import { normalizarTexto } from './texto';

export interface ClientesResueltos {
  validas: FilaValidada<FilaClienteImportacion>[];
  clientes: ClienteAImportar[];
  errores: ErrorImportacion[];
}

export interface PolizasResueltas {
  validas: FilaValidada<FilaPolizaImportacion>[];
  polizas: PolizaAImportar[];
  errores: ErrorImportacion[];
}

/**
 * D10: una identificación que ya existe es error de fila («Ya existe»), nunca una actualización.
 * La comprobación se repite al confirmar porque los datos pudieron cambiar durante los 30 minutos
 * de la vista previa; por eso la primera repetición del archivo se marca aquí y no antes.
 */
export function resolverClientes(
  filas: readonly FilaValidada<FilaClienteImportacion>[],
  referencias: ReferenciasImportacion,
): ClientesResueltos {
  const vistas = new Set<string>();
  const validas: FilaValidada<FilaClienteImportacion>[] = [];
  const clientes: ClienteAImportar[] = [];
  const errores: ErrorImportacion[] = [];

  for (const fila of filas) {
    const { identificacion } = fila.datos;
    if (vistas.has(identificacion)) {
      errores.push(
        errorDeFila(
          fila.fila,
          'identificacion',
          'Ya existe otra fila con esta identificación en el archivo',
        ),
      );
      continue;
    }
    vistas.add(identificacion);
    if (referencias.clientesPorIdentificacion.has(identificacion)) {
      errores.push(yaExisteCliente(fila.fila));
      continue;
    }
    validas.push(fila);
    clientes.push({ fila: fila.fila, ...fila.datos });
  }

  return { validas, clientes, errores };
}

/** Igual que los clientes, con el cliente, la aseguradora y el ramo resueltos de una sola vez. */
export function resolverPolizas(
  filas: readonly FilaValidada<FilaPolizaImportacion>[],
  referencias: ReferenciasImportacion,
): PolizasResueltas {
  const numeros = new Set<string>();
  const validas: FilaValidada<FilaPolizaImportacion>[] = [];
  const polizas: PolizaAImportar[] = [];
  const errores: ErrorImportacion[] = [];

  for (const fila of filas) {
    const datos = fila.datos;
    const erroresFila: ErrorImportacion[] = [];

    if (numeros.has(datos.numero)) {
      erroresFila.push(
        errorDeFila(
          fila.fila,
          'numero',
          'Ya existe otra fila con este número de póliza en el archivo',
        ),
      );
    }
    numeros.add(datos.numero);
    if (referencias.numerosDePoliza.has(datos.numero)) {
      erroresFila.push(yaExistePoliza(fila.fila));
    }

    const cliente = referencias.clientesPorIdentificacion.get(datos.identificacionCliente);
    if (!cliente) {
      erroresFila.push(
        errorDeFila(
          fila.fila,
          'identificacionCliente',
          'No existe un cliente con esta identificación',
        ),
      );
    } else if (!cliente.activo) {
      erroresFila.push(
        errorDeFila(
          fila.fila,
          'identificacionCliente',
          'El cliente está inactivo y no admite pólizas nuevas',
        ),
      );
    }

    const aseguradoraId = referencias.aseguradorasPorRuc.get(datos.rucAseguradora);
    if (!aseguradoraId) {
      erroresFila.push(
        errorDeFila(fila.fila, 'rucAseguradora', 'No existe una aseguradora con ese RUC'),
      );
    }

    const ramoId = referencias.ramosPorCodigoONombre.get(normalizarTexto(datos.ramo));
    if (!ramoId) {
      erroresFila.push(
        errorDeFila(
          fila.fila,
          'ramo',
          'El ramo no está disponible: use el código o el nombre de un ramo activo',
        ),
      );
    }

    if (erroresFila.length > 0 || !cliente || !aseguradoraId || !ramoId) {
      errores.push(...erroresFila);
      continue;
    }
    validas.push(fila);
    polizas.push({
      fila: fila.fila,
      numero: datos.numero,
      clienteId: cliente.id,
      aseguradoraId,
      ramoId,
      primaTotal: datos.primaTotal,
      fechaInicio: datos.fechaInicio,
      fechaFin: datos.fechaFin,
      numeroCuotas: datos.numeroCuotas,
      cobertura: datos.cobertura,
      condiciones: datos.condiciones,
    });
  }

  return { validas, polizas, errores };
}
