import type { Cuota, RenovarPolizaInput } from '@oasis/shared';

import {
  ConflictoError,
  NoEncontradoError,
  ProhibidoError,
  ReglaNegocioError,
  ValidacionError,
} from '../../../../shared-kernel/domain-error';
import { PlanCuotas } from '../../domain/plan-cuotas';
import type { Poliza } from '../../domain/poliza';
import type { CuotaDelPlan } from '../../domain/plan-cuotas';
import type {
  DatosActualizarPoliza,
  DatosCrearPoliza,
  FiltrosPolizas,
  PaginaPolizas,
  PolizasRepositoryPort,
  RamoResumen,
} from '../ports/polizas.repository.port';

function ramoInvalido(): ReglaNegocioError {
  return new ReglaNegocioError('El ramo seleccionado no está disponible', {
    campo: 'ramoId',
    motivo: 'RAMO_INVALIDO',
  });
}

export class CrearPolizaUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  /** D9/HU-65: valida cliente, aseguradora y ramo; el número se asigna al crear. */
  async ejecutar(datos: DatosCrearPoliza): Promise<Poliza> {
    const cliente = await this.polizas.buscarClienteParaPoliza(datos.clienteId);
    if (!cliente) {
      throw new NoEncontradoError('Cliente', datos.clienteId);
    }
    if (!cliente.activo) {
      throw new ReglaNegocioError('El cliente está inactivo y no admite pólizas nuevas', {
        campo: 'clienteId',
        motivo: 'CLIENTE_INACTIVO',
      });
    }
    if (!(await this.polizas.existeAseguradora(datos.aseguradoraId))) {
      throw new NoEncontradoError('Aseguradora', datos.aseguradoraId);
    }
    if (!(await this.polizas.buscarRamoActivoPorId(datos.ramoId))) {
      throw ramoInvalido();
    }
    return this.polizas.crear(datos);
  }
}

export class ListarPolizasUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  ejecutar(filtros: FiltrosPolizas): Promise<PaginaPolizas> {
    return this.polizas.listar(filtros);
  }
}

export class ListarPolizasDeClienteUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  /** D25: la lista del portal suma la próxima cuota y la vencida en la misma consulta. */
  async ejecutar(
    clienteId: string | null | undefined,
    filtros: Omit<FiltrosPolizas, 'clienteId' | 'conCuotas'>,
  ): Promise<PaginaPolizas> {
    if (!clienteId) {
      throw new ProhibidoError('El usuario no está asociado a un cliente');
    }
    return this.polizas.listar({ ...filtros, clienteId, conCuotas: true });
  }
}

export interface PolizaDelCliente {
  poliza: Poliza;
  cuotas: Cuota[];
}

/** D19: el detalle del portal, con las cuotas; la póliza de otro cliente es un 404. */
export class ObtenerPolizaDeClienteUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  async ejecutar(id: string, clienteId: string | null | undefined): Promise<PolizaDelCliente> {
    if (!clienteId) {
      throw new ProhibidoError('El usuario no está asociado a un cliente');
    }
    const poliza = await this.polizas.buscarPorId(id, { clienteId, conCuotas: true });
    if (!poliza) {
      throw new NoEncontradoError('Póliza', id);
    }
    return { poliza, cuotas: await this.polizas.listarCuotas(id) };
  }
}

export class ObtenerPolizaUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  async ejecutar(id: string): Promise<Poliza> {
    const poliza = await this.polizas.buscarPorId(id);
    if (!poliza) {
      throw new NoEncontradoError('Póliza', id);
    }
    return poliza;
  }
}

