import type { TipoImportacion } from '@oasis/shared';

export interface ColumnaImportacion {
  /** Nombre del campo en `@oasis/shared`. */
  campo: string;
  /** Encabezado que escribe la plantilla. */
  encabezado: string;
  /** Valor de la fila de ejemplo de la plantilla. */
  ejemplo: string;
  /** Sin esta columna el archivo no se puede importar. */
  obligatoria: boolean;
  /** D11: otros encabezados que se aceptan para la misma columna. */
  alias: readonly string[];
}

/** D11: plantilla de clientes, en el orden de la hoja. */
export const COLUMNAS_CLIENTES: readonly ColumnaImportacion[] = [
  {
    campo: 'tipoIdentificacion',
    encabezado: 'tipoIdentificacion',
    ejemplo: 'CEDULA',
    obligatoria: true,
    alias: ['tipo de identificacion', 'tipo id', 'tipo documento'],
  },
  {
    campo: 'identificacion',
    encabezado: 'identificacion',
    ejemplo: '1710034065',
    obligatoria: true,
    alias: ['cedula', 'ci', 'documento', 'nro identificacion'],
  },
  {
    campo: 'nombres',
    encabezado: 'nombres',
    ejemplo: 'Ana',
    obligatoria: false,
    alias: ['nombre'],
  },
  {
    campo: 'apellidos',
    encabezado: 'apellidos',
    ejemplo: 'Pérez',
    obligatoria: false,
    alias: ['apellido'],
  },
  {
    campo: 'razonSocial',
    encabezado: 'razonSocial',
    ejemplo: '',
    obligatoria: false,
    alias: ['razon social', 'empresa'],
  },
  {
    campo: 'email',
    encabezado: 'email',
    ejemplo: 'ana.perez@example.com',
    obligatoria: true,
    alias: ['correo', 'correo electronico', 'e-mail', 'mail'],
  },
  {
    campo: 'telefono',
    encabezado: 'telefono',
    ejemplo: '0991234567',
    obligatoria: false,
    alias: ['celular', 'teléfono'],
  },
  {
    campo: 'direccion',
    encabezado: 'direccion',
    ejemplo: 'Av. Amazonas N36-55',
    obligatoria: false,
    alias: ['dirección', 'domicilio'],
  },
];

/** D11/HU-65: plantilla de pólizas, en el orden de la hoja (el número se autogenera). */
export const COLUMNAS_POLIZAS: readonly ColumnaImportacion[] = [
  {
    campo: 'identificacionCliente',
    encabezado: 'identificacionCliente',
    ejemplo: '1710034065',
    obligatoria: true,
    alias: ['identificacion', 'cedula', 'documento', 'identificacion cliente'],
  },
  {
    campo: 'rucAseguradora',
    encabezado: 'rucAseguradora',
    ejemplo: '1790000001001',
    obligatoria: true,
    alias: ['ruc', 'ruc aseguradora'],
  },
  {
    campo: 'ramo',
    encabezado: 'ramo',
    ejemplo: 'VIDA',
    obligatoria: true,
    alias: ['ramo seguro', 'ramo de seguro'],
  },
  {
    campo: 'primaTotal',
    encabezado: 'primaTotal',
    ejemplo: '1200.00',
    obligatoria: true,
    alias: ['prima', 'prima total'],
  },
  {
    campo: 'fechaInicio',
    encabezado: 'fechaInicio',
    ejemplo: '01/01/2026',
    obligatoria: true,
    alias: ['fecha inicio', 'inicio', 'desde'],
  },
  {
    campo: 'fechaFin',
    encabezado: 'fechaFin',
    ejemplo: '31/12/2026',
    obligatoria: true,
    alias: ['fecha fin', 'fin', 'hasta'],
  },
  {
    campo: 'numeroCuotas',
    encabezado: 'numeroCuotas',
    ejemplo: '1',
    obligatoria: false,
    alias: ['numero cuotas', 'cuotas', 'nro cuotas'],
  },
  {
    campo: 'cobertura',
    encabezado: 'cobertura',
    ejemplo: 'Cobertura de ejemplo',
    obligatoria: false,
    alias: [],
  },
  {
    campo: 'condiciones',
    encabezado: 'condiciones',
    ejemplo: 'Condiciones de ejemplo',
    obligatoria: false,
    alias: [],
  },
];

/** HU-50 (D2): plantilla de pagos notificados por la aseguradora, en el orden de la hoja. */
export const COLUMNAS_PAGOS_ASEGURADORA: readonly ColumnaImportacion[] = [
  {
    campo: 'identificacionCliente',
    encabezado: 'identificacionCliente',
    ejemplo: '1710034065',
    obligatoria: true,
    alias: ['identificacion', 'cedula', 'ci', 'ruc', 'documento', 'identificacion cliente'],
  },
  {
    campo: 'ramo',
    encabezado: 'ramo',
    ejemplo: 'VIDA',
    obligatoria: true,
    alias: ['ramo seguro', 'ramo de seguro'],
  },
  {
    campo: 'fechaCobro',
    encabezado: 'fechaCobro',
    ejemplo: '15/06/2026',
    obligatoria: true,
    alias: ['fecha cobro', 'fecha de cobro', 'fecha pago', 'fecha de pago', 'fecha'],
  },
  {
    campo: 'monto',
    encabezado: 'monto',
    ejemplo: '100.00',
    obligatoria: true,
    alias: ['valor', 'importe', 'monto cobrado'],
  },
  {
    campo: 'referencia',
    encabezado: 'referencia',
    ejemplo: 'DEB-2026-0001',
    obligatoria: true,
    alias: ['nro referencia', 'numero referencia', 'referencia pago', 'comprobante'],
  },
];

export function columnasDe(tipo: TipoImportacion): readonly ColumnaImportacion[] {
  switch (tipo) {
    case 'CLIENTES':
      return COLUMNAS_CLIENTES;
    case 'POLIZAS':
      return COLUMNAS_POLIZAS;
    case 'PAGOS_ASEGURADORA':
      return COLUMNAS_PAGOS_ASEGURADORA;
  }
}
