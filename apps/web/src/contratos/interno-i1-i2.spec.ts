import { describe, expect, it } from 'vitest';

import {
  actualizarClienteSchema,
  actualizarMetodoPagoSchema,
  actualizarMiContactoClienteSchema,
  actualizarMiPerfilPersonalSchema,
  actualizarPolizaSchema,
  actualizarRamoSchema,
  actualizarUsuarioSchema,
  clienteSchema,
  corregirCorreoSchema,
  crearClienteSchema,
  crearMetodoPagoSchema,
  crearNotaClienteSchema,
  crearPolizaSchema,
  crearRamoSchema,
  crearUsuarioSchema,
  documentoPolizaSchema,
  filaClienteImportacionSchema,
  MAX_TAMANO_ARCHIVO_BYTES,
  metodoPagoDetalleSchema,
  notaClienteSchema,
  polizaSchema,
  ramoDetalleSchema,
  reprogramarCuotasSchema,
  sesionActivaSchema,
  TIPOS_MIME_DOCUMENTO_POLIZA,
  usuarioSchema,
  usuarioSesionSchema,
} from '@oasis/shared';

const ID = '7b1e3c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d';
const FECHA_ISO = '2026-10-05T12:00:00.000Z';

const POLIZA_CREACION_BASE = {
  clienteId: ID,
  aseguradoraId: ID,
  ramoId: ID,
  primaTotal: '1500.50',
  fechaInicio: '2026-10-05',
  fechaFin: '2027-10-04',
};

const POLIZA_RESPUESTA_BASE = {
  id: ID,
  numero: 'POL-2026-00001',
  clienteId: ID,
  aseguradoraId: ID,
  ramoId: ID,
  ramo: 'Vehículos',
  ramoCodigo: 'VEHICULOS',
  primaTotal: '1500.50',
  saldo: '1500.50',
  fechaInicio: '2026-10-05',
  fechaFin: '2027-10-04',
  cobertura: null,
  condiciones: null,
  estado: 'VIGENTE',
  tienePagosValidados: false,
  enMora: false,
  createdAt: FECHA_ISO,
  updatedAt: FECHA_ISO,
};

const CLIENTE_CREACION_BASE = {
  tipoIdentificacion: 'CEDULA' as const,
  identificacion: '1710034065',
  nombres: 'Ana',
  apellidos: 'Pérez',
  email: 'ana@ejemplo.com',
};

describe('HU-46: catálogos de ramos y métodos de pago', () => {
  it('crearRamoSchema normaliza código a mayúsculas y rechaza formato inválido', () => {
    const ok = crearRamoSchema.safeParse({ codigo: '  vida_grupo  ', nombre: '  Vida Grupo  ' });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data).toEqual({ codigo: 'VIDA_GRUPO', nombre: 'Vida Grupo' });
    }

    expect(crearRamoSchema.safeParse({ codigo: 'vida grupo', nombre: 'Vida' }).success).toBe(false);
    expect(crearRamoSchema.safeParse({ codigo: 'A', nombre: 'Vida' }).success).toBe(false);
    expect(crearRamoSchema.safeParse({ codigo: 'VIDA', nombre: 'A' }).success).toBe(false);
  });

  it('actualizarRamoSchema acepta nombre o activo y rechaza objeto vacío o campos desconocidos', () => {
    expect(actualizarRamoSchema.safeParse({ nombre: 'Autos' }).success).toBe(true);
    expect(actualizarRamoSchema.safeParse({ activo: false }).success).toBe(true);
    expect(actualizarRamoSchema.safeParse({}).success).toBe(false);
    expect(actualizarRamoSchema.safeParse({ codigo: 'OTRO' }).success).toBe(false);
  });

  it('ramoDetalleSchema valida la proyección completa del catálogo', () => {
    const res = ramoDetalleSchema.safeParse({
      id: ID,
      codigo: 'VEHICULOS',
      nombre: 'Vehículos',
      activo: true,
      enUso: true,
      createdAt: FECHA_ISO,
      updatedAt: FECHA_ISO,
    });
    expect(res.success).toBe(true);
  });

  it('crearMetodoPagoSchema, actualizarMetodoPagoSchema y metodoPagoDetalleSchema validan el catálogo', () => {
    const creado = crearMetodoPagoSchema.safeParse({
      codigo: '  cheque_certificado ',
      nombre: 'Cheque certificado',
    });
    expect(creado.success).toBe(true);
    if (creado.success) {
      expect(creado.data.codigo).toBe('CHEQUE_CERTIFICADO');
    }

    expect(crearMetodoPagoSchema.safeParse({ codigo: 'con-guion', nombre: 'X' }).success).toBe(
      false,
    );
    expect(actualizarMetodoPagoSchema.safeParse({ activo: false }).success).toBe(true);
    expect(actualizarMetodoPagoSchema.safeParse({}).success).toBe(false);

    const detalle = metodoPagoDetalleSchema.safeParse({
      id: ID,
      codigo: 'TRANSFERENCIA',
      nombre: 'Transferencia',
      activo: true,
      enUso: false,
      createdAt: FECHA_ISO,
      updatedAt: FECHA_ISO,
    });
    expect(detalle.success).toBe(true);
  });
});

