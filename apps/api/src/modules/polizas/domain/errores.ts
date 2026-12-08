import { ConflictoError, ReglaNegocioError } from '../../../shared-kernel/domain-error';

/** El número repetido se reporta igual desde la comprobación previa y desde el índice único. */
export function numeroDuplicado(numero: string): ConflictoError {
  return new ConflictoError(`Ya existe una póliza con el número ${numero}`, {
    campo: 'numero',
    motivo: 'NUMERO_DUPLICADO',
  });
}

export function planNoCuadra(suma: string, prima: string): ReglaNegocioError {
  return new ReglaNegocioError(`Las cuotas suman ${suma} y la prima es ${prima} (RN-15)`, {
    campo: 'cuotas',
    motivo: 'PLAN_NO_CUADRA',
    suma,
    prima,
  });
}

export function planFueraDeVigencia(indice: number): ReglaNegocioError {
  return new ReglaNegocioError(`La cuota ${indice + 1} vence fuera de la vigencia de la póliza`, {
    campo: `cuotas.${indice}.fechaVencimiento`,
    motivo: 'PLAN_FUERA_DE_VIGENCIA',
  });
}

export function planConPagosValidados(): ReglaNegocioError {
  return new ReglaNegocioError('El plan no se puede cambiar: la póliza ya tiene pagos validados', {
    motivo: 'PLAN_CON_PAGOS_VALIDADOS',
  });
}

/** La póliza o su plan cambiaron entre la comprobación del caso de uso y la escritura. */
export function polizaModificada(): ConflictoError {
  return new ConflictoError('La póliza cambió mientras se editaba; recargue e intente de nuevo', {
    motivo: 'POLIZA_MODIFICADA',
  });
}

export function polizaNoVigente(mensaje: string): ReglaNegocioError {
  return new ReglaNegocioError(mensaje, { campo: 'estado', motivo: 'POLIZA_NO_VIGENTE' });
}

export function cuotaYaPagada(numero: number): ReglaNegocioError {
  return new ReglaNegocioError(`La cuota ${numero} ya está pagada y no puede reprogramarse`, {
    campo: 'cuotas',
    motivo: 'CUOTA_YA_PAGADA',
  });
}

export function valorMenorAPagado(indice: number, pagado: string): ReglaNegocioError {
  return new ReglaNegocioError(
    `El valor de la cuota no puede ser menor al monto ya pagado (${pagado})`,
    {
      campo: `cuotas.${indice}.valor`,
      motivo: 'VALOR_MENOR_A_PAGADO',
    },
  );
}

export function numeracionReprogramacionInvalida(esperado: number): ReglaNegocioError {
  return new ReglaNegocioError(
    `La reprogramación debe iniciar en la cuota ${esperado} y continuar de forma consecutiva`,
    { campo: 'cuotas', motivo: 'NUMERACION_INVALIDA' },
  );
}

export function cuotaConAplicacionesNoEliminable(numero: number): ReglaNegocioError {
  return new ReglaNegocioError(
    `La cuota ${numero} tiene pagos aplicados y no puede eliminarse al reprogramar`,
    { campo: 'cuotas', motivo: 'CUOTA_CON_APLICACIONES' },
  );
}

export function maximoCuotasExcedido(maximo: number): ReglaNegocioError {
  return new ReglaNegocioError(`El plan total no puede superar las ${maximo} cuotas`, {
    campo: 'cuotas',
    motivo: 'MAXIMO_CUOTAS_EXCEDIDO',
  });
}
