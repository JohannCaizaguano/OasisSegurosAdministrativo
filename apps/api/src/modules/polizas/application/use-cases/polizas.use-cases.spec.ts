import { Poliza } from '../../domain/poliza';
import type { PolizasRepositoryPort } from '../ports/polizas.repository.port';
import {
  ActualizarPolizaUseCase,
  CambiarEstadoPolizaUseCase,
  CrearPolizaUseCase,
  ListarPolizasUseCase,
  RenovarPolizaUseCase,
} from './polizas.use-cases';

const POLIZA_ID = '11111111-1111-1111-1111-111111111111';
const CLIENTE_ID = '22222222-2222-2222-2222-222222222222';
const ASEGURADORA_ID = '33333333-3333-3333-3333-333333333333';
const RAMO_ID = '44444444-4444-4444-4444-444444444444';

const DATOS_CREAR = {
  clienteId: CLIENTE_ID,
  aseguradoraId: ASEGURADORA_ID,
  ramoId: RAMO_ID,
  primaTotal: '1500.50',
  fechaInicio: '2026-01-01',
  fechaFin: '2026-12-31',
};

function crearPoliza(parcial: Partial<Parameters<typeof Poliza.reconstituir>[0]> = {}) {
  return Poliza.reconstituir({
    id: POLIZA_ID,
    numero: 'POL-001',
    clienteId: CLIENTE_ID,
    aseguradoraId: ASEGURADORA_ID,
    ramoId: RAMO_ID,
    ramo: 'Vida',
    ramoCodigo: 'VIDA',
    primaTotal: '1500.5',
    saldo: '1500.50',
    fechaInicio: '2026-01-01',
    fechaFin: '2026-12-31',
    estado: 'VIGENTE',
    cobertura: null,
    condiciones: null,
    tienePagosValidados: false,
    enMora: false,
    createdAt: '2026-10-01T12:00:00.000Z',
    updatedAt: '2026-10-01T12:00:00.000Z',
    ...parcial,
  });
}

function cuota(numero: number, valor: string, fechaVencimiento: string) {
  return {
    id: `c${numero}`,
    numero,
    valor,
    valorPagado: '0.00',
    fechaVencimiento,
    estado: 'PENDIENTE' as const,
    aplicaciones: [],
  };
}

function crearDobles(poliza: Poliza | null = crearPoliza()) {
  const polizas: PolizasRepositoryPort = {
    crear: jest.fn().mockResolvedValue(poliza),
    listar: jest.fn(),
    buscarPorId: jest.fn().mockResolvedValue(poliza),
    actualizar: jest.fn().mockResolvedValue(poliza),
    buscarClienteParaPoliza: jest.fn().mockResolvedValue({ activo: true }),
    buscarAseguradoraParaPoliza: jest.fn().mockResolvedValue({ activo: true }),
    existeAseguradora: jest.fn().mockResolvedValue(true),
    buscarRamoActivoPorId: jest.fn().mockResolvedValue({
      id: RAMO_ID,
      codigo: 'VIDA',
      nombre: 'Vida',
    }),
    cambiarEstado: jest.fn().mockResolvedValue(poliza),
    listarRamosActivos: jest.fn().mockResolvedValue([]),
    listarRamosCatalogo: jest.fn().mockResolvedValue([]),
    buscarRamoPorId: jest.fn(),
    buscarRamoPorCodigoONombre: jest.fn(),
    crearRamo: jest.fn(),
    actualizarRamo: jest.fn(),
    listarCuotas: jest.fn().mockResolvedValue([cuota(1, '1500.50', '2026-01-01')]),
    reemplazarCuotas: jest.fn(),
    reprogramarCuotas: jest.fn(),
    listarCartera: jest.fn(),
    marcarCuotasVencidas: jest.fn(),
    marcarPolizasVencidas: jest.fn(),
    listarCuotasPorVencerEnFecha: jest.fn(),
    crearDocumento: jest.fn(),
    listarDocumentosActivos: jest.fn().mockResolvedValue([]),
    buscarDocumentoActivo: jest.fn(),
    desactivarDocumento: jest.fn(),
    existeCuota: jest.fn(),
    listarGestionesCobranza: jest.fn(),
    crearGestionCobranza: jest.fn(),
  };
  return { polizas };
}