describe('HU-69: bien asegurado, beneficiarios y deducible en póliza', () => {
  it('crearPolizaSchema acepta los nuevos campos opcionales y aplica sus límites', () => {
    const ok = crearPolizaSchema.safeParse({
      ...POLIZA_CREACION_BASE,
      bienAsegurado: '  Toyota Corolla 2024 placa PBA-1234  ',
      beneficiarios: '  María Pérez (100%)  ',
      deducible: '  10% del valor del siniestro, mín. $250  ',
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.bienAsegurado).toBe('Toyota Corolla 2024 placa PBA-1234');
      expect(ok.data.beneficiarios).toBe('María Pérez (100%)');
      expect(ok.data.deducible).toBe('10% del valor del siniestro, mín. $250');
    }

    expect(
      crearPolizaSchema.safeParse({
        ...POLIZA_CREACION_BASE,
        bienAsegurado: 'x'.repeat(301),
      }).success,
    ).toBe(false);
    expect(
      crearPolizaSchema.safeParse({
        ...POLIZA_CREACION_BASE,
        beneficiarios: 'x'.repeat(301),
      }).success,
    ).toBe(false);
    expect(
      crearPolizaSchema.safeParse({
        ...POLIZA_CREACION_BASE,
        deducible: 'x'.repeat(151),
      }).success,
    ).toBe(false);
  });

  it('actualizarPolizaSchema convierte cadenas vacías a null para limpiar los campos', () => {
    const res = actualizarPolizaSchema.safeParse({
      bienAsegurado: '   ',
      beneficiarios: null,
      deducible: 'USD 300',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.bienAsegurado).toBeNull();
      expect(res.data.beneficiarios).toBeNull();
      expect(res.data.deducible).toBe('USD 300');
    }
  });

  it('polizaSchema acepta los nuevos campos como opcionales o null', () => {
    expect(polizaSchema.safeParse(POLIZA_RESPUESTA_BASE).success).toBe(true);
    const conCampos = polizaSchema.safeParse({
      ...POLIZA_RESPUESTA_BASE,
      bienAsegurado: 'Vehículo',
      beneficiarios: null,
      deducible: '$250',
    });
    expect(conCampos.success).toBe(true);
    if (conCampos.success) {
      expect(conCampos.data.bienAsegurado).toBe('Vehículo');
      expect(conCampos.data.beneficiarios).toBeNull();
      expect(conCampos.data.deducible).toBe('$250');
    }
  });
});

describe('HU-70: documentos de la póliza', () => {
  it('exporta constantes de tamaño máximo y tipos MIME permitidos', () => {
    expect(MAX_TAMANO_ARCHIVO_BYTES).toBe(5 * 1024 * 1024);
    expect(TIPOS_MIME_DOCUMENTO_POLIZA).toEqual(['application/pdf', 'image/jpeg', 'image/png']);
  });

  it('documentoPolizaSchema valida metadatos y rechaza MIME no permitido o tamaño excesivo', () => {
    const valido = {
      id: ID,
      polizaId: ID,
      nombreOriginal: 'condiciones-particulares.pdf',
      tipoMime: 'application/pdf' as const,
      tamanoBytes: 1024 * 500,
      activo: true,
      creadoEn: FECHA_ISO,
    };
    expect(documentoPolizaSchema.safeParse(valido).success).toBe(true);
    expect(
      documentoPolizaSchema.safeParse({ ...valido, tipoMime: 'application/zip' }).success,
    ).toBe(false);
    expect(
      documentoPolizaSchema.safeParse({ ...valido, tamanoBytes: MAX_TAMANO_ARCHIVO_BYTES + 1 })
        .success,
    ).toBe(false);
    expect(documentoPolizaSchema.safeParse({ ...valido, tamanoBytes: 0 }).success).toBe(false);
  });
});