export class ActualizarPolizaUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  /** D11: solo pólizas VIGENTES; prima fija con pagos validados; fechas coherentes. */
  async ejecutar(id: string, datos: DatosActualizarPoliza): Promise<Poliza> {
    const existente = await this.polizas.buscarPorId(id);
    if (!existente) {
      throw new NoEncontradoError('Póliza', id);
    }
    if (existente.estado !== 'VIGENTE') {
      throw new ReglaNegocioError('Solo una póliza vigente puede editarse', {
        campo: 'estado',
        motivo: 'POLIZA_NO_VIGENTE',
      });
    }

    // La prima solo viaja si cambia: así el repositorio exige "sin pagos validados" únicamente entonces.
    const { primaTotal, ...resto } = datos;
    const primaCambia =
      primaTotal !== undefined && Number(primaTotal) !== Number(existente.primaTotal);
    if (primaCambia && existente.tienePagosValidados) {
      throw new ReglaNegocioError(
        'La prima no se puede modificar porque la póliza tiene pagos validados',
        { campo: 'primaTotal', motivo: 'PRIMA_CON_PAGOS_VALIDADOS' },
      );
    }

    // Si llega una sola fecha, se compara con la guardada.
    const fechaInicio = datos.fechaInicio ?? existente.fechaInicio;
    const fechaFin = datos.fechaFin ?? existente.fechaFin;
    if (fechaFin <= fechaInicio) {
      throw new ValidacionError('La fecha de fin debe ser posterior a la de inicio', [
        { path: ['fechaFin'], message: 'La fecha de fin debe ser posterior a la de inicio' },
      ]);
    }

    // Mismo orden que al crear (D9). Solo se valida lo que cambia: un ramo o una aseguradora
    // retirados del catálogo no deben impedir editar otros campos de una póliza vieja.
    if (
      datos.aseguradoraId !== undefined &&
      datos.aseguradoraId !== existente.aseguradoraId &&
      !(await this.polizas.existeAseguradora(datos.aseguradoraId))
    ) {
      throw new NoEncontradoError('Aseguradora', datos.aseguradoraId);
    }
    if (
      datos.ramoId !== undefined &&
      datos.ramoId !== existente.ramoId &&
      !(await this.polizas.buscarRamoActivoPorId(datos.ramoId))
    ) {
      throw ramoInvalido();
    }

    const cambios = primaCambia ? { ...resto, primaTotal } : resto;
    const cuotas = await this.planAjustado(existente, cambios);
    return cuotas
      ? this.polizas.actualizar(id, cambios, cuotas)
      : this.polizas.actualizar(id, cambios);
  }

  /** D13: el plan sigue a la prima y a la vigencia nuevas; `undefined` si no cambian. */
  private async planAjustado(
    existente: Poliza,
    cambios: DatosActualizarPoliza,
  ): Promise<CuotaDelPlan[] | undefined> {
    const { primaTotal, fechaInicio, fechaFin } = cambios;
    if (primaTotal === undefined && fechaInicio === undefined && fechaFin === undefined) {
      return undefined;
    }
    const poliza = {
      primaTotal: primaTotal ?? existente.primaTotal,
      fechaInicio: fechaInicio ?? existente.fechaInicio,
      fechaFin: fechaFin ?? existente.fechaFin,
    };
    const actual = PlanCuotas.de(await this.polizas.listarCuotas(existente.id));
    if (actual.cuotas.length === 0) {
      return undefined;
    }
    const plan =
      primaTotal !== undefined || actual.cuotas.length === 1
        ? actual.recalcularParaPrima(poliza.primaTotal, poliza.fechaInicio)
        : actual;
    plan.validarContra(poliza);
    return [...plan.cuotas];
  }
}

export class CambiarEstadoPolizaUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  /** D12: VIGENTE → VENCIDA o CANCELADA; ambos terminales. */
  async ejecutar(id: string, estado: 'VENCIDA' | 'CANCELADA'): Promise<Poliza> {
    const poliza = await this.polizas.buscarPorId(id);
    if (!poliza) {
      throw new NoEncontradoError('Póliza', id);
    }
    if (poliza.estado !== 'VIGENTE') {
      throw new ReglaNegocioError('Solo una póliza vigente puede cambiar de estado', {
        campo: 'estado',
        motivo: 'POLIZA_NO_VIGENTE',
      });
    }
    return this.polizas.cambiarEstado(id, estado);
  }
}

export class RenovarPolizaUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  /** HU-68: crea una póliza VIGENTE nueva vinculada 1:1 con una póliza VIGENTE o VENCIDA. */
  async ejecutar(id: string, datos: RenovarPolizaInput): Promise<Poliza> {
    const original = await this.polizas.buscarPorId(id);
    if (!original) {
      throw new NoEncontradoError('Póliza', id);
    }
    if (original.estado === 'CANCELADA') {
      throw new ReglaNegocioError('Una póliza cancelada no puede renovarse', {
        campo: 'estado',
        motivo: 'POLIZA_NO_RENOVABLE',
      });
    }
    if (original.renovacion !== null) {
      throw new ConflictoError('Esta póliza ya fue renovada', {
        campo: 'polizaId',
        motivo: 'POLIZA_YA_RENOVADA',
      });
    }

    const cliente = await this.polizas.buscarClienteParaPoliza(original.clienteId);
    if (!cliente || !cliente.activo) {
      throw new ReglaNegocioError('El cliente está inactivo y no admite renovaciones', {
        campo: 'clienteId',
        motivo: 'CLIENTE_INACTIVO',
      });
    }

    const aseguradora = await this.polizas.buscarAseguradoraParaPoliza(original.aseguradoraId);
    if (!aseguradora || !aseguradora.activo) {
      throw new ReglaNegocioError('La aseguradora está inactiva y no admite renovaciones', {
        campo: 'aseguradoraId',
        motivo: 'ASEGURADORA_INACTIVA',
      });
    }

    return this.polizas.crear({
      clienteId: original.clienteId,
      aseguradoraId: original.aseguradoraId,
      ramoId: original.ramoId,
      primaTotal: datos.primaTotal,
      fechaInicio: datos.fechaInicio,
      fechaFin: datos.fechaFin,
      cobertura: datos.cobertura ?? original.cobertura ?? undefined,
      condiciones: datos.condiciones ?? original.condiciones ?? undefined,
      bienAsegurado: datos.bienAsegurado ?? original.bienAsegurado ?? undefined,
      beneficiarios: datos.beneficiarios ?? original.beneficiarios ?? undefined,
      deducible: datos.deducible ?? original.deducible ?? undefined,
      polizaAnteriorId: original.id,
    });
  }
}

export class ListarRamosUseCase {
  constructor(private readonly polizas: PolizasRepositoryPort) {}

  ejecutar(): Promise<RamoResumen[]> {
    return this.polizas.listarRamosActivos();
  }
}