describe('CrearPolizaUseCase', () => {
  it('404 si el cliente no existe y no sigue validando', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.buscarClienteParaPoliza).mockResolvedValue(null);
    const caso = new CrearPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(DATOS_CREAR)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
    expect(deps.polizas.existeAseguradora).not.toHaveBeenCalled();
    expect(deps.polizas.crear).not.toHaveBeenCalled();
  });

  it('422 CLIENTE_INACTIVO si el cliente está inactivo, antes que la aseguradora (D9)', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.buscarClienteParaPoliza).mockResolvedValue({ activo: false });
    const caso = new CrearPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(DATOS_CREAR)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'clienteId', motivo: 'CLIENTE_INACTIVO' },
    });
    expect(deps.polizas.existeAseguradora).not.toHaveBeenCalled();
  });

  it('404 si la aseguradora no existe, antes que el ramo (D9)', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.existeAseguradora).mockResolvedValue(false);
    const caso = new CrearPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(DATOS_CREAR)).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
    expect(deps.polizas.buscarRamoActivoPorId).not.toHaveBeenCalled();
    expect(deps.polizas.crear).not.toHaveBeenCalled();
  });

  it('422 RAMO_INVALIDO si el ramo no está activo (D9)', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.buscarRamoActivoPorId).mockResolvedValue(null);
    const caso = new CrearPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(DATOS_CREAR)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'ramoId', motivo: 'RAMO_INVALIDO' },
    });
    expect(deps.polizas.crear).not.toHaveBeenCalled();
  });

  it('crea la póliza con los datos validados, sin número ni estado (nace VIGENTE con correlativo automático)', async () => {
    const deps = crearDobles();
    const caso = new CrearPolizaUseCase(deps.polizas);

    await caso.ejecutar(DATOS_CREAR);

    expect(deps.polizas.crear).toHaveBeenCalledWith(DATOS_CREAR);
  });
});

describe('ActualizarPolizaUseCase', () => {
  it('404 si la póliza no existe', async () => {
    const deps = crearDobles(null);
    const caso = new ActualizarPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, { cobertura: 'Nueva' })).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.polizas.actualizar).not.toHaveBeenCalled();
  });

  it('422 POLIZA_NO_VIGENTE si la póliza no está vigente (D11)', async () => {
    const deps = crearDobles(crearPoliza({ estado: 'VENCIDA' }));
    const caso = new ActualizarPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, { cobertura: 'Nueva' })).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'estado', motivo: 'POLIZA_NO_VIGENTE' },
    });
    expect(deps.polizas.actualizar).not.toHaveBeenCalled();
  });

  it('422 PRIMA_CON_PAGOS_VALIDADOS si cambia la prima con pagos validados (D11)', async () => {
    const deps = crearDobles(crearPoliza({ tienePagosValidados: true }));
    const caso = new ActualizarPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, { primaTotal: '2000.00' })).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'primaTotal', motivo: 'PRIMA_CON_PAGOS_VALIDADOS' },
    });
    expect(deps.polizas.actualizar).not.toHaveBeenCalled();
  });

  it('acepta la misma prima con pagos validados (D11)', async () => {
    const deps = crearDobles(crearPoliza({ tienePagosValidados: true }));
    const caso = new ActualizarPolizaUseCase(deps.polizas);

    await caso.ejecutar(POLIZA_ID, { primaTotal: '1500.50' });

    expect(deps.polizas.actualizar).toHaveBeenCalledWith(POLIZA_ID, {});
  });

  it('no revalida el ramo ni la aseguradora si no cambian (catálogo con retiros)', async () => {
    const poliza = crearPoliza();
    const deps = crearDobles(poliza);
    jest.mocked(deps.polizas.buscarRamoActivoPorId).mockResolvedValue(null);
    jest.mocked(deps.polizas.existeAseguradora).mockResolvedValue(false);
    const caso = new ActualizarPolizaUseCase(deps.polizas);

    await caso.ejecutar(POLIZA_ID, {
      ramoId: poliza.ramoId,
      aseguradoraId: poliza.aseguradoraId,
      fechaFin: '2027-06-30',
    });

    expect(deps.polizas.actualizar).toHaveBeenCalled();
  });

  it('422 VALIDACION si la fecha final resultante no es posterior a la inicial (D11)', async () => {
    const deps = crearDobles();
    const caso = new ActualizarPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, { fechaFin: '2025-12-31' })).rejects.toMatchObject({
      codigo: 'VALIDACION',
      detalles: [{ path: ['fechaFin'] }],
    });
    expect(deps.polizas.actualizar).not.toHaveBeenCalled();
  });

  it('404 si la aseguradora nueva no existe, antes de escribir (D11)', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.existeAseguradora).mockResolvedValue(false);
    const caso = new ActualizarPolizaUseCase(deps.polizas);

    await expect(
      caso.ejecutar(POLIZA_ID, { aseguradoraId: '66666666-6666-6666-6666-666666666666' }),
    ).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' });
    expect(deps.polizas.actualizar).not.toHaveBeenCalled();
  });

  it('422 RAMO_INVALIDO si el ramo no está activo (D11)', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.buscarRamoActivoPorId).mockResolvedValue(null);
    const caso = new ActualizarPolizaUseCase(deps.polizas);

    await expect(
      caso.ejecutar(POLIZA_ID, { ramoId: '55555555-5555-5555-5555-555555555555' }),
    ).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'ramoId', motivo: 'RAMO_INVALIDO' },
    });
    expect(deps.polizas.actualizar).not.toHaveBeenCalled();
  });
});

