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

  it('saluda con nombre y cargo cuando el usuario tiene cargo', () => {
    const conCargo = componerCorreo(
      {
        plantilla: 'cuenta-creada',
        para: 'asesor@oasis.com',
        datos: {
          nombre: 'Ana <López>',
          cargo: 'Asesora Comercial',
          email: 'asesor@oasis.com',
          contrasenaTemporal: 'Temporal.123',
        },
      },
      APP,
    );
    expect(conCargo.html).toContain('Ana &lt;López&gt; (Asesora Comercial)');
    expect(conCargo.texto).toContain('Ana <López> (Asesora Comercial)');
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

describe('componerCorreo (recordatorio de cuota)', () => {
  const correo = componerCorreo(
    {
      plantilla: 'recordatorio-cuota',
      para: 'cliente@correo.ec',
      datos: {
        nombre: 'María <Gómez>',
        numeroPoliza: 'VEH-2026-099',
        numeroCuota: 3,
        montoPendiente: '85.50',
        fechaVencimiento: '15/12/2026',
      },
    },
    APP,
  );

  it('arma asunto, HTML escapado y texto con póliza, cuota, monto y vencimiento', () => {
    expect(correo.asunto).toContain('VEH-2026-099');
    expect(correo.asunto).toContain('3');
    expect(correo.html).toContain('María &lt;Gómez&gt;');
    expect(correo.html).not.toContain('<Gómez>');
    expect(correo.html).toContain('USD 85.50');
    expect(correo.html).toContain('15/12/2026');
    expect(correo.html).toContain(`${APP}/portal/polizas`);
    expect(correo.texto).toContain('Póliza: VEH-2026-099');
    expect(correo.texto).toContain('Cuota: 3');
    expect(correo.texto).toContain('Valor pendiente: USD 85.50');
    expect(correo.texto).toContain('Vencimiento: 15/12/2026');
    expect(correo.texto).toContain(`${APP}/portal/polizas`);
  });
});

describe('componerCorreo (aviso interno al personal)', () => {
  const correo = componerCorreo(
    {
      plantilla: 'aviso-personal',
      para: 'admin@oasis.com',
      datos: {
        asunto: 'Saldo bajo en cuenta operadora',
        titulo: 'Alerta de saldo <crítico>',
        mensaje: 'El saldo actual es 0.02 POL.',
        enlace: '/sistema',
      },
    },
    APP,
  );

  it('arma asunto, HTML escapado y texto con enlace absoluto cuando es relativo', () => {
    expect(correo.asunto).toBe('Saldo bajo en cuenta operadora');
    expect(correo.html).toContain('Alerta de saldo &lt;crítico&gt;');
    expect(correo.html).not.toContain('<crítico>');
    expect(correo.html).toContain('El saldo actual es 0.02 POL.');
    expect(correo.html).toContain(`${APP}/sistema`);
    expect(correo.texto).toContain('El saldo actual es 0.02 POL.');
    expect(correo.texto).toContain(`${APP}/sistema`);
  });
});

describe('componerCorreo (recuperar contraseña — HU-31)', () => {
  const correo = componerCorreo(
    {
      plantilla: 'recuperar-contrasena',
      para: 'usuario@oasis.ec',
      datos: {
        nombre: 'Sofía <Andrade>',
        token: 'tok_abc123XYZ',
        expiraEnMinutos: 30,
      },
    },
    APP,
  );

  it('arma el enlace con el token en el fragmento #token= y escapa el nombre', () => {
    expect(correo.asunto).toBe('Restablezca su contraseña de Oasis Seguros');
    expect(correo.html).toContain('Sofía &lt;Andrade&gt;');
    expect(correo.html).not.toContain('<Andrade>');
    expect(correo.html).toContain(`${APP}/restablecer#token=tok_abc123XYZ`);
    expect(correo.html).toContain('30 minutos');
    expect(correo.texto).toContain(`${APP}/restablecer#token=tok_abc123XYZ`);
    expect(correo.texto).not.toContain('<a');
  });
});

describe('componerCorreo (avisos de seguridad — HU-52)', () => {
  it('renderiza aviso-cambio-contrasena escapando HTML', () => {
    const correo = componerCorreo(
      {
        plantilla: 'aviso-cambio-contrasena',
        para: 'admin@oasis.ec',
        datos: {
          nombre: 'Carlos <Ruiz>',
          fechaHora: '01/01/2027 16:30',
          origen: 'Recuperación de contraseña',
        },
      },
      APP,
    );
    expect(correo.asunto).toContain('contraseña');
    expect(correo.html).toContain('Carlos &lt;Ruiz&gt;');
    expect(correo.html).toContain('01/01/2027 16:30');
    expect(correo.html).toContain('Recuperación de contraseña');
    expect(correo.texto).toContain('Origen: Recuperación de contraseña');
  });

  it('renderiza aviso-cambio-rol con rol anterior y nuevo', () => {
    const correo = componerCorreo(
      {
        plantilla: 'aviso-cambio-rol',
        para: 'op@oasis.ec',
        datos: {
          nombre: 'Laura',
          rolAnterior: 'OPERADOR',
          rolNuevo: 'ADMIN',
          fechaHora: '01/01/2027 16:35',
        },
      },
      APP,
    );
    expect(correo.asunto).toContain('rol');
    expect(correo.html).toContain('OPERADOR');
    expect(correo.html).toContain('ADMIN');
    expect(correo.texto).toContain('Rol nuevo: ADMIN');
  });

  it('renderiza aviso-cambio-totp para las tres acciones', () => {
    for (const accion of ['ACTIVADO', 'DESACTIVADO', 'CODIGOS_REGENERADOS'] as const) {
      const correo = componerCorreo(
        {
          plantilla: 'aviso-cambio-totp',
          para: 'admin@oasis.ec',
          datos: { nombre: 'Admin', accion, fechaHora: '01/01/2027 16:40' },
        },
        APP,
      );
      expect(correo.html).toContain('01/01/2027 16:40');
      expect(correo.texto).toContain('01/01/2027 16:40');
    }
  });
});
