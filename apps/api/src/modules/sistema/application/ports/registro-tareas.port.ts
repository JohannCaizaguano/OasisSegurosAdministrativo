export const REGISTRO_TAREAS = Symbol('RegistroTareasPort');

export type EstadoEjecucionTarea = 'OK' | 'ERROR';

export interface ResultadoEjecucionTarea {
  estado: EstadoEjecucionTarea;
  detalle: string | null;
  duracionMs: number | null;
}

export interface TareaEjecutada extends ResultadoEjecucionTarea {
  ejecutadaEn: string;
}

/**
 * Última ejecución de cada tarea y la cola de ejecuciones manuales (HU-56). El worker escribe;
 * el API lee y solicita.
 */
export interface RegistroTareasPort {
  registrar(nombre: string, resultado: ResultadoEjecucionTarea): Promise<void>;
  leerUltimas(): Promise<Record<string, TareaEjecutada>>;
  solicitarEjecucion(nombre: string): Promise<void>;
  /** Consumo atómico: cada solicitud se ejecuta una sola vez. */
  tomarSolicitudes(cantidad: number): Promise<string[]>;
  registrarLatido(): Promise<void>;
  leerLatido(): Promise<string | null>;
}
