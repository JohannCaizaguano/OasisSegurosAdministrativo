import { rutasDeclaradas } from '../../../test/rutas-declaradas';

/** Únicas rutas sin JWT (ADR-015). La recuperación de contraseña se sumará con HU-31. */
const PUBLICAS = [
  'AuthController.cerrarSesion',
  'AuthController.iniciarSesion',
  'AuthController.refrescarSesion',
  'HealthController.check',
  'MetricsController.obtener',
];

describe('cobertura de @Roles', () => {
  it('solo las rutas de ADR-015 son públicas', () => {
    const publicas = rutasDeclaradas()
      .filter((ruta) => ruta.esPublica)
      .map((ruta) => ruta.clave)
      .sort();
    expect(publicas).toEqual(PUBLICAS);
  });

  it('toda ruta no pública declara al menos un rol', () => {
    const sinRoles = rutasDeclaradas().filter((ruta) => !ruta.esPublica && ruta.roles.length === 0);
    expect(sinRoles.map((ruta) => ruta.clave)).toEqual([]);
  });

  it('el plan de cuotas es del personal y el saldo de la operadora solo del ADMIN (S4)', () => {
    const roles = (clave: string) =>
      [...(rutasDeclaradas().find((ruta) => ruta.clave === clave)?.roles ?? [])].sort();
    expect(roles('CuotasController.obtener')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('CuotasController.definir')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('OperadoraController.saldo')).toEqual(['ADMIN']);
  });

  it('rutas de S5: verificación con CLIENTE, imprimible por rol, detalle de pago y cartera del personal', () => {
    const roles = (clave: string) =>
      [...(rutasDeclaradas().find((ruta) => ruta.clave === clave)?.roles ?? [])].sort();
    expect(roles('VerificacionController.verificar')).toEqual(['ADMIN', 'CLIENTE', 'OPERADOR']);
    expect(roles('RecibosController.imprimible')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('MisRecibosController.imprimible')).toEqual(['CLIENTE']);
    expect(roles('PagosController.obtener')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('CarteraController.listar')).toEqual(['ADMIN', 'OPERADOR']);
  });

  it('rutas de S6: las solicitudes del titular son del personal y el portal, del CLIENTE', () => {
    const roles = (clave: string) =>
      [...(rutasDeclaradas().find((ruta) => ruta.clave === clave)?.roles ?? [])].sort();
    expect(roles('SolicitudesTitularController.crear')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('SolicitudesTitularController.listar')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('SolicitudesTitularController.resolver')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('SolicitudesTitularController.exportacion')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('MisPolizasController.obtener')).toEqual(['CLIENTE']);
    expect(roles('MisPagosController.obtener')).toEqual(['CLIENTE']);
    expect(roles('MisRecibosController.listar')).toEqual(['CLIENTE']);
    expect(roles('MisRecibosController.obtener')).toEqual(['CLIENTE']);
  });

  it('los indicadores son del personal y los del portal solo del CLIENTE (HU-30)', () => {
    const roles = (clave: string) =>
      [...(rutasDeclaradas().find((ruta) => ruta.clave === clave)?.roles ?? [])].sort();
    expect(roles('IndicadoresController.obtener')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('MisIndicadoresController.obtener')).toEqual(['CLIENTE']);
  });

  it('rutas de S7: gestión de cuentas de clientes solo ADMIN y validación en lote para el personal', () => {
    const roles = (clave: string) =>
      [...(rutasDeclaradas().find((ruta) => ruta.clave === clave)?.roles ?? [])].sort();
    expect(roles('UsuariosController.listarClientes')).toEqual(['ADMIN']);
    expect(roles('UsuariosController.restablecerCliente')).toEqual(['ADMIN']);
    expect(roles('UsuariosController.desactivarCliente')).toEqual(['ADMIN']);
    expect(roles('UsuariosController.reactivarCliente')).toEqual(['ADMIN']);
    expect(roles('PagosController.validarLote')).toEqual(['ADMIN', 'OPERADOR']);
  });
});
