/** A los 90 días la barra de intensidad llega al tope: más atraso ya no cambia la decisión. */
const DIAS_TOPE = 90;
/** DESIGN.md §Estados: un atraso corto es aviso y uno de más de un mes, error. */
const DIAS_AVISO = 30;

export interface UrgenciaAtraso {
  tono: 'aviso' | 'error';
  texto: string;
  /** De 0 a 1, para el ancho de la barra de intensidad. */
  intensidad: number;
}

export function urgenciaAtraso(dias: number): UrgenciaAtraso | null {
  if (dias <= 0) {
    return null;
  }
  return {
    tono: dias > DIAS_AVISO ? 'error' : 'aviso',
    texto: dias === 1 ? '1 día' : `${dias} días`,
    intensidad: Math.min(dias / DIAS_TOPE, 1),
  };
}
