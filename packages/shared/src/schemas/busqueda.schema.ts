import { z } from 'zod';

export const busquedaGlobalQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1, 'Ingrese un término de búsqueda')
    .max(100, 'La búsqueda no puede superar los 100 caracteres'),
});
export type BusquedaGlobalQuery = z.infer<typeof busquedaGlobalQuerySchema>;

export const resultadoBusquedaGlobalSchema = z.object({
  id: z.uuid(),
  titulo: z.string(),
  subtitulo: z.string(),
  ruta: z.string(),
});
export type ResultadoBusquedaGlobal = z.infer<typeof resultadoBusquedaGlobalSchema>;

export const busquedaGlobalRespuestaSchema = z.object({
  clientes: z.array(resultadoBusquedaGlobalSchema),
  polizas: z.array(resultadoBusquedaGlobalSchema),
  recibos: z.array(resultadoBusquedaGlobalSchema),
});
export type BusquedaGlobalRespuesta = z.infer<typeof busquedaGlobalRespuestaSchema>;
