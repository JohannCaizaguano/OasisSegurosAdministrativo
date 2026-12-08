import { describe, expect, expectTypeOf, it } from 'vitest';

import {
  actualizarPagoSchema,
  aseguradoraDetalleSchema,
  aseguradoraSchema,
  busquedaGlobalQuerySchema,
  busquedaGlobalRespuestaSchema,
  carteraVencidaQuerySchema,
  carteraVencidaRespuestaSchema,
  conciliacionAseguradoraQuerySchema,
  conciliacionAseguradoraRespuestaSchema,
  crearGestionCobranzaSchema,
  crearMiSolicitudClienteSchema,
  DatosPlantilla,
  estadoServicioSchema,
  estadoSistemaRespuestaSchema,
  estadoTareaSchema,
  gestionCobranzaSchema,
  importacionResumenSchema,
  indicadoresPersonalQuerySchema,
  listarAseguradorasQuerySchema,
  listarCarteraQuerySchema,
  listarImportacionesQuerySchema,
  listarRecibosQuerySchema,
  listarSolicitudesTitularQuerySchema,
  listarSolicitudesTitularRespuestaSchema,
  ORDENES_CARTERA,
  pagoDetalleSchema,
  pagoSchema,
  PLANTILLAS_CORREO,
  reenviarCorreoReciboRespuestaSchema,
  reportarPagoClienteSchema,
  solicitudTitularSchema,
} from '@oasis/shared';

const ID = '7b1e3c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d';
const FECHA_ISO = '2026-10-05T12:00:00.000Z';

describe('Ola I3: pagos y recibos', () => {
  it('HU-72: actualizarPagoSchema acepta campos parciales válidos y rechaza objeto vacío o monto <= 0', () => {
    expect(actualizarPagoSchema.safeParse({ monto: '150.25' }).success).toBe(true);
    expect(
      actualizarPagoSchema.safeParse({
        fechaPago: '2026-01-15',
        metodoPagoId: ID,
        referencia: '  REF-123  ',
        nota: 'Corrección de referencia',
      }).success,
    ).toBe(true);

    const vacio = actualizarPagoSchema.safeParse({});
    expect(vacio.success).toBe(false);

    const montoCero = actualizarPagoSchema.safeParse({ monto: '0' });
    expect(montoCero.success).toBe(false);

    const fechaFutura = actualizarPagoSchema.safeParse({ fechaPago: '2099-12-31' });
    expect(fechaFutura.success).toBe(false);

    const refVacia = actualizarPagoSchema.safeParse({ referencia: '   ' });
    expect(refVacia.success).toBe(false);
  });

  it('HU-17: reportarPagoClienteSchema valida los datos del reporte del cliente', () => {
    const ok = reportarPagoClienteSchema.safeParse({
      polizaId: ID,
      monto: '250.00',
      fechaPago: '2026-02-01',
      metodoPagoId: ID,
      referencia: 'TRF-9988',
      nota: 'Comprobante bancario',
    });
    expect(ok.success).toBe(true);

    expect(
      reportarPagoClienteSchema.safeParse({
        polizaId: 'no-uuid',
        monto: '250.00',
        fechaPago: '2026-02-01',
        metodoPagoId: ID,
        referencia: 'TRF-9988',
      }).success,
    ).toBe(false);

    expect(
      reportarPagoClienteSchema.safeParse({
        polizaId: ID,
        monto: '0.00',
        fechaPago: '2026-02-01',
        metodoPagoId: ID,
        referencia: 'TRF-9988',
      }).success,
    ).toBe(false);
  });

  it('HU-17: pagoSchema y pagoDetalleSchema aceptan comprobanteNombre y tieneComprobante opcionales', () => {
    const pagoBase = {
      id: ID,
      polizaId: ID,
      monto: '100.00',
      fechaPago: '2026-02-01',
      metodo: 'TRANSFERENCIA' as const,
      referencia: 'TRF-1',
      estado: 'REGISTRADO' as const,
      createdAt: FECHA_ISO,
      updatedAt: FECHA_ISO,
    };

    expect(pagoSchema.safeParse(pagoBase).success).toBe(true);
    const conComprobante = pagoSchema.safeParse({
      ...pagoBase,
      comprobanteNombre: 'comprobante.pdf',
      tieneComprobante: true,
    });
    expect(conComprobante.success).toBe(true);
    if (conComprobante.success) {
      expect(conComprobante.data.comprobanteNombre).toBe('comprobante.pdf');
      expect(conComprobante.data.tieneComprobante).toBe(true);
    }

    const detalle = pagoDetalleSchema.safeParse({
      ...pagoBase,
      comprobanteNombre: null,
      tieneComprobante: false,
      aplicaciones: [],
      recibo: null,
    });
    expect(detalle.success).toBe(true);
    if (detalle.success) {
      expect(detalle.data.comprobanteNombre).toBeNull();
      expect(detalle.data.tieneComprobante).toBe(false);
    }
  });

  it('HU-73: listarRecibosQuerySchema admite q, polizaId, desde y hasta y valida rango de fechas', () => {
    const ok = listarRecibosQuerySchema.safeParse({
      q: 'RC-1234',
      polizaId: ID,
      desde: '2026-01-01',
      hasta: '2026-01-31',
    });
    expect(ok.success).toBe(true);

    const invertido = listarRecibosQuerySchema.safeParse({
      desde: '2026-02-01',
      hasta: '2026-01-01',
    });
    expect(invertido.success).toBe(false);
    if (!invertido.success) {
      expect(invertido.error.issues[0]?.path).toEqual(['hasta']);
    }
  });

  it('HU-74: reenviarCorreoReciboRespuestaSchema valida correoEnviado booleano', () => {
    expect(reenviarCorreoReciboRespuestaSchema.safeParse({ correoEnviado: true }).success).toBe(
      true,
    );
    expect(reenviarCorreoReciboRespuestaSchema.safeParse({ correoEnviado: 'si' }).success).toBe(
      false,
    );
  });
});

