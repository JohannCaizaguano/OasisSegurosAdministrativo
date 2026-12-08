import { describe, expect, expectTypeOf, it } from 'vitest';

import {
  ACCIONES_AUDITORIA,
  estadoTareaSchema,
  listarBitacoraQuerySchema,
  listarRecibosQuerySchema,
  miPagoDetalleSchema,
  pagoClienteSchema,
  pagoSchema,
} from '@oasis/shared';

const ID = '7b1e3c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d';
const FECHA_ISO = '2026-10-05T12:00:00.000Z';

describe('estadoTareaSchema: tareas ejecutables (HU-56, m1) y estados cerrados (m3)', () => {
  const tarea = {
    nombre: 'vencimiento-cuotas',
    horario: '5 0 * * *',
    ultimaEjecucionEn: FECHA_ISO,
    estado: 'OK',
    ejecutable: true,
    motivoNoEjecutable: null,
    detalle: null,
  };

  it('acepta solo OK, ERROR y SIN_EJECUCION', () => {
    for (const estado of ['OK', 'ERROR', 'SIN_EJECUCION']) {
      expect(estadoTareaSchema.safeParse({ ...tarea, estado }).success).toBe(true);
    }

    const invalido = estadoTareaSchema.safeParse({ ...tarea, estado: 'PENDIENTE' });
    expect(invalido.success).toBe(false);
    expect(invalido.error?.issues[0]?.path).toEqual(['estado']);
  });

  it('exige ejecutable y motivoNoEjecutable, y permite marcar la tarea como no ejecutable', () => {
    expect(estadoTareaSchema.safeParse(tarea).success).toBe(true);

    expect(estadoTareaSchema.safeParse({ ...tarea, ejecutable: undefined }).success).toBe(false);
    expect(estadoTareaSchema.safeParse({ ...tarea, motivoNoEjecutable: undefined }).success).toBe(
      false,
    );

    const noEjecutable = estadoTareaSchema.safeParse({
      ...tarea,
      ejecutable: false,
      motivoNoEjecutable: 'Envía correos a los clientes; solo corre en su horario programado.',
    });
    expect(noEjecutable.success && noEjecutable.data.ejecutable).toBe(false);
    expect(noEjecutable.success && noEjecutable.data.motivoNoEjecutable).toBe(
      'Envía correos a los clientes; solo corre en su horario programado.',
    );
  });
});

describe('listarRecibosQuerySchema: «En proceso» con dos estados (I-4)', () => {
  it('parsea el query string separado por comas', () => {
    const resultado = listarRecibosQuerySchema.safeParse({
      estados: 'ENVIADO,PENDIENTE_ANCLAJE',
    });
    expect(resultado.success && resultado.data.estados).toEqual(['ENVIADO', 'PENDIENTE_ANCLAJE']);
  });

  it('acepta un solo estado y descarta los huecos entre comas', () => {
    const unico = listarRecibosQuerySchema.safeParse({ estados: 'ENVIADO' });
    expect(unico.success && unico.data.estados).toEqual(['ENVIADO']);

    const conHuecos = listarRecibosQuerySchema.safeParse({
      estados: ' ENVIADO , ,PENDIENTE_ANCLAJE,',
    });
    expect(conHuecos.success && conHuecos.data.estados).toEqual(['ENVIADO', 'PENDIENTE_ANCLAJE']);
  });

  it('un valor vacío no filtra, y un estado desconocido falla en su campo', () => {
    const vacio = listarRecibosQuerySchema.safeParse({ estados: '' });
    expect(vacio.success && vacio.data.estados).toBeUndefined();
    expect(listarRecibosQuerySchema.safeParse({}).success).toBe(true);

    const invalido = listarRecibosQuerySchema.safeParse({ estados: 'ENVIADO,OTRO' });
    expect(invalido.success).toBe(false);
    expect(invalido.error?.issues[0]?.path[0]).toBe('estados');
  });

  it('conserva el filtro de un solo estado', () => {
    const resultado = listarRecibosQuerySchema.safeParse({ estado: 'ENVIADO', pageSize: '5' });
    expect(resultado.success && resultado.data.estado).toBe('ENVIADO');
    expect(resultado.success && resultado.data.pageSize).toBe(5);
  });
});

describe('acción de auditoría de la ejecución manual (HU-56, m4)', () => {
  it('EJECUTAR es la última acción válida y el filtro de la bitácora la acepta', () => {
    expect(ACCIONES_AUDITORIA).toContain('EJECUTAR');
    expect(ACCIONES_AUDITORIA.at(-1)).toBe('EJECUTAR');
    expect(listarBitacoraQuerySchema.safeParse({ accion: 'EJECUTAR' }).success).toBe(true);
  });
});

describe('pagoClienteSchema no expone la nota interna (m13)', () => {
  const pago = {
    id: ID,
    polizaId: ID,
    numeroPoliza: 'POL-2026-00001',
    monto: '120.00',
    fechaPago: '2026-11-03',
    metodo: 'TRANSFERENCIA',
    referencia: 'T-1',
    estado: 'VALIDADO',
    createdAt: '2026-11-03T10:00:00.000Z',
    updatedAt: '2026-11-03T10:00:00.000Z',
  };

  it('pagoSchema conserva la nota para el personal', () => {
    const resultado = pagoSchema.safeParse({ ...pago, nota: 'Nota interna del operador' });
    expect(resultado.success && resultado.data.nota).toBe('Nota interna del operador');
  });

  it('pagoClienteSchema y miPagoDetalleSchema omiten la nota aunque venga en la respuesta', () => {
    expect('nota' in pagoClienteSchema.shape).toBe(false);
    expect('nota' in miPagoDetalleSchema.shape).toBe(false);

    const resultado = pagoClienteSchema.safeParse({
      ...pago,
      nota: 'Nota interna del operador',
      recibo: null,
    });
    expect(resultado.success).toBe(true);
    if (!resultado.success) return;

    expect(resultado.data).not.toHaveProperty('nota');
    expectTypeOf(resultado.data).not.toHaveProperty('nota');
  });
});
