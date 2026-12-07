import type { CorreoAEnviar } from '../correo';
import { componerCorreo } from './index';

const APP = 'https://oasis.example.com';

const CUENTA: CorreoAEnviar = {
  plantilla: 'cuenta-creada',
  para: 'cliente@correo.ec',
  datos: {
    nombre: 'José Pérez',
    email: 'cliente@correo.ec',
    contrasenaTemporal: 'Temporal.123',
  },
};

const VALIDADO: CorreoAEnviar = {
  plantilla: 'pago-validado',
  para: 'cliente@correo.ec',
  datos: {
    nombre: 'José Pérez',
    numeroPoliza: 'VEH-2026-02001',
    monto: '120.00',
    fechaPago: '03/11/2026',
    codigoRecibo: 'OAS-ABC123',
  },
};

const RECHAZADO: CorreoAEnviar = {
  plantilla: 'pago-rechazado',
  para: 'cliente@correo.ec',
  datos: {
    nombre: 'José Pérez',
    numeroPoliza: 'VEH-2026-02001',
    monto: '120.00',
    fechaPago: '03/11/2026',
    motivo: 'Comprobante ilegible: <script>alert(1)</script>',
  },
};

const RESTABLECIDA: CorreoAEnviar = {
  plantilla: 'contrasena-restablecida',
  para: 'cliente@correo.ec',
  datos: {
    nombre: 'José <Pérez>',
    email: 'cliente@correo.ec',
    contrasenaTemporal: 'Nueva.Temp99',
  },
};

describe('componerCorreo (cuenta creada)', () => {
  const correo = componerCorreo(CUENTA, APP);

  it('arma asunto, HTML y texto con los datos de la cuenta', () => {
    expect(correo.asunto).toBe('Su cuenta de Oasis Seguros está lista');
    expect(correo.html).toContain('cliente@correo.ec');
    expect(correo.html).toContain('Temporal.123');
    expect(correo.texto).toContain('Contraseña temporal: Temporal.123');
  });

  it('usa el isologo público y el enlace de inicio de sesión del worker', () => {
    expect(correo.html).toContain(`${APP}/isologo-oasis.png`);
    expect(correo.html).toContain(`${APP}/login`);
    expect(correo.texto).toContain(`${APP}/login`);
  });

  it('el texto plano no lleva etiquetas HTML', () => {
    expect(correo.texto).not.toContain('<');
  });
});

describe('componerCorreo (pago validado)', () => {
  const correo = componerCorreo(VALIDADO, APP);

  it('arma el asunto con la póliza y el cuerpo con monto, fecha y recibo', () => {
    expect(correo.asunto).toBe('Su pago de la póliza VEH-2026-02001 fue validado');
    expect(correo.html).toContain('USD 120.00');
    expect(correo.html).toContain('03/11/2026');
    expect(correo.html).toContain('OAS-ABC123');
  });

  it('enlaza a la verificación del recibo con su código', () => {
    expect(correo.html).toContain(`${APP}/recibos/verificar/OAS-ABC123`);
    expect(correo.texto).toContain(`${APP}/recibos/verificar/OAS-ABC123`);
  });
});

describe('componerCorreo (pago rechazado)', () => {
  const correo = componerCorreo(RECHAZADO, APP);

  it('arma el asunto con la póliza e incluye el motivo', () => {
    expect(correo.asunto).toBe('Su pago de la póliza VEH-2026-02001 fue rechazado');
    expect(correo.html).toContain('Comprobante ilegible');
    expect(correo.texto).toContain('Motivo: Comprobante ilegible');
  });

  it('escapa el motivo: un script escrito por el operador sale como texto', () => {
    expect(correo.html).not.toContain('<script>');
    expect(correo.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});

describe('componerCorreo (contraseña restablecida)', () => {
  const correo = componerCorreo(RESTABLECIDA, APP);

  it('arma asunto, HTML y texto con la contraseña temporal y el enlace de inicio de sesión', () => {
    expect(correo.asunto).toBe('Su contraseña de Oasis Seguros fue restablecida');
    expect(correo.html).toContain('cliente@correo.ec');
    expect(correo.html).toContain('Nueva.Temp99');
    expect(correo.html).toContain(`${APP}/login`);
    expect(correo.texto).toContain('Contraseña temporal: Nueva.Temp99');
    expect(correo.texto).toContain(`${APP}/login`);
  });

  it('escapa el nombre en HTML y no incluye etiquetas en el texto plano', () => {
    expect(correo.html).not.toContain('<Pérez>');
    expect(correo.html).toContain('&lt;Pérez&gt;');
    expect(correo.texto).not.toContain('<a');
  });
});
