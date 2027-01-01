import {
  aCentavos,
  type ErrorImportacion,
  type FilaClienteImportacion,
  type FilaPagoAseguradora,
  type FilaPolizaImportacion,
  type PolizaCandidataImportacion,
} from '@oasis/shared';

import { errorDeFila, yaExisteCliente } from './errores';
import type {
  ClienteAImportar,
  FilaValidada,
  PagoAseguradoraAImportar,
  PolizaAImportar,
  PolizaReferenciaPago,
  ReferenciasImportacion,
  ReferenciasPagosAseguradora,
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

export interface PagosAseguradoraResueltos {
  validas: FilaValidada<FilaPagoAseguradora>[];
  pagos: PagoAseguradoraAImportar[];
  errores: ErrorImportacion[];
}

export interface OpcionesResolucionPagos {
  resoluciones?: Record<string, string>;
  /** En confirmación, una fila ambigua sin resolución pasa a `errores` (conError). */
  exigirResolucion?: boolean;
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
  const validas: FilaValidada<FilaPolizaImportacion>[] = [];
  const polizas: PolizaAImportar[] = [];
  const errores: ErrorImportacion[] = [];

  for (const fila of filas) {
    const datos = fila.datos;
    const erroresFila: ErrorImportacion[] = [];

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

function claveClienteRamo(clienteId: string, ramoId: string): string {
  return `${clienteId}:${ramoId}`;
}

function aCandidata(poliza: PolizaReferenciaPago): PolizaCandidataImportacion {
  return {
    id: poliza.id,
    numero: poliza.numero,
    fechaInicio: poliza.fechaInicio,
    fechaFin: poliza.fechaFin,
    primaTotal: poliza.primaTotal,
  };
}

/**
 * HU-50 (D2): resuelve cada fila de pago notificado por la aseguradora aplicando RN-23
 * (aseguradora + cliente + ramo, con candidatas si hay >1 coincidencia), RN-01 (póliza vigente
 * dentro de vigencia en Guayaquil), RN-22 (referencia única por póliza en BD y archivo) y RN-02
 * acumulado por póliza en centavos.
 */
export function resolverPagosAseguradora(
  filas: readonly FilaValidada<FilaPagoAseguradora>[],
  referencias: ReferenciasPagosAseguradora,
  hoyGuayaquil: string,
  opciones: OpcionesResolucionPagos = {},
): PagosAseguradoraResueltos {
  const polizasPorClave = new Map<string, PolizaReferenciaPago[]>();
  for (const poliza of referencias.polizasDeAseguradora) {
    const clave = claveClienteRamo(poliza.clienteId, poliza.ramoId);
    const lista = polizasPorClave.get(clave) ?? [];
    lista.push(poliza);
    polizasPorClave.set(clave, lista);
  }

  const validas: FilaValidada<FilaPagoAseguradora>[] = [];
  const pagos: PagoAseguradoraAImportar[] = [];
  const errores: ErrorImportacion[] = [];
  const referenciasVistas = new Map<string, Set<string>>();
  const acumuladoPorPoliza = new Map<string, number>();

  for (const fila of filas) {
    const { datos } = fila;
    const cliente = referencias.clientesPorIdentificacion.get(datos.identificacionCliente);
    const ramoId = referencias.ramosPorCodigoONombre.get(normalizarTexto(datos.ramo));

    const erroresBase: ErrorImportacion[] = [];
    if (!cliente) {
      erroresBase.push(
        errorDeFila(
          fila.fila,
          'identificacionCliente',
          'No existe un cliente con esta identificación (RN-23)',
        ),
      );
    }
    if (!ramoId) {
      erroresBase.push(
        errorDeFila(
          fila.fila,
          'ramo',
          'El ramo no está disponible: use el código o el nombre de un ramo activo (RN-23)',
        ),
      );
    }
    if (erroresBase.length > 0 || !cliente || !ramoId) {
      errores.push(...erroresBase);
      continue;
    }

    const clave = claveClienteRamo(cliente.id, ramoId);
    const delCriterio = polizasPorClave.get(clave) ?? [];
    const vigentes = delCriterio.filter(
      (poliza) => poliza.estado === 'VIGENTE' && poliza.fechaFin >= hoyGuayaquil,
    );

    if (vigentes.length === 0) {
      if (delCriterio.length > 0) {
        errores.push(
          errorDeFila(
            fila.fila,
            'ramo',
            'La póliza no está vigente o su vigencia ha vencido (RN-01)',
          ),
        );
      } else if (referencias.polizasOtrasAseguradorasPorClienteRamo.has(clave)) {
        errores.push(
          errorDeFila(
            fila.fila,
            'ramo',
            'La póliza no pertenece a la aseguradora seleccionada (RN-23)',
          ),
        );
      } else {
        errores.push(
          errorDeFila(
            fila.fila,
            'ramo',
            'No existe una póliza vigente para este cliente, ramo y aseguradora (RN-23)',
          ),
        );
      }
      continue;
    }

    let polizaElegida: PolizaReferenciaPago | undefined;
    if (vigentes.length === 1) {
      polizaElegida = vigentes[0];
    } else {
      const resolucion = opciones.resoluciones?.[String(fila.fila)];
      if (!resolucion) {
        if (opciones.exigirResolucion) {
          errores.push(
            errorDeFila(
              fila.fila,
              'ramo',
              'Hay varias pólizas vigentes que coinciden; seleccione una antes de confirmar (RN-23)',
            ),
          );
        } else {
          validas.push({
            fila: fila.fila,
            datos: { ...datos, candidatas: vigentes.map(aCandidata) },
          });
        }
        continue;
      }
      polizaElegida = vigentes.find((poliza) => poliza.id === resolucion);
      if (!polizaElegida) {
        errores.push(
          errorDeFila(
            fila.fila,
            'ramo',
            'La póliza seleccionada no corresponde a las candidatas válidas para esta fila (RN-23)',
          ),
        );
        continue;
      }
    }

    // RN-22: referencia única por póliza en BD y dentro del mismo archivo.
    if (referencias.referenciasExistentesPorPoliza.get(polizaElegida.id)?.has(datos.referencia)) {
      errores.push(
        errorDeFila(
          fila.fila,
          'referencia',
          'Ya existe un pago registrado con esta referencia en la póliza (RN-22)',
        ),
      );
      continue;
    }
    const vistasDePoliza = referenciasVistas.get(polizaElegida.id) ?? new Set<string>();
    if (vistasDePoliza.has(datos.referencia)) {
      errores.push(
        errorDeFila(
          fila.fila,
          'referencia',
          'La referencia está repetida en otra fila del archivo para la misma póliza (RN-22)',
        ),
      );
      continue;
    }

    // RN-02 acumulado en centavos para evitar imprecisión decimal.
    const saldoCentavos = aCentavos(polizaElegida.saldo);
    const acumulado = acumuladoPorPoliza.get(polizaElegida.id) ?? 0;
    const montoCentavos = aCentavos(datos.monto);
    if (acumulado + montoCentavos > saldoCentavos) {
      errores.push(
        errorDeFila(
          fila.fila,
          'monto',
          'El monto acumulado supera el saldo pendiente de la póliza (RN-02)',
        ),
      );
      continue;
    }

    vistasDePoliza.add(datos.referencia);
    referenciasVistas.set(polizaElegida.id, vistasDePoliza);
    acumuladoPorPoliza.set(polizaElegida.id, acumulado + montoCentavos);

    const { candidatas: _descartar, ...datosLimpios } = datos;
    validas.push({ fila: fila.fila, datos: datosLimpios });
    pagos.push({
      fila: fila.fila,
      polizaId: polizaElegida.id,
      monto: datos.monto,
      fechaPago: datos.fechaCobro,
      referencia: datos.referencia,
    });
  }

  return { validas, pagos, errores };
}
