/**
 * Lo mínimo del logger que necesitan los casos de uso. Sin importar Pino ni Nest: el módulo que
 * compone pasa `PinoLogger`, que encaja por estructura.
 */
export interface RegistroAplicacion {
  info(datos: Record<string, unknown>, mensaje: string): void;
  warn(datos: Record<string, unknown>, mensaje: string): void;
  error(datos: Record<string, unknown>, mensaje: string): void;
}
