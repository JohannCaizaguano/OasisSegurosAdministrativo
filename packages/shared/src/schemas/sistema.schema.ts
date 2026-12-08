import { z } from 'zod';

export const ESTADOS_SERVICIO_SISTEMA = ['OK', 'DEGRADADO', 'CAIDO'] as const;
export type EstadoServicioSistema = (typeof ESTADOS_SERVICIO_SISTEMA)[number];
export const estadoServicioSistemaSchema = z.enum(ESTADOS_SERVICIO_SISTEMA);

export const estadoServicioSchema = z.object({
  nombre: z.string().min(1),
  estado: estadoServicioSistemaSchema,
  latenciaMs: z.number().int().nonnegative().nullable(),
  detalle: z.string().nullish(),
});
export type EstadoServicio = z.infer<typeof estadoServicioSchema>;

export const ESTADOS_TAREA_SISTEMA = ['OK', 'ERROR', 'SIN_EJECUCION'] as const;
export type EstadoTareaSistema = (typeof ESTADOS_TAREA_SISTEMA)[number];
export const estadoTareaSistemaSchema = z.enum(ESTADOS_TAREA_SISTEMA);

export const estadoTareaSchema = z.object({
  nombre: z.string().min(1),
  horario: z.string().min(1),
  ultimaEjecucionEn: z.iso.datetime({ offset: true }).nullable(),
  estado: estadoTareaSistemaSchema,
  ejecutable: z.boolean(),
  motivoNoEjecutable: z.string().nullable(),
  detalle: z.string().nullish(),
});
export type EstadoTarea = z.infer<typeof estadoTareaSchema>;

export const estadoSistemaRespuestaSchema = z.object({
  servicios: z.array(estadoServicioSchema),
  tareas: z.array(estadoTareaSchema),
});
export type EstadoSistemaRespuesta = z.infer<typeof estadoSistemaRespuestaSchema>;
