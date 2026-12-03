import { z } from 'zod';

/** HU-33 (D4): cuerpo de `POST /politica/aceptar`; el API exige además la versión vigente. */
export const aceptarPoliticaSchema = z.object({
  version: z.string().trim().min(1, 'La versión de la política es obligatoria').max(20),
});
export type AceptarPoliticaInput = z.infer<typeof aceptarPoliticaSchema>;