describe('ListarPolizasUseCase', () => {
  it('entrega el filtro de ramo junto con los demás al repositorio', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.listar).mockResolvedValue({ items: [], total: 0 });
    const filtros = {
      ramoId: RAMO_ID,
      clienteId: CLIENTE_ID,
      estado: 'VIGENTE' as const,
      q: 'POL-001',
      orden: 'recientes' as const,
      pagina: 1,
      porPagina: 20,
    };

    await new ListarPolizasUseCase(deps.polizas).ejecutar(filtros);

    expect(deps.polizas.listar).toHaveBeenCalledWith(filtros);
  });
});

describe('CambiarEstadoPolizaUseCase', () => {
  it('404 si la póliza no existe', async () => {
    const deps = crearDobles(null);
    const caso = new CambiarEstadoPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, 'CANCELADA')).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.polizas.cambiarEstado).not.toHaveBeenCalled();
  });

  it('422 POLIZA_NO_VIGENTE si la póliza ya no está vigente (D12)', async () => {
    const deps = crearDobles(crearPoliza({ estado: 'CANCELADA' }));
    const caso = new CambiarEstadoPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, 'VENCIDA')).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'estado', motivo: 'POLIZA_NO_VIGENTE' },
    });
    expect(deps.polizas.cambiarEstado).not.toHaveBeenCalled();
  });

  it('cambia a CANCELADA solo desde VIGENTE (D12)', async () => {
    const deps = crearDobles();
    const caso = new CambiarEstadoPolizaUseCase(deps.polizas);

    await caso.ejecutar(POLIZA_ID, 'CANCELADA');

    expect(deps.polizas.cambiarEstado).toHaveBeenCalledWith(POLIZA_ID, 'CANCELADA');
  });
});

