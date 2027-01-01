import { rutasDeclaradas } from '../../../test/rutas-declaradas';

/** Únicas rutas sin JWT (ADR-015 + HU-31 + HU-52). */
const PUBLICAS = [
  'AuthController.cerrarSesion',
  'AuthController.iniciarSesion',
  'AuthController.refrescarSesion',
  'AuthController.restablecerContrasena',
  'AuthController.solicitarRecuperacion',
  'AuthController.verificarTotpLogin',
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

  it('catálogos solo ADMIN escribe, documentos de póliza y reprogramación de cuotas por rol', () => {
    const roles = (clave: string) =>
      [...(rutasDeclaradas().find((ruta) => ruta.clave === clave)?.roles ?? [])].sort();
    expect(roles('RamosController.listar')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('RamosController.crear')).toEqual(['ADMIN']);
    expect(roles('RamosController.actualizar')).toEqual(['ADMIN']);
    expect(roles('RamosController.desactivar')).toEqual(['ADMIN']);
    expect(roles('RamosController.reactivar')).toEqual(['ADMIN']);
    expect(roles('MetodosPagoController.listar')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('MetodosPagoController.crear')).toEqual(['ADMIN']);
    expect(roles('MetodosPagoController.actualizar')).toEqual(['ADMIN']);
    expect(roles('MetodosPagoController.desactivar')).toEqual(['ADMIN']);
    expect(roles('MetodosPagoController.reactivar')).toEqual(['ADMIN']);
    expect(roles('DocumentosPolizaController.adjuntar')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('DocumentosPolizaController.listar')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('DocumentosPolizaController.descargar')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('DocumentosPolizaController.desactivar')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('MisDocumentosPolizaController.listar')).toEqual(['CLIENTE']);
    expect(roles('MisDocumentosPolizaController.descargar')).toEqual(['CLIENTE']);
    expect(roles('CuotasController.reprogramar')).toEqual(['ADMIN', 'OPERADOR']);
  });

  it('cuentas, sesiones, notas de cliente y perfil del portal respetan los roles', () => {
    const roles = (clave: string) =>
      [...(rutasDeclaradas().find((ruta) => ruta.clave === clave)?.roles ?? [])].sort();
    expect(roles('UsuariosController.corregirCorreoDeCliente')).toEqual(['ADMIN']);
    expect(roles('AuthController.actualizarMiPerfil')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('AuthController.listarSesiones')).toEqual(['ADMIN', 'CLIENTE', 'OPERADOR']);
    expect(roles('AuthController.revocarOtrasSesiones')).toEqual(['ADMIN', 'CLIENTE', 'OPERADOR']);
    expect(roles('AuthController.revocarSesion')).toEqual(['ADMIN', 'CLIENTE', 'OPERADOR']);
    expect(roles('ClientesController.listarNotas')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('ClientesController.crearNota')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('MiPerfilClienteController.obtener')).toEqual(['CLIENTE']);
    expect(roles('MiPerfilClienteController.actualizar')).toEqual(['CLIENTE']);
  });

  it('buscador global, solicitudes del portal y sistema (HU-56, HU-57 y HU-84)', () => {
    const roles = (clave: string) =>
      [...(rutasDeclaradas().find((ruta) => ruta.clave === clave)?.roles ?? [])].sort();
    expect(roles('BusquedaController.buscar')).toEqual(['ADMIN', 'CLIENTE', 'OPERADOR']);
    expect(roles('MisSolicitudesController.crear')).toEqual(['CLIENTE']);
    expect(roles('MisSolicitudesController.listar')).toEqual(['CLIENTE']);
    expect(roles('SistemaController.estado')).toEqual(['ADMIN']);
    expect(roles('SistemaController.ejecutarTarea')).toEqual(['ADMIN']);
  });

  it('rutas de S8: TOTP solo ADMIN, renovación de pólizas y validación de carga para el personal (HU-31, HU-50, HU-52 y HU-68)', () => {
    const roles = (clave: string) =>
      [...(rutasDeclaradas().find((ruta) => ruta.clave === clave)?.roles ?? [])].sort();
    expect(roles('AuthController.iniciarTotp')).toEqual(['ADMIN']);
    expect(roles('AuthController.confirmarTotp')).toEqual(['ADMIN']);
    expect(roles('AuthController.desactivarTotp')).toEqual(['ADMIN']);
    expect(roles('AuthController.regenerarCodigosTotp')).toEqual(['ADMIN']);
    expect(roles('PolizasController.renovar')).toEqual(['ADMIN', 'OPERADOR']);
    expect(roles('ImportacionesController.validarPagos')).toEqual(['ADMIN', 'OPERADOR']);
  });
});