describe('HU-78: reprogramar cuotas con pagos ya validados', () => {
  it('reprogramarCuotasSchema acepta cuotas consecutivas desde un número inicial >= 1 con fechas crecientes', () => {
    const res = reprogramarCuotasSchema.safeParse({
      cuotas: [
        { numero: 3, valor: '250.00', fechaVencimiento: '2026-12-01' },
        { numero: 4, valor: '250.00', fechaVencimiento: '2027-01-01' },
      ],
    });
    expect(res.success).toBe(true);
  });

  it('reprogramarCuotasSchema rechaza lista vacía, numeración no consecutiva y fechas no crecientes', () => {
    expect(reprogramarCuotasSchema.safeParse({ cuotas: [] }).success).toBe(false);

    const noConsecutiva = reprogramarCuotasSchema.safeParse({
      cuotas: [
        { numero: 2, valor: '100.00', fechaVencimiento: '2026-12-01' },
        { numero: 4, valor: '100.00', fechaVencimiento: '2027-01-01' },
      ],
    });
    expect(noConsecutiva.success).toBe(false);
    expect(noConsecutiva.error?.issues[0]?.path).toEqual(['cuotas', 1, 'numero']);

    const fechaNoCreciente = reprogramarCuotasSchema.safeParse({
      cuotas: [
        { numero: 2, valor: '100.00', fechaVencimiento: '2026-12-01' },
        { numero: 3, valor: '100.00', fechaVencimiento: '2026-12-01' },
      ],
    });
    expect(fechaNoCreciente.success).toBe(false);
    expect(fechaNoCreciente.error?.issues[0]?.path).toEqual(['cuotas', 1, 'fechaVencimiento']);
  });
});

describe('HU-55 y HU-61: cargo y corrección de correo en usuarios', () => {
  it('crearUsuarioSchema y usuarioSchema aceptan cargo opcional hasta 60 caracteres', () => {
    const ok = crearUsuarioSchema.safeParse({
      email: 'op@oasis.com',
      nombre: 'Luis Mora',
      rol: 'OPERADOR',
      cargo: '  Asesor de cobranzas  ',
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.cargo).toBe('Asesor de cobranzas');
    }

    expect(
      crearUsuarioSchema.safeParse({
        email: 'op@oasis.com',
        nombre: 'Luis Mora',
        rol: 'OPERADOR',
        cargo: 'x'.repeat(61),
      }).success,
    ).toBe(false);

    expect(
      usuarioSchema.safeParse({
        id: ID,
        email: 'op@oasis.com',
        nombre: 'Luis Mora',
        rol: 'OPERADOR',
        cargo: null,
        activo: true,
        createdAt: FECHA_ISO,
        updatedAt: FECHA_ISO,
      }).success,
    ).toBe(true);

    expect(
      usuarioSesionSchema.safeParse({
        id: ID,
        email: 'op@oasis.com',
        rol: 'OPERADOR',
        nombre: 'Luis Mora',
        cargo: 'Asesor',
      }).success,
    ).toBe(true);
  });

  it('actualizarUsuarioSchema permite email opcional normalizado y cargo nullable', () => {
    const ok = actualizarUsuarioSchema.safeParse({
      email: '  Nuevo@Oasis.COM  ',
      cargo: null,
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.email).toBe('nuevo@oasis.com');
      expect(ok.data.cargo).toBeNull();
    }

    expect(actualizarUsuarioSchema.safeParse({ email: 'invalido' }).success).toBe(false);
  });

  it('corregirCorreoSchema recorta, pasa a minúsculas y valida el correo', () => {
    const ok = corregirCorreoSchema.safeParse({ email: '  Cliente@Oasis.COM ' });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.email).toBe('cliente@oasis.com');
    }
    expect(corregirCorreoSchema.safeParse({ email: 'no-es-correo' }).success).toBe(false);
  });
});