describe('ActualizarPolizaUseCase y el plan de cuotas (D13)', () => {
  const TRES = [
    cuota(1, '500.16', '2026-01-01'),
    cuota(2, '500.16', '2026-02-01'),
    cuota(3, '500.18', '2026-03-01'),
  ];

  it('con plan de una cuota, la cuota toma la prima nueva', async () => {
    const deps = crearDobles();
    await new ActualizarPolizaUseCase(deps.polizas).ejecutar(POLIZA_ID, { primaTotal: '1200.00' });

    expect(deps.polizas.actualizar).toHaveBeenCalledWith(POLIZA_ID, { primaTotal: '1200.00' }, [
      { numero: 1, valor: '1200.00', fechaVencimiento: '2026-01-01' },
    ]);
  });

  it('con plan de 3 cuotas recalcula los valores, conserva las fechas y sigue cuadrando', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.listarCuotas).mockResolvedValue(TRES);
    await new ActualizarPolizaUseCase(deps.polizas).ejecutar(POLIZA_ID, { primaTotal: '1000.00' });

    expect(deps.polizas.actualizar).toHaveBeenCalledWith(POLIZA_ID, { primaTotal: '1000.00' }, [
      { numero: 1, valor: '333.33', fechaVencimiento: '2026-01-01' },
      { numero: 2, valor: '333.33', fechaVencimiento: '2026-02-01' },
      { numero: 3, valor: '333.34', fechaVencimiento: '2026-03-01' },
    ]);
  });

  it('con una cuota, el vencimiento sigue a la nueva fecha de inicio', async () => {
    const deps = crearDobles();
    await new ActualizarPolizaUseCase(deps.polizas).ejecutar(POLIZA_ID, {
      fechaInicio: '2026-02-01',
    });

    expect(deps.polizas.actualizar).toHaveBeenCalledWith(POLIZA_ID, { fechaInicio: '2026-02-01' }, [
      { numero: 1, valor: '1500.50', fechaVencimiento: '2026-02-01' },
    ]);
  });

  it('422 PLAN_FUERA_DE_VIGENCIA si la vigencia nueva deja cuotas fuera', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.listarCuotas).mockResolvedValue(TRES);

    await expect(
      new ActualizarPolizaUseCase(deps.polizas).ejecutar(POLIZA_ID, { fechaFin: '2026-02-15' }),
    ).rejects.toMatchObject({ detalles: { motivo: 'PLAN_FUERA_DE_VIGENCIA' } });
    expect(deps.polizas.actualizar).not.toHaveBeenCalled();
  });

  it('una póliza sin cuotas (datos previos a S4) se edita sin plan que ajustar', async () => {
    const deps = crearDobles();
    jest.mocked(deps.polizas.listarCuotas).mockResolvedValue([]);
    await new ActualizarPolizaUseCase(deps.polizas).ejecutar(POLIZA_ID, { primaTotal: '1200.00' });

    expect(deps.polizas.actualizar).toHaveBeenCalledWith(POLIZA_ID, { primaTotal: '1200.00' });
  });

  it('sin cambios de prima ni de vigencia no toca las cuotas', async () => {
    const deps = crearDobles();
    await new ActualizarPolizaUseCase(deps.polizas).ejecutar(POLIZA_ID, {
      cobertura: 'Cobertura ampliada',
    });

    expect(deps.polizas.listarCuotas).not.toHaveBeenCalled();
    expect(deps.polizas.actualizar).toHaveBeenCalledWith(POLIZA_ID, {
      cobertura: 'Cobertura ampliada',
    });
  });
});

describe('Cobertura y condiciones (HU-51, D17)', () => {
  it('crea la póliza con cobertura y condiciones', async () => {
    const deps = crearDobles();
    const datos = { ...DATOS_CREAR, cobertura: 'Todo riesgo', condiciones: 'Deducible 10 %' };

    await new CrearPolizaUseCase(deps.polizas).ejecutar(datos);

    expect(deps.polizas.crear).toHaveBeenCalledWith(datos);
  });

  it('edita cobertura y borra condiciones con null, sin tocar el plan de cuotas', async () => {
    const deps = crearDobles(crearPoliza({ tienePagosValidados: true }));

    await new ActualizarPolizaUseCase(deps.polizas).ejecutar(POLIZA_ID, {
      cobertura: 'Pérdida total',
      condiciones: null,
    });

    expect(deps.polizas.actualizar).toHaveBeenCalledWith(POLIZA_ID, {
      cobertura: 'Pérdida total',
      condiciones: null,
    });
    expect(deps.polizas.listarCuotas).not.toHaveBeenCalled();
  });
});

describe('Bien asegurado, beneficiarios y deducible (HU-69)', () => {
  it('crea la póliza con bienAsegurado, beneficiarios y deducible', async () => {
    const deps = crearDobles();
    const datos = {
      ...DATOS_CREAR,
      bienAsegurado: 'Toyota Corolla 2024 placa PBA-1234',
      beneficiarios: 'María Pérez (100 %)',
      deducible: '10 % mínimo USD 250',
    };

    await new CrearPolizaUseCase(deps.polizas).ejecutar(datos);

    expect(deps.polizas.crear).toHaveBeenCalledWith(datos);
  });

  it('actualiza bienAsegurado y limpia deducible con null sin tocar cuotas', async () => {
    const deps = crearDobles(crearPoliza({ tienePagosValidados: true }));

    await new ActualizarPolizaUseCase(deps.polizas).ejecutar(POLIZA_ID, {
      bienAsegurado: 'Departamento Quito Norte',
      beneficiarios: 'Herederos legales',
      deducible: null,
    });

    expect(deps.polizas.actualizar).toHaveBeenCalledWith(POLIZA_ID, {
      bienAsegurado: 'Departamento Quito Norte',
      beneficiarios: 'Herederos legales',
      deducible: null,
    });
    expect(deps.polizas.listarCuotas).not.toHaveBeenCalled();
  });
});

