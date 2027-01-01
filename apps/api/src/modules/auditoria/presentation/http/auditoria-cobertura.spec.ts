import { RequestMethod } from '@nestjs/common';

import { AUDITAR_KEY } from '../../../../common/auditoria/auditar.decorator';
import { rutasDeclaradas } from '../../../../../test/rutas-declaradas';

/** Mutaciones que no cambian datos de negocio ni son acciones del catálogo. */
const EXENTOS = new Set([
  'AuthController.refrescarSesion',
  'AuthController.cerrarSesion',
  // HU-31 (D4): no revela existencia de cuenta ni muta datos de negocio directamente.
  'AuthController.solicitarRecuperacion',
  // HU-31 (D4): RestablecerContrasenaUseCase audita RESTABLECER/Usuario internamente con el usuario del token.
  'AuthController.restablecerContrasena',
  // HU-52: iniciarTotp solo genera un secreto pendiente hasta que el ADMIN confirma con código.
  'AuthController.iniciarTotp',
  // D9 de S6: la vista previa solo valida el archivo y lo guarda en Redis; no toca la base.
  'ImportacionesController.previsualizar',
  // HU-71: `ValidarPagosLoteUseCase` escribe una fila individual VALIDAR/Pago por cada pago validado.
  'PagosController.validarLote',
]);

const METODOS_MUTACION = [
  RequestMethod.POST,
  RequestMethod.PUT,
  RequestMethod.PATCH,
  RequestMethod.DELETE,
];

const ESPERADAS: Record<string, { accion: string; entidad: string }> = {
  'AuthController.iniciarSesion': { accion: 'INICIAR_SESION', entidad: 'Usuario' },
  'AuthController.verificarTotpLogin': { accion: 'INICIAR_SESION', entidad: 'Usuario' },
  'AuthController.confirmarTotp': { accion: 'ACTIVAR_TOTP', entidad: 'Usuario' },
  'AuthController.desactivarTotp': { accion: 'DESACTIVAR_TOTP', entidad: 'Usuario' },
  'AuthController.regenerarCodigosTotp': { accion: 'REGENERAR_CODIGOS_TOTP', entidad: 'Usuario' },
  'AuthController.cambiarContrasena': { accion: 'MODIFICAR', entidad: 'Usuario' },
  'AuthController.actualizarMiPerfil': { accion: 'MODIFICAR', entidad: 'Usuario' },
  'AuthController.revocarOtrasSesiones': { accion: 'DESACTIVAR', entidad: 'Usuario' },
  'AuthController.revocarSesion': { accion: 'DESACTIVAR', entidad: 'Usuario' },
  'UsuariosController.crear': { accion: 'CREAR', entidad: 'Usuario' },
  'UsuariosController.editar': { accion: 'MODIFICAR', entidad: 'Usuario' },
  'UsuariosController.desactivar': { accion: 'DESACTIVAR', entidad: 'Usuario' },
  'UsuariosController.reactivar': { accion: 'REACTIVAR', entidad: 'Usuario' },
  'UsuariosController.restablecer': { accion: 'RESTABLECER_CONTRASENA', entidad: 'Usuario' },
  'UsuariosController.restablecerCliente': { accion: 'RESTABLECER', entidad: 'Usuario' },
  'UsuariosController.desactivarCliente': { accion: 'DESACTIVAR', entidad: 'Usuario' },
  'UsuariosController.reactivarCliente': { accion: 'REACTIVAR', entidad: 'Usuario' },
  'UsuariosController.corregirCorreoDeCliente': { accion: 'MODIFICAR', entidad: 'Usuario' },
  'ClientesController.crear': { accion: 'CREAR', entidad: 'Cliente' },
  'ClientesController.crearCuenta': { accion: 'CREAR', entidad: 'Usuario' },
  'ClientesController.actualizar': { accion: 'MODIFICAR', entidad: 'Cliente' },
  'ClientesController.desactivar': { accion: 'DESACTIVAR', entidad: 'Cliente' },
  'ClientesController.reactivar': { accion: 'REACTIVAR', entidad: 'Cliente' },
  'ClientesController.crearNota': { accion: 'CREAR', entidad: 'Cliente' },
  'MiPerfilClienteController.actualizar': { accion: 'MODIFICAR', entidad: 'Cliente' },
  'AseguradorasController.crear': { accion: 'CREAR', entidad: 'Aseguradora' },
  'AseguradorasController.actualizar': { accion: 'MODIFICAR', entidad: 'Aseguradora' },
  'AseguradorasController.desactivar': { accion: 'DESACTIVAR', entidad: 'Aseguradora' },
  'AseguradorasController.reactivar': { accion: 'REACTIVAR', entidad: 'Aseguradora' },
  'PolizasController.crear': { accion: 'CREAR', entidad: 'Poliza' },
  'PolizasController.actualizar': { accion: 'MODIFICAR', entidad: 'Poliza' },
  'PolizasController.cambiarEstado': { accion: 'CAMBIAR_ESTADO', entidad: 'Poliza' },
  'PolizasController.renovar': { accion: 'RENOVAR', entidad: 'Poliza' },
  'RamosController.crear': { accion: 'CREAR', entidad: 'Poliza' },
  'RamosController.actualizar': { accion: 'MODIFICAR', entidad: 'Poliza' },
  'RamosController.desactivar': { accion: 'DESACTIVAR', entidad: 'Poliza' },
  'RamosController.reactivar': { accion: 'REACTIVAR', entidad: 'Poliza' },
  'DocumentosPolizaController.adjuntar': { accion: 'CREAR', entidad: 'Poliza' },
  'DocumentosPolizaController.desactivar': { accion: 'DESACTIVAR', entidad: 'Poliza' },
  'CuotasController.definir': { accion: 'MODIFICAR', entidad: 'PlanCuotas' },
  'CuotasController.reprogramar': { accion: 'MODIFICAR', entidad: 'PlanCuotas' },
  'CarteraController.registrarGestion': { accion: 'CREAR', entidad: 'PlanCuotas' },
  'PagosController.crear': { accion: 'CREAR', entidad: 'Pago' },
  'PagosController.actualizar': { accion: 'MODIFICAR', entidad: 'Pago' },
  'PagosController.validar': { accion: 'VALIDAR', entidad: 'Pago' },
  'PagosController.rechazar': { accion: 'RECHAZAR', entidad: 'Pago' },
  'MisPagosController.reportar': { accion: 'CREAR', entidad: 'Pago' },
  'MetodosPagoController.crear': { accion: 'CREAR', entidad: 'Pago' },
  'MetodosPagoController.actualizar': { accion: 'MODIFICAR', entidad: 'Pago' },
  'MetodosPagoController.desactivar': { accion: 'DESACTIVAR', entidad: 'Pago' },
  'MetodosPagoController.reactivar': { accion: 'REACTIVAR', entidad: 'Pago' },
  'PoliticaController.aceptar': { accion: 'ACEPTAR', entidad: 'Politica' },
  'RecibosController.reintentar': { accion: 'REINTENTAR', entidad: 'Recibo' },
  'RecibosController.anular': { accion: 'ANULAR', entidad: 'Recibo' },
  'RecibosController.reenviar': { accion: 'MODIFICAR', entidad: 'Recibo' },
  'ImportacionesController.confirmarImportacion': { accion: 'IMPORTAR', entidad: 'Importacion' },
  'ImportacionesController.validarPagos': { accion: 'VALIDAR_CARGA', entidad: 'Importacion' },
  'SolicitudesTitularController.crear': { accion: 'CREAR', entidad: 'SolicitudTitular' },
  'SolicitudesTitularController.resolver': { accion: 'RESOLVER', entidad: 'SolicitudTitular' },
  'MisSolicitudesController.crear': { accion: 'CREAR', entidad: 'SolicitudTitular' },
  'SistemaController.ejecutarTarea': { accion: 'EJECUTAR', entidad: 'TareaSistema' },
};

