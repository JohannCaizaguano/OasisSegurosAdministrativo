/** HU-65: formato canónico del número de póliza autogenerado (`POL-AAAA-NNNNN`). */
export function formatearNumeroPoliza(anio: number, correlativo: number): string {
  return `POL-${anio}-${String(correlativo).padStart(5, '0')}`;
}