describe('Ola I4: aseguradoras, cartera y reportes', () => {
  const ASEGURADORA_BASE = {
    id: ID,
    nombre: 'Seguros Equinoccial',
    ruc: '1790012345001',
    createdAt: FECHA_ISO,
    updatedAt: FECHA_ISO,
  };

  it('HU-75 y HU-76: aseguradoraSchema, listarAseguradorasQuerySchema y aseguradoraDetalleSchema', () => {
    expect(aseguradoraSchema.safeParse(ASEGURADORA_BASE).success).toBe(true);
    expect(aseguradoraSchema.safeParse({ ...ASEGURADORA_BASE, activo: false }).success).toBe(true);

    const query = listarAseguradorasQuerySchema.safeParse({ incluirInactivas: 'true' });
    expect(query.success).toBe(true);
    if (query.success) {
      expect(query.data.incluirInactivas).toBe(true);
    }

    const detalle = aseguradoraDetalleSchema.safeParse({
      ...ASEGURADORA_BASE,
      activo: true,
      totalPolizas: 12,
      polizasVigentes: 10,
      primaVigenteTotal: '15000.00',
      carteraVencidaTotal: '450.50',
    });
    expect(detalle.success).toBe(true);
  });

  it('HU-86: listarCarteraQuerySchema soporta orden y pageSize hasta 100', () => {
    expect(ORDENES_CARTERA).toEqual([
      'vencimientoAsc',
      'vencimientoDesc',
      'montoDesc',
      'atrasoDesc',
    ]);

    const ok = listarCarteraQuerySchema.safeParse({ orden: 'atrasoDesc', pageSize: '100' });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.orden).toBe('atrasoDesc');
      expect(ok.data.pageSize).toBe(100);
    }

    expect(listarCarteraQuerySchema.safeParse({ orden: 'invalido' }).success).toBe(false);
    expect(listarCarteraQuerySchema.safeParse({ pageSize: '101' }).success).toBe(false);
  });

  it('HU-77: crearGestionCobranzaSchema y gestionCobranzaSchema validan seguimiento de cobranza', () => {
    const porDefecto = crearGestionCobranzaSchema.safeParse({
      nota: 'Se llamó al cliente y confirmó pago el viernes',
      promesaPagoFecha: '2026-05-10',
    });
    expect(porDefecto.success).toBe(true);
    if (porDefecto.success) {
      expect(porDefecto.data.contactado).toBe(true);
    }

    expect(crearGestionCobranzaSchema.safeParse({ nota: '   ' }).success).toBe(false);
    expect(crearGestionCobranzaSchema.safeParse({ nota: 'a'.repeat(501) }).success).toBe(false);

    expect(
      gestionCobranzaSchema.safeParse({
        id: ID,
        cuotaId: ID,
        contactado: true,
        nota: 'Promesa de pago',
        promesaPagoFecha: '2026-05-10',
        registradoPorId: ID,
        registradoPorNombre: 'Operador Oasis',
        creadoEn: FECHA_ISO,
      }).success,
    ).toBe(true);
  });

  it('HU-43: conciliacionAseguradoraQuerySchema y conciliacionAseguradoraRespuestaSchema', () => {
    const query = conciliacionAseguradoraQuerySchema.safeParse({
      aseguradoraId: ID,
      desde: '2026-01-01',
      hasta: '2026-01-31',
    });
    expect(query.success).toBe(true);

    const invertido = conciliacionAseguradoraQuerySchema.safeParse({
      aseguradoraId: ID,
      desde: '2026-02-01',
      hasta: '2026-01-01',
    });
    expect(invertido.success).toBe(false);
    if (!invertido.success) {
      expect(invertido.error.issues[0]?.path).toEqual(['hasta']);
    }

    expect(
      conciliacionAseguradoraRespuestaSchema.safeParse({
        aseguradora: { id: ID, nombre: 'Seguros Equinoccial', ruc: '1790012345001' },
        desde: '2026-01-01',
        hasta: '2026-01-31',
        totalPagos: 1,
        montoTotal: '300.00',
        items: [
          {
            pagoId: ID,
            fechaPago: '2026-01-15',
            numeroPoliza: 'POL-2026-00001',
            clienteNombre: 'Ana Pérez',
            monto: '300.00',
            metodo: 'TRANSFERENCIA',
            referencia: 'TRF-100',
            codigoRecibo: 'RC-0123456789AB',
          },
        ],
      }).success,
    ).toBe(true);
  });

  it('HU-44: carteraVencidaQuerySchema y carteraVencidaRespuestaSchema', () => {
    expect(carteraVencidaQuerySchema.safeParse({}).success).toBe(true);
    expect(carteraVencidaQuerySchema.safeParse({ aseguradoraId: ID, clienteId: ID }).success).toBe(
      true,
    );

    expect(
      carteraVencidaRespuestaSchema.safeParse({
        generadoEn: FECHA_ISO,
        totalCuotas: 1,
        montoTotalVencido: '120.00',
        porCliente: [
          {
            clienteId: ID,
            clienteNombre: 'Ana Pérez',
            totalCuotas: 1,
            montoVencido: '120.00',
            maxDiasAtraso: 15,
            cuotas: [
              {
                cuotaId: ID,
                polizaId: ID,
                numeroPoliza: 'POL-2026-00001',
                aseguradoraId: ID,
                aseguradoraNombre: 'Seguros Equinoccial',
                numeroCuota: 2,
                fechaVencimiento: '2026-01-10',
                diasAtraso: 15,
                pendiente: '120.00',
              },
            ],
          },
        ],
        porAseguradora: [
          {
            aseguradoraId: ID,
            aseguradoraNombre: 'Seguros Equinoccial',
            totalCuotas: 1,
            montoVencido: '120.00',
          },
        ],
      }).success,
    ).toBe(true);
  });
});