describe('RenovarPolizaUseCase (HU-68)', () => {
  const DATOS_RENOVAR = {
    primaTotal: '1800.00',
    fechaInicio: '2027-01-01',
    fechaFin: '2027-12-31',
  };

  it('404 si la póliza original no existe', async () => {
    const deps = crearDobles(null);
    const caso = new RenovarPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, DATOS_RENOVAR)).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
    });
    expect(deps.polizas.crear).not.toHaveBeenCalled();
  });

  it('422 POLIZA_NO_RENOVABLE si la póliza está CANCELADA', async () => {
    const deps = crearDobles(crearPoliza({ estado: 'CANCELADA' }));
    const caso = new RenovarPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, DATOS_RENOVAR)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'estado', motivo: 'POLIZA_NO_RENOVABLE' },
    });
    expect(deps.polizas.crear).not.toHaveBeenCalled();
  });

  it('409 POLIZA_YA_RENOVADA si ya tiene una renovación asociada', async () => {
    const deps = crearDobles(
      crearPoliza({
        estado: 'VENCIDA',
        renovacion: { id: '99999999-9999-9999-9999-999999999999', numero: 'POL-2027-00001' },
      }),
    );
    const caso = new RenovarPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, DATOS_RENOVAR)).rejects.toMatchObject({
      codigo: 'CONFLICTO',
      detalles: { campo: 'polizaId', motivo: 'POLIZA_YA_RENOVADA' },
    });
    expect(deps.polizas.crear).not.toHaveBeenCalled();
  });

  it('422 CLIENTE_INACTIVO si el cliente fue desactivado', async () => {
    const deps = crearDobles(crearPoliza({ estado: 'VENCIDA' }));
    jest.mocked(deps.polizas.buscarClienteParaPoliza).mockResolvedValue({ activo: false });
    const caso = new RenovarPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, DATOS_RENOVAR)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'clienteId', motivo: 'CLIENTE_INACTIVO' },
    });
    expect(deps.polizas.crear).not.toHaveBeenCalled();
  });

  it('422 ASEGURADORA_INACTIVA si la aseguradora fue desactivada', async () => {
    const deps = crearDobles(crearPoliza({ estado: 'VIGENTE' }));
    jest.mocked(deps.polizas.buscarAseguradoraParaPoliza).mockResolvedValue({ activo: false });
    const caso = new RenovarPolizaUseCase(deps.polizas);

    await expect(caso.ejecutar(POLIZA_ID, DATOS_RENOVAR)).rejects.toMatchObject({
      codigo: 'REGLA_NEGOCIO',
      detalles: { campo: 'aseguradoraId', motivo: 'ASEGURADORA_INACTIVA' },
    });
    expect(deps.polizas.crear).not.toHaveBeenCalled();
  });

  it('renueva una póliza VENCIDA copiando datos por defecto, sobrescribiendo los enviados y enlazando polizaAnteriorId', async () => {
    const original = crearPoliza({
      estado: 'VENCIDA',
      cobertura: 'Cobertura original',
      condiciones: 'Condiciones originales',
      bienAsegurado: 'Toyota Corolla 2024',
      beneficiarios: 'Ana Pérez',
      deducible: 'USD 250',
    });
    const renovada = crearPoliza({
      id: '99999999-9999-9999-9999-999999999999',
      numero: 'POL-2027-00001',
      estado: 'VIGENTE',
      primaTotal: '1800.00',
      polizaAnterior: { id: POLIZA_ID, numero: 'POL-001' },
      renovacion: null,
    });
    const deps = crearDobles(original);
    jest.mocked(deps.polizas.crear).mockResolvedValue(renovada);
    const caso = new RenovarPolizaUseCase(deps.polizas);

    const resultado = await caso.ejecutar(POLIZA_ID, {
      ...DATOS_RENOVAR,
      cobertura: 'Cobertura ampliada 2027',
    });

    expect(deps.polizas.crear).toHaveBeenCalledWith({
      clienteId: CLIENTE_ID,
      aseguradoraId: ASEGURADORA_ID,
      ramoId: RAMO_ID,
      primaTotal: '1800.00',
      fechaInicio: '2027-01-01',
      fechaFin: '2027-12-31',
      cobertura: 'Cobertura ampliada 2027',
      condiciones: 'Condiciones originales',
      bienAsegurado: 'Toyota Corolla 2024',
      beneficiarios: 'Ana Pérez',
      deducible: 'USD 250',
      polizaAnteriorId: POLIZA_ID,
    });
    expect(resultado.polizaAnterior).toEqual({ id: POLIZA_ID, numero: 'POL-001' });
  });
});
