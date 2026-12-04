import {
  CircleUserRound,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { EtiquetaRol } from '@/components/EtiquetaRol';
import { ROL_EN_PALABRAS, iniciales } from '@/components/layout/cuenta';
import { Encabezado } from '@/components/layout/Encabezado';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormularioContrasena } from '@/features/auth/components/FormularioContrasena';
import { useAuthStore } from '@/lib/auth-store';

/** Fila de dato de solo lectura: icono en una casilla, el término y su valor. */
function Dato({
  icono: Icono,
  termino,
  children,
}: {
  icono: LucideIcon;
  termino: string;
  children: ReactNode;
}) {
  return (
    // El icono va absoluto: el grupo del <dl> solo puede contener dt y dd (axe).
    <div className="grid min-w-0 gap-0.5 border-t border-border py-3 first:border-t-0 first:pt-0">
      <dt className="relative pl-12 text-caption text-muted-foreground">
        <span
          aria-hidden="true"
          className="absolute top-0 left-0 grid size-9 place-items-center rounded-md bg-secondary text-muted-foreground"
        >
          <Icono className="size-[18px]" />
        </span>
        {termino}
      </dt>
      <dd className="min-w-0 pl-12 text-label font-semibold break-words">{children}</dd>
    </div>
  );
}

/** Datos de la sesión, de solo lectura: los cambia un administrador desde el hub. */
function DatosCuenta() {
  const usuario = useAuthStore((estado) => estado.usuario);
  const nombre = usuario?.nombre ?? 'Usuario';

  return (
    <Card className="animate-panel">
      <CardHeader className="flex-row items-center gap-4">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-sidebar text-title font-bold text-sidebar-primary"
        >
          {iniciales(nombre)}
        </span>
        <div className="grid min-w-0 gap-1">
          <CardTitle>Datos de la cuenta</CardTitle>
          <CardDescription>
            {usuario ? `${ROL_EN_PALABRAS[usuario.rol]} de Oasis Seguros` : 'Sesión sin datos'}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <dl data-testid="datos-cuenta" className="grid">
          <Dato icono={UserRound} termino="Nombre">
            {nombre}
          </Dato>
          <Dato icono={Mail} termino="Correo electrónico">
            {usuario?.email ?? '—'}
          </Dato>
          <Dato icono={ShieldCheck} termino="Rol">
            {usuario ? <EtiquetaRol rol={usuario.rol} /> : '—'}
          </Dato>
          <Dato icono={LogIn} termino="Último ingreso">
            <span className="text-muted-foreground">Todavía sin dato</span>
            <span className="block text-caption font-normal text-muted-foreground">
              Se mostrará cuando el sistema registre el último ingreso.
            </span>
          </Dato>
        </dl>
      </CardContent>
    </Card>
  );
}

/**
 * Mi cuenta del personal (DESIGN.md §Mi cuenta y sesiones): los datos de la sesión, de solo
 * lectura, y el cambio de contraseña con sus requisitos en vivo. La dirección `#contrasena` lleva
 * directo al formulario.
 */
export function MiCuentaPage() {
  return (
    <div className="grid gap-5">
      <Encabezado
        titulo="Mi cuenta"
        icono={CircleUserRound}
        descripcion="Sus datos de acceso y su contraseña; los datos de la cuenta los actualiza Oasis Seguros."
      />

      <div className="grid items-start gap-5 riel:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]">
        <DatosCuenta />

        <Card id="contrasena" className="animate-panel scroll-mt-24">
          <CardHeader className="flex-row items-center gap-4">
            <span
              aria-hidden="true"
              className="grid size-12 shrink-0 place-items-center rounded-lg bg-secondary text-foreground"
            >
              <KeyRound className="size-6" />
            </span>
            <div className="grid min-w-0 gap-1">
              <CardTitle>Contraseña</CardTitle>
              <CardDescription>
                Al cambiarla se cerrarán sus otras sesiones. Mínimo 12 caracteres, con mayúscula,
                minúscula y un número.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <FormularioContrasena />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