describe('Ola I5: notificaciones, importaciones, titular y búsqueda global', () => {
  it('HU-40 y HU-79: PLANTILLAS_CORREO incluye recordatorio-cuota y aviso-personal tipadas', () => {
    expect(PLANTILLAS_CORREO).toContain('recordatorio-cuota');
    expect(PLANTILLAS_CORREO).toContain('aviso-personal');

    const recordatorio: DatosPlantilla<'recordatorio-cuota'> = {
      nombre: 'Ana Pérez',
      numeroPoliza: 'POL-2026-00001',
      numeroCuota: 2,
      montoPendiente: '120.00',
      fechaVencimiento: '2026-05-10',
      enlacePortal: 'http://localhost:5173/portal/polizas',
    };
    expectTypeOf(recordatorio.numeroCuota).toEqualTypeOf<number>();

    const aviso: DatosPlantilla<'aviso-personal'> = {
      asunto: 'Recibo fallido',
      titulo: 'Fallo de anclaje',
      mensaje: 'El recibo RC-0123456789AB falló tras 5 intentos.',
    };
    expectTypeOf(aviso.asunto).toEqualTypeOf<string>();
  });

  it('HU-80: listarImportacionesQuerySchema e importacionResumenSchema', () => {
    expect(listarImportacionesQuerySchema.safeParse({ tipo: 'CLIENTES', page: '2' }).success).toBe(
      true,
    );
    expect(
      importacionResumenSchema.safeParse({
        id: ID,
        tipo: 'POLIZAS',
        nombreArchivo: 'polizas.xlsx',
        totalFilas: 50,
        exitosas: 48,
        fallidas: 2,
        creadoEn: FECHA_ISO,
        usuarioNombre: 'Admin Oasis',
      }).success,
    ).toBe(true);
  });

  it('HU-81 y HU-84: listarSolicitudesTitularQuerySchema, crearMiSolicitudClienteSchema y respuesta paginada', () => {
    const query = listarSolicitudesTitularQuerySchema.safeParse({
      page: '1',
      pageSize: '20',
      tipo: 'ACCESO',
      estado: 'PENDIENTE',
      q: 'Ana',
    });
    expect(query.success).toBe(true);

    expect(
      crearMiSolicitudClienteSchema.safeParse({
        tipo: 'RECTIFICACION',
        detalle: 'Actualizar dirección de domicilio',
      }).success,
    ).toBe(true);
    expect(crearMiSolicitudClienteSchema.safeParse({ tipo: 'ACCESO' }).success).toBe(true);
    expect(
      crearMiSolicitudClienteSchema.safeParse({ tipo: 'ACCESO', detalle: 'x'.repeat(501) }).success,
    ).toBe(false);

    expect(
      listarSolicitudesTitularRespuestaSchema.safeParse({
        data: [
          {
            id: ID,
            clienteId: ID,
            clienteNombre: 'Ana Pérez',
            tipo: 'ACCESO',
            recibidaEn: FECHA_ISO,
            venceEn: FECHA_ISO,
            estado: 'PENDIENTE',
            resueltaEn: null,
            resueltaPorId: null,
            detalleCliente: null,
            nota: null,
            porVencer: false,
          },
        ],
        meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      }).success,
    ).toBe(true);
  });

  it('la solicitud guarda el detalle del cliente aparte de la nota del personal', () => {
    const fila = {
      id: ID,
      clienteId: ID,
      clienteNombre: 'Ana Pérez',
      tipo: 'ACCESO',
      recibidaEn: FECHA_ISO,
      venceEn: FECHA_ISO,
      estado: 'PENDIENTE',
      resueltaEn: null,
      resueltaPorId: null,
      nota: null,
      porVencer: false,
    };

    expect(
      solicitudTitularSchema.parse({ ...fila, detalleCliente: 'Quiero copia de mi póliza' })
        .detalleCliente,
    ).toBe('Quiero copia de mi póliza');
    expect(solicitudTitularSchema.parse({ ...fila, detalleCliente: null }).detalleCliente).toBe(
      null,
    );
  });

  it('HU-57: busquedaGlobalQuerySchema y busquedaGlobalRespuestaSchema', () => {
    expect(busquedaGlobalQuerySchema.safeParse({ q: 'POL-2026' }).success).toBe(true);
    expect(busquedaGlobalQuerySchema.safeParse({ q: '   ' }).success).toBe(false);
    expect(busquedaGlobalQuerySchema.safeParse({ q: 'a'.repeat(101) }).success).toBe(false);

    expect(
      busquedaGlobalRespuestaSchema.safeParse({
        clientes: [
          { id: ID, titulo: 'Ana Pérez', subtitulo: '1710034065', ruta: `/clientes/${ID}` },
        ],
        polizas: [
          {
            id: ID,
            titulo: 'POL-2026-00001',
            subtitulo: 'Ana Pérez · Vehículos',
            ruta: `/polizas/${ID}`,
          },
        ],
        recibos: [
          {
            id: ID,
            titulo: 'RC-0123456789AB',
            subtitulo: 'POL-2026-00001 · $120.00',
            ruta: `/recibos/${ID}`,
          },
        ],
      }).success,
    ).toBe(true);
  });
});