function mutacionesInstrumentadas(): Record<string, unknown> {
  const encontradas: Record<string, unknown> = {};

  for (const ruta of rutasDeclaradas()) {
    if (!METODOS_MUTACION.includes(ruta.metodo) || EXENTOS.has(ruta.clave)) {
      continue;
    }
    encontradas[ruta.clave] = Reflect.getMetadata(AUDITAR_KEY, ruta.handler);
  }

  return encontradas;
}

describe('cobertura de @Auditar', () => {
  it('instrumenta todas las mutaciones HTTP con su acción y entidad', () => {
    expect(mutacionesInstrumentadas()).toEqual(ESPERADAS);
  });

  it('las lecturas del portal de S6 existen y no se auditan', () => {
    const lecturas = [
      'SolicitudesTitularController.listar',
      'SolicitudesTitularController.exportacion',
      'MisPolizasController.obtener',
      'MisPagosController.obtener',
      'MisRecibosController.listar',
      'MisRecibosController.obtener',
    ];
    const rutas = rutasDeclaradas().filter((ruta) => lecturas.includes(ruta.clave));

    expect(rutas.map((ruta) => ruta.clave).sort()).toEqual([...lecturas].sort());
    for (const ruta of rutas) {
      expect(ruta.metodo).toBe(RequestMethod.GET);
      expect(Reflect.getMetadata(AUDITAR_KEY, ruta.handler)).toBeUndefined();
    }
  });

  it('las lecturas de S5 existen y no se auditan', () => {
    const lecturas = [
      'VerificacionController.verificar',
      'RecibosController.imprimible',
      'MisRecibosController.imprimible',
      'PagosController.obtener',
      'CarteraController.listar',
      'IndicadoresController.obtener',
      'MisIndicadoresController.obtener',
    ];
    const rutas = rutasDeclaradas().filter((ruta) => lecturas.includes(ruta.clave));

    expect(rutas.map((ruta) => ruta.clave).sort()).toEqual([...lecturas].sort());
    for (const ruta of rutas) {
      expect(ruta.metodo).toBe(RequestMethod.GET);
      expect(Reflect.getMetadata(AUDITAR_KEY, ruta.handler)).toBeUndefined();
    }
  });
});
