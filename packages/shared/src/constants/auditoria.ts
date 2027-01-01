export const ACCIONES_AUDITORIA = [
  'CREAR',
  'MODIFICAR',
  'ELIMINAR',
  'VALIDAR',
  'RECHAZAR',
  'ANULAR',
  'REINTENTAR',
  'CAMBIAR_ESTADO',
  'INICIAR_SESION',
  'IMPORTAR',
  'DESACTIVAR',
  'REACTIVAR',
  'RESTABLECER',
  'RESTABLECER_CONTRASENA',
  'ACEPTAR',
  'RESOLVER',
  'ANONIMIZAR',
  'EJECUTAR',
  'VALIDAR_CARGA',
  'ACTIVAR_TOTP',
  'DESACTIVAR_TOTP',
  'REGENERAR_CODIGOS_TOTP',
  'RENOVAR',
] as const;
export type AccionAuditoria = (typeof ACCIONES_AUDITORIA)[number];

/** Nombres de los modelos de Prisma que afectan las acciones auditadas. */
export const ENTIDADES_AUDITADAS = [
  'Usuario',
  'Cliente',
  'Aseguradora',
  'Poliza',
  'Pago',
  'Recibo',
  'PlanCuotas',
  'Politica',
  'Importacion',
  'SolicitudTitular',
  'TareaSistema',
] as const;
export type EntidadAuditada = (typeof ENTIDADES_AUDITADAS)[number];