describe('Ola I6: indicadores y estado del sistema', () => {
  it('HU-30: indicadoresPersonalQuerySchema acepta rango opcional y rechaza desde > hasta', () => {
    expect(indicadoresPersonalQuerySchema.safeParse({}).success).toBe(true);
    expect(
      indicadoresPersonalQuerySchema.safeParse({ desde: '2026-01-01', hasta: '2026-03-31' })
        .success,
    ).toBe(true);

    const invertido = indicadoresPersonalQuerySchema.safeParse({
      desde: '2026-04-01',
      hasta: '2026-03-01',
    });
    expect(invertido.success).toBe(false);
    if (!invertido.success) {
      expect(invertido.error.issues[0]?.path).toEqual(['hasta']);
    }
  });

  it('HU-56: estadoServicioSchema, estadoTareaSchema y estadoSistemaRespuestaSchema', () => {
    const servicio = {
      nombre: 'PostgreSQL',
      estado: 'OK' as const,
      latenciaMs: 4,
      detalle: 'Conexión saludable',
    };
    const tarea = {
      nombre: 'vencimiento-cuotas',
      horario: '5 0 * * *',
      ultimaEjecucionEn: FECHA_ISO,
      estado: 'OK',
      ejecutable: true,
      motivoNoEjecutable: null,
      detalle: null,
    };

    expect(estadoServicioSchema.safeParse(servicio).success).toBe(true);
    expect(estadoServicioSchema.safeParse({ ...servicio, estado: 'OTRO' }).success).toBe(false);
    expect(estadoTareaSchema.safeParse(tarea).success).toBe(true);
    expect(
      estadoSistemaRespuestaSchema.safeParse({
        servicios: [servicio],
        tareas: [tarea],
      }).success,
    ).toBe(true);
  });
});
