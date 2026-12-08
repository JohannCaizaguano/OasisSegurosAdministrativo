/** Tareas programadas que el worker ejecuta y que el panel de sistema muestra (HU-56). */
export interface DefinicionTareaSistema {
  nombre: string;
  /** Expresión cron o intervalo legible; solo se muestra. */
  horario: string;
  /** Si el panel puede pedir su ejecución manual; el `nombre` es la clave de la ruta. */
  ejecutable: boolean;
  /** Explicación que viaja en el 409 cuando no admite ejecución manual. */
  motivoNoEjecutable?: string;
}

export const TAREAS_SISTEMA = [
  { nombre: 'vencimiento-cuotas', horario: '5 0 * * *', ejecutable: true },
  { nombre: 'vencimiento-polizas', horario: '5 0 * * *', ejecutable: true },
  { nombre: 'barrido-pendientes', horario: 'cada 30 s', ejecutable: true },
  { nombre: 'saldo-operadora', horario: 'cada 5 min', ejecutable: true },
  {
    nombre: 'recordatorio-cuotas',
    horario: '0 8 * * *',
    // Enviar recordatorios fuera de horario adelantaría correos a los clientes.
    ejecutable: false,
    motivoNoEjecutable: 'Envía correos a los clientes; solo corre en su horario programado.',
  },
] as const satisfies readonly DefinicionTareaSistema[];

export type NombreTareaSistema = (typeof TAREAS_SISTEMA)[number]['nombre'];

export function buscarTareaSistema(nombre: string): (typeof TAREAS_SISTEMA)[number] | undefined {
  return TAREAS_SISTEMA.find((tarea) => tarea.nombre === nombre);
}
