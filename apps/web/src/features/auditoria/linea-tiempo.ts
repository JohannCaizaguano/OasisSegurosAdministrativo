import type { AccionAuditoria, RegistroBitacora } from '@oasis/shared';
import { fechaEnGuayaquil } from '@oasis/shared';
import {
  ArrowRightLeft,
  BadgeCheck,
  Ban,
  CheckCheck,
  CircleCheck,
  CircleDot,
  CircleX,
  KeyRound,
  LogIn,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  type LucideIcon,
} from 'lucide-react';

import type { Tono } from '@/components/estados';
import { formatearFecha, formatearFechaHoraEcuador } from '@/lib/format';

interface PresentacionAccion {
  texto: string;
  icono: LucideIcon;
  tono: Tono;
}

export const ACCIONES: Record<AccionAuditoria, PresentacionAccion> = {
  CREAR: { texto: 'Creación', icono: Plus, tono: 'exito' },
  ACEPTAR: { texto: 'Aceptación de la política', icono: BadgeCheck, tono: 'exito' },
  MODIFICAR: { texto: 'Modificación', icono: Pencil, tono: 'proceso' },
  ELIMINAR: { texto: 'Eliminación', icono: Trash2, tono: 'error' },
  VALIDAR: { texto: 'Validación', icono: CircleCheck, tono: 'exito' },
  RECHAZAR: { texto: 'Rechazo', icono: CircleX, tono: 'error' },
  ANULAR: { texto: 'Anulación', icono: Ban, tono: 'neutro' },
  REINTENTAR: { texto: 'Reintento', icono: RotateCw, tono: 'aviso' },
  CAMBIAR_ESTADO: { texto: 'Cambio de estado', icono: ArrowRightLeft, tono: 'aviso' },
  INICIAR_SESION: { texto: 'Inicio de sesión', icono: LogIn, tono: 'neutro' },
  IMPORTAR: { texto: 'Importación', icono: Upload, tono: 'proceso' },
  DESACTIVAR: { texto: 'Desactivación', icono: UserX, tono: 'error' },
  REACTIVAR: { texto: 'Reactivación', icono: UserCheck, tono: 'exito' },
  RESOLVER: { texto: 'Resolución', icono: CheckCheck, tono: 'exito' },
  ANONIMIZAR: { texto: 'Anonimización', icono: UserX, tono: 'error' },
  EJECUTAR: { texto: 'Ejecución', icono: Play, tono: 'proceso' },
  RESTABLECER: {
    texto: 'Restablecimiento de contraseña',
    icono: KeyRound,
    tono: 'aviso',
  },
  RESTABLECER_CONTRASENA: {
    texto: 'Restablecimiento de contraseña',
    icono: KeyRound,
    tono: 'aviso',
  },
  VALIDAR_CARGA: { texto: 'Validación de carga', icono: CheckCheck, tono: 'exito' },
  ACTIVAR_TOTP: {
    texto: 'Activación de segundo factor',
    icono: ShieldCheck,
    tono: 'exito',
  },
  DESACTIVAR_TOTP: {
    texto: 'Desactivación de segundo factor',
    icono: ShieldOff,
    tono: 'aviso',
  },
  REGENERAR_CODIGOS_TOTP: {
    texto: 'Regeneración de códigos de recuperación',
    icono: KeyRound,
    tono: 'aviso',
  },
  RENOVAR: { texto: 'Renovación de póliza', icono: RefreshCw, tono: 'exito' },
};

export function presentacionAccion(accion: string): PresentacionAccion {
  return (
    (ACCIONES as Record<string, PresentacionAccion | undefined>)[accion] ?? {
      texto: accion,
      icono: CircleDot,
      tono: 'neutro',
    }
  );
}

/** `aaaa-mm-dd` del día anterior, en aritmética de calendario (sin la zona del navegador). */
function diaAnterior(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia - 1)).toISOString().slice(0, 10);
}

export interface GrupoDia {
  clave: string;
  titulo: string;
  registros: RegistroBitacora[];
}

/** Agrupa por el día de Guayaquil conservando el orden del API (del más reciente al más antiguo). */
export function agruparPorDia(registros: RegistroBitacora[], hoy: string): GrupoDia[] {
  const ayer = diaAnterior(hoy);
  const grupos: GrupoDia[] = [];
  for (const registro of registros) {
    const clave = fechaEnGuayaquil(new Date(registro.creadoEn));
    let grupo = grupos.at(-1);
    if (grupo?.clave !== clave) {
      const titulo = clave === hoy ? 'Hoy' : clave === ayer ? 'Ayer' : formatearFecha(clave);
      grupo = { clave, titulo, registros: [] };
      grupos.push(grupo);
    }
    grupo.registros.push(registro);
  }
  return grupos;
}

/** Solo la hora (`hh:mm:ss`) de Ecuador: la fecha ya la dice el grupo del día. */
export function horaEcuador(iso: string): string {
  const completa = formatearFechaHoraEcuador(iso);
  return completa.split(', ')[1] ?? completa;
}