describe('HU-63 y HU-64: perfil personal y sesiones activas', () => {
  it('actualizarMiPerfilPersonalSchema valida nombre y cargo opcional', () => {
    const ok = actualizarMiPerfilPersonalSchema.safeParse({
      nombre: '  Ana Gómez  ',
      cargo: '  Jefa de operaciones  ',
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data).toEqual({ nombre: 'Ana Gómez', cargo: 'Jefa de operaciones' });
    }
    expect(actualizarMiPerfilPersonalSchema.safeParse({ nombre: 'A' }).success).toBe(false);
    expect(
      actualizarMiPerfilPersonalSchema.safeParse({ nombre: 'Ana', cargo: 'x'.repeat(61) }).success,
    ).toBe(false);
  });

  it('sesionActivaSchema valida metadatos de sesión', () => {
    expect(
      sesionActivaSchema.safeParse({
        sid: 'sid-123',
        ipRed: '186.46.12.x',
        dispositivo: 'Chrome en Linux',
        creadaEn: FECHA_ISO,
        ultimaActividadEn: FECHA_ISO,
        esActual: true,
      }).success,
    ).toBe(true);
  });
});

describe('HU-54, HU-82 y HU-47: dirección, contacto alterno, notas y contacto del cliente', () => {
  it('esquemas de cliente e importación aceptan dirección, contactoAlterno y representanteLegal opcionales', () => {
    const entrada = {
      ...CLIENTE_CREACION_BASE,
      direccion: 'Av. Amazonas N34-120, Quito',
      contactoAlterno: 'Carlos Pérez - 0991234567',
      representanteLegal: 'Juan Gómez',
    };
    expect(crearClienteSchema.safeParse(entrada).success).toBe(true);
    expect(filaClienteImportacionSchema.safeParse(entrada).success).toBe(true);
    expect(actualizarClienteSchema.safeParse({ direccion: null }).success).toBe(true);

    expect(
      crearClienteSchema.safeParse({ ...CLIENTE_CREACION_BASE, direccion: 'x'.repeat(251) })
        .success,
    ).toBe(false);
    expect(
      crearClienteSchema.safeParse({ ...CLIENTE_CREACION_BASE, contactoAlterno: 'x'.repeat(151) })
        .success,
    ).toBe(false);
    expect(
      crearClienteSchema.safeParse({
        ...CLIENTE_CREACION_BASE,
        representanteLegal: 'x'.repeat(151),
      }).success,
    ).toBe(false);

    expect(
      clienteSchema.safeParse({
        ...CLIENTE_CREACION_BASE,
        id: ID,
        activo: true,
        tienePolizas: false,
        direccion: null,
        contactoAlterno: null,
        representanteLegal: null,
        createdAt: FECHA_ISO,
        updatedAt: FECHA_ISO,
      }).success,
    ).toBe(true);
  });

  it('crearNotaClienteSchema y notaClienteSchema validan notas de 1 a 500 caracteres', () => {
    const ok = crearNotaClienteSchema.safeParse({
      contenido: '  Prefiere contacto por WhatsApp  ',
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.contenido).toBe('Prefiere contacto por WhatsApp');
    }
    expect(crearNotaClienteSchema.safeParse({ contenido: '   ' }).success).toBe(false);
    expect(crearNotaClienteSchema.safeParse({ contenido: 'x'.repeat(501) }).success).toBe(false);

    expect(
      notaClienteSchema.safeParse({
        id: ID,
        clienteId: ID,
        autorId: ID,
        autorNombre: 'Ana',
        contenido: 'Nota registrada',
        creadoEn: FECHA_ISO,
      }).success,
    ).toBe(true);
  });

  it('actualizarMiContactoClienteSchema normaliza correo y valida teléfono y dirección opcional', () => {
    const ok = actualizarMiContactoClienteSchema.safeParse({
      email: '  Cliente@Ejemplo.COM  ',
      telefono: '  0991234567  ',
      direccion: '  Av. Shyris y Portugal  ',
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data).toEqual({
        email: 'cliente@ejemplo.com',
        telefono: '0991234567',
        direccion: 'Av. Shyris y Portugal',
      });
    }
    expect(
      actualizarMiContactoClienteSchema.safeParse({ email: 'a@b.com', telefono: '123456' }).success,
    ).toBe(false);
    expect(
      actualizarMiContactoClienteSchema.safeParse({
        email: 'a@b.com',
        telefono: '0991234567',
        direccion: 'x'.repeat(251),
      }).success,
    ).toBe(false);
  });
});
